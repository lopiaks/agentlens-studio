"""
Human-in-the-Loop (HITL) Executor for AgentLens Studio.

Replaces LangGraph's built-in execution with a custom node-by-node executor
that supports approval gates, input modification, redirection, and kill signals.
"""

import asyncio
import json
import traceback
from datetime import datetime, timezone
from typing import Any

from app.db.session import AsyncSessionLocal
from app.models.workflow import Execution, Workflow
from app.celery_app import celery_app
from app.services.checkpoint import save_checkpoint
from app.services.execution import update_execution_status
from app.services.execution_log import emit_execution_event, emit_execution_event_sync
from app.services.redis_pubsub import get_redis


class HITLExecutor:
    """Executes a workflow graph with support for approval gates."""

    def __init__(
        self,
        execution_id: str,
        canvas_data: dict[str, Any],
        execution_state: dict[str, Any],
    ):
        self.execution_id = execution_id
        self.canvas_data = canvas_data
        self.state = execution_state

        self.nodes = canvas_data.get("nodes", [])
        self.edges = canvas_data.get("edges", [])
        self._node_map = {n["id"]: n for n in self.nodes}
        self._outgoing: dict[str, list[dict]] = {}
        for e in self.edges:
            src = e.get("source")
            self._outgoing.setdefault(src, []).append(e)
        self._checkpoint_step = 0

    # ── Execution Loop ──────────────────────────────────────

    async def execute(self) -> dict[str, Any]:
        """Run the workflow node-by-node, pausing at approval gates."""
        self._publish({"event_type": "execution_status", "status": "running"})
        await self._checkpoint(node_key=None, status="running")

        node_queue: list[str] = self._determine_start()
        visit_counts: dict[str, int] = {}

        while node_queue:
            node_id = node_queue.pop(0)

            visit_counts[node_id] = visit_counts.get(node_id, 0) + 1
            if visit_counts[node_id] > 5:
                async with AsyncSessionLocal() as db:
                    execution = await db.get(Execution, self.execution_id)
                    if execution:
                        execution.status = "paused"
                        execution.current_node_key = node_id
                        await db.commit()

                r = get_redis()
                r.set(f"execution:{self.execution_id}:state", json.dumps(self.state, default=str), ex=3600)
                r.set(f"execution:{self.execution_id}:pending_node", node_id, ex=3600)
                await self._checkpoint(node_key=node_id, status="paused", metadata={"reason": "infinite_loop_guard"})

                self._publish({
                    "event_type": "emergency_pause",
                    "node_key": node_id,
                    "raw_content": {
                        "reason": "Node dikunjungi lebih dari 5 kali. Eksekusi dipause untuk mencegah infinite loop.",
                    },
                })
                return self.state

            node_data = self._node_map.get(node_id)
            if not node_data:
                continue

            node_type = node_data.get("type", "")
            node_config = node_data.get("data", {})
            approval_required = node_config.get("approvalRequired", False) or node_config.get("approval_required", False)

            # Emit node_started
            self._publish({
                "event_type": "node_started",
                "node_key": node_id,
                "node_type": node_type,
                "raw_content": {
                    "label": node_config.get("label", node_type),
                    "input": self.state.get("last_output", ""),
                },
            })
            await self._checkpoint(node_key=node_id, status="running", metadata={"event": "node_started"})

            # ── Approval Gate ───────────────────────────────
            if approval_required:
                async with AsyncSessionLocal() as db:
                    execution = await db.get(Execution, self.execution_id)
                    if execution:
                        execution.status = "paused"
                        execution.current_node_key = node_id
                        await db.commit()
                await self._checkpoint(node_key=node_id, status="paused", metadata={"event": "approval_required"})

                self._publish({
                    "event_type": "hitl_paused",
                    "node_key": node_id,
                    "node_type": node_type,
                    "raw_content": {
                        "label": node_config.get("label", node_type),
                        "current_thought": self.state.get("last_output", ""),
                    },
                })

                # Persist state
                r = get_redis()
                r.set(
                    f"execution:{self.execution_id}:state",
                    json.dumps(self.state, default=str),
                    ex=3600,
                )
                r.set(
                    f"execution:{self.execution_id}:pending_node",
                    node_id,
                    ex=3600,
                )

                decision = await self._wait_for_decision(node_id)

                if decision["action"] == "continue":
                    if "modified_input" in decision:
                        self.state["last_output"] = decision["modified_input"]
                    pass  # proceed normally
                elif decision["action"] == "redirect":
                    target = decision["target_node"]
                    if target in self._node_map:
                        node_queue = [target]
                        continue
                else:
                    # cancelled or timeout
                    return self.state

            # ── Execute Node ────────────────────────────────
            try:
                result = self._run_node(node_id, node_data)

                # Emit node_completed
                self._publish({
                    "event_type": "node_completed",
                    "node_key": node_id,
                    "node_type": node_type,
                    "raw_content": {
                        "label": node_config.get("label", node_type),
                        "output": result.get("last_output", ""),
                    },
                })

                self.state.update(result)
                await self._checkpoint(node_key=node_id, status="running", metadata={"event": "node_completed"})

                # Update execution state
                async with AsyncSessionLocal() as db:
                    execution = await db.get(Execution, self.execution_id)
                    if execution:
                        execution.output = {"last_output": result.get("last_output", "")}
                        await db.commit()

            except Exception as exc:
                error = traceback.format_exc()
                self._publish({
                    "event_type": "node_failed",
                    "node_key": node_id,
                    "node_type": node_type,
                    "raw_content": {
                        "label": node_config.get("label", node_type),
                        "error": str(exc),
                    },
                })
                async with AsyncSessionLocal() as db:
                    execution = await db.get(Execution, self.execution_id)
                    if execution:
                        await update_execution_status(
                            db, execution, status="failed", error_message=error,
                        )
                await self._checkpoint(node_key=node_id, status="failed", metadata={"error": str(exc)})
                raise

            # ── Route to next node ──────────────────────────
            next_node = self._next_node(node_id)
            if next_node:
                node_queue.append(next_node)

        return self.state

    # ── Decision Waiting ────────────────────────────────────

    async def _wait_for_decision(self, node_id: str) -> dict[str, Any]:
        """Poll Redis for approval decision."""
        r = get_redis()
        queue_key = f"execution:{self.execution_id}:decision"
        pending_key = f"execution:{self.execution_id}:pending_node"

        timeout = 300
        poll_interval = 0.5
        elapsed = 0.0

        while elapsed < timeout:
            raw = r.lpop(queue_key)
            if raw:
                decision = self._parse_decision(raw)
                # Check execution is still running
                current_status = r.get(f"execution:{self.execution_id}:status")
                if current_status == "killed":
                    return {"action": "stop"}
                r.delete(pending_key)
                return decision

            # Check if killed
            if r.get(f"execution:{self.execution_id}:status") == "killed":
                return {"action": "stop"}

            await asyncio.sleep(poll_interval)
            elapsed += poll_interval

        # Timeout — treat as stop
        r.delete(pending_key)
        return {"action": "stop"}

    # ── Node Execution ──────────────────────────────────────

    def _run_node(self, node_id: str, node_data: dict) -> dict[str, Any]:
        """Execute a single node handler."""
        node_type = node_data.get("type", "")
        config = node_data.get("data", {})

        handlers = {
            "trigger": self._exec_trigger,
            "llm": self._exec_llm,
            "action": self._exec_action,
            "condition": self._exec_condition,
            "end": self._exec_end,
        }

        handler = handlers.get(node_type)
        if handler:
            return handler(config)
        return {
            "messages": [],
            "context": self.state.get("context", {}),
            "last_output": f"[Unknown node type: {node_type}]",
        }

    def _exec_trigger(self, config: dict) -> dict[str, Any]:
        payload = config.get("input_payload", {})
        message = payload.get("message", self.state.get("last_output", ""))
        return {
            "messages": [("human", message)] if message else [],
            "context": {"input": payload},
            "last_output": message or self.state.get("last_output", ""),
        }

    def _exec_llm(self, config: dict) -> dict[str, Any]:
        from app.services.llm_service import call_llm

        prompt_template = config.get("prompt", "")
        model = config.get("model", "gpt-4o")
        temperature = config.get("temperature", 0.7)
        prompt = prompt_template.replace("{last_output}", self.state.get("last_output", ""))

        try:
            loop = asyncio.get_event_loop()
            if loop.is_running():
                import nest_asyncio
                nest_asyncio.apply()
                result = loop.run_until_complete(
                    call_llm(prompt=prompt, model=model, temperature=temperature)
                )
            else:
                result = asyncio.run(
                    call_llm(prompt=prompt, model=model, temperature=temperature)
                )
        except Exception as exc:
            result = f"[LLM Error: {exc}]"

        return {
            "messages": [("ai", result)],
            "context": {**self.state.get("context", {}), "llm_response": result},
            "last_output": result,
        }

    def _exec_action(self, config: dict) -> dict[str, Any]:
        from app.services.compiler import TOOL_REGISTRY

        tool_name = config.get("toolName", "search")
        arguments = config.get("arguments", {})
        tool_fn = TOOL_REGISTRY.get(tool_name)

        if tool_fn is None:
            result = f"[Tool '{tool_name}' not found in registry]"
        else:
            try:
                resolved_args = {}
                for k, v in arguments.items():
                    if isinstance(v, str):
                        v = v.replace("{last_output}", self.state.get("last_output", ""))
                    resolved_args[k] = v
                result = tool_fn(**resolved_args)
            except Exception as exc:
                result = f"[Tool Error: {exc}]"

        return {
            "messages": [("tool", result)],
            "context": {**self.state.get("context", {}), "tool_result": result},
            "last_output": result,
        }

    def _exec_condition(self, config: dict) -> dict[str, Any]:
        comparison_value = config.get("comparisonValue", "")
        last = self.state.get("last_output", "")
        result = comparison_value in last if comparison_value else True
        return {
            "messages": [],
            "context": {
                **self.state.get("context", {}),
                "condition_result": result,
            },
            "last_output": last,
        }

    def _exec_end(self, config: dict) -> dict[str, Any]:
        return {
            "messages": [],
            "context": self.state.get("context", {}),
            "last_output": self.state.get("last_output", ""),
        }

    # ── Routing ─────────────────────────────────────────────

    def _next_node(self, current_id: str) -> str | None:
        """Determine the next node to execute."""
        node_data = self._node_map.get(current_id, {})
        node_type = node_data.get("type", "")
        outgoing = self._outgoing.get(current_id, [])

        if not outgoing:
            return None

        if node_type == "condition":
            result = self.state.get("context", {}).get("condition_result", True)
            target_handle = "true" if result else "false"
            for e in outgoing:
                handle = e.get("sourceHandle", "")
                if handle == target_handle:
                    return e.get("target")
            # Fallback: first edge
            return outgoing[0].get("target")

        return outgoing[0].get("target")

    def _determine_start(self) -> list[str]:
        """Find the first node to execute (trigger node or first node)."""
        triggers = [n["id"] for n in self.nodes if n.get("type") == "trigger"]
        if triggers:
            return [triggers[0]]
        if self.nodes:
            return [self.nodes[0]["id"]]
        return []

    # ── State Builder ───────────────────────────────────────

    def _build_initial_state(self) -> dict[str, Any]:
        """Build initial state from Redis or fresh."""
        r = get_redis()
        state_json = r.get(f"execution:{self.execution_id}:state")
        if state_json:
            return json.loads(state_json)
        return {"messages": [], "context": {}, "last_output": ""}

    # ── Helpers ─────────────────────────────────────────────

    def _publish(self, event: dict[str, Any]) -> None:
        """Translate, persist, and publish event to Redis."""
        emit_execution_event_sync(self.execution_id, event)

    async def _checkpoint(
        self,
        *,
        node_key: str | None,
        status: str,
        metadata: dict[str, Any] | None = None,
    ) -> None:
        """Persist the current executor state through LangGraph PostgresSaver."""
        self._checkpoint_step += 1
        await save_checkpoint(
            execution_id=self.execution_id,
            state=self.state,
            node_key=node_key,
            step=self._checkpoint_step,
            status=status,
            metadata=metadata,
        )

    @staticmethod
    def _parse_decision(raw: str) -> dict[str, Any]:
        """Parse a Redis decision message."""
        try:
            data = json.loads(raw)
            action = data.get("action", "approve")
            if action == "approve":
                return {"action": "continue"}
            elif action == "modify":
                return {
                    "action": "continue",
                    "modified_input": data.get("modified_input", ""),
                }
            elif action == "redirect":
                return {
                    "action": "redirect",
                    "target_node": data.get("to_node_key", ""),
                }
            elif action == "kill":
                return {"action": "stop"}
            return {"action": "continue"}
        except Exception:
            return {"action": "stop"}


# ── Background Execution Entry Point ────────────────────────


async def run_workflow_background(
    execution_id: str,
    workflow_id: str,
    canvas_data: dict[str, Any],
    input_payload: dict[str, Any] | None = None,
) -> None:
    """Background task: run workflow with HITL support."""
    try:
        await emit_execution_event(execution_id, {"event_type": "execution_status", "status": "running"})

        # Inject input_payload into trigger
        if input_payload and canvas_data.get("nodes"):
            for n in canvas_data["nodes"]:
                if n.get("type") == "trigger":
                    n.setdefault("data", {})
                    n["data"]["input_payload"] = input_payload
                    break

        # Persist input_payload
        async with AsyncSessionLocal() as db:
            execution = await db.get(Execution, execution_id)
            if execution:
                execution.input_payload = input_payload or {}
                await db.commit()

        state = {"messages": [], "context": {}, "last_output": ""}
        executor = HITLExecutor(execution_id, canvas_data, state)
        final_state = await executor.execute()

        # Check if still running (not paused or killed)
        r = get_redis()
        current_status = r.get(f"execution:{execution_id}:status") if r else None
        final_status = "completed"

        async with AsyncSessionLocal() as db:
            execution = await db.get(Execution, execution_id)
            if execution:
                if current_status == "killed" or execution.status == "stopped":
                    final_status = "stopped"
                elif execution.status == "running":
                    await update_execution_status(
                        db,
                        execution,
                        status="completed",
                        output={"last_output": final_state.get("last_output", "")},
                    )
                    final_status = "completed"
                elif execution.status == "paused":
                    final_status = "paused"
                elif execution.status != "paused":
                    await update_execution_status(
                        db,
                        execution,
                        status=execution.status,
                        output={"last_output": final_state.get("last_output", "")},
                    )
                    final_status = execution.status

        await emit_execution_event(execution_id, {
            "event_type": "execution_status",
            "status": final_status,
            "last_output": final_state.get("last_output", ""),
        })

        # Cleanup only when the run is terminal. Paused runs need their
        # checkpoint and pending-node marker for approve/modify/redirect.
        if final_status != "paused":
            r.delete(f"execution:{execution_id}:state") if r else None
            r.delete(f"execution:{execution_id}:pending_node") if r else None

    except Exception as exc:
        error = traceback.format_exc()
        async with AsyncSessionLocal() as db:
            execution = await db.get(Execution, execution_id)
            if execution:
                await update_execution_status(
                    db, execution, status="failed", error_message=error,
                )
        await emit_execution_event(execution_id, {
            "event_type": "execution_status",
            "status": "failed",
            "error": str(exc),
        })


# ── HITL Control Functions ─────────────────────────────────


async def approve_execution(execution_id: str) -> bool:
    """Approve a paused execution."""
    r = get_redis()
    pending_key = f"execution:{execution_id}:pending_node"
    pending_node = r.get(pending_key)
    if not pending_node:
        return False

    decision = json.dumps({"action": "approve"})
    r.rpush(f"execution:{execution_id}:decision", decision)

    async with AsyncSessionLocal() as db:
        execution = await db.get(Execution, execution_id)
        if execution and execution.status == "paused":
            execution.status = "running"
            execution.current_node_key = None
            await db.commit()
    return True


async def modify_input(execution_id: str, modified_input: str) -> bool:
    """Modify input of a paused node and resume."""
    r = get_redis()
    pending_key = f"execution:{execution_id}:pending_node"
    pending_node = r.get(pending_key)
    if not pending_node:
        return False

    # Update the last_output in state
    state_key = f"execution:{execution_id}:state"
    state_json = r.get(state_key)
    if state_json:
        state = json.loads(state_json)
        state["last_output"] = modified_input
        r.set(state_key, json.dumps(state, default=str), ex=3600)

    decision = json.dumps({"action": "modify", "modified_input": modified_input})
    r.rpush(f"execution:{execution_id}:decision", decision)

    async with AsyncSessionLocal() as db:
        execution = await db.get(Execution, execution_id)
        if execution and execution.status == "paused":
            execution.status = "running"
            execution.current_node_key = None
            await db.commit()
    return True


async def redirect_execution(execution_id: str, to_node_key: str) -> bool:
    """Redirect a paused execution to a different node."""
    r = get_redis()
    pending_key = f"execution:{execution_id}:pending_node"
    pending_node = r.get(pending_key)
    if not pending_node:
        return False

    decision = json.dumps({"action": "redirect", "to_node_key": to_node_key})
    r.rpush(f"execution:{execution_id}:decision", decision)

    async with AsyncSessionLocal() as db:
        execution = await db.get(Execution, execution_id)
        if execution and execution.status == "paused":
            execution.status = "running"
            execution.current_node_key = to_node_key
            await db.commit()
    return True


async def kill_execution(execution_id: str) -> bool:
    """Hard stop an execution."""
    r = get_redis()
    r.set(f"execution:{execution_id}:status", "killed", ex=300)
    r.delete(f"execution:{execution_id}:pending_node")

    # Send kill decision
    decision = json.dumps({"action": "kill"})
    r.rpush(f"execution:{execution_id}:decision", decision)

    async with AsyncSessionLocal() as db:
        execution = await db.get(Execution, execution_id)
        if execution and execution.status in ("running", "paused"):
            if execution.celery_task_id:
                celery_app.control.revoke(
                    execution.celery_task_id,
                    terminate=True,
                    signal="SIGTERM",
                )
            execution.status = "stopped"
            execution.completed_at = datetime.now(timezone.utc)
            await db.commit()

    await save_checkpoint(
        execution_id=execution_id,
        state={"killed": True},
        node_key=None,
        step=10_000_000,
        status="stopped",
        metadata={"event": "kill_execution"},
    )

    await emit_execution_event(execution_id, {
        "event_type": "execution_status",
        "status": "stopped",
    })
    return True


async def resume_execution(execution_id: str) -> bool:
    """Resume a paused execution from the last checkpoint."""
    r = get_redis()
    state_json = r.get(f"execution:{execution_id}:state")
    pending_node = r.get(f"execution:{execution_id}:pending_node")

    if not pending_node:
        return False

    # Update status
    async with AsyncSessionLocal() as db:
        execution = await db.get(Execution, execution_id)
        if not execution or execution.status != "paused":
            return False

        execution.status = "running"
        execution.current_node_key = None
        await db.commit()

        workflow = await db.get(Workflow, execution.workflow_id)
        if not workflow:
            return False

        canvas_data = workflow.canvas_data or {"nodes": [], "edges": []}

    # Restore state
    state = json.loads(state_json) if state_json else {"messages": [], "context": {}, "last_output": ""}

    # Start new background task
    import asyncio
    asyncio.get_event_loop().create_task(
        _resume_from_state(execution_id, canvas_data, state, pending_node)
    )
    return True


async def _resume_from_state(
    execution_id: str,
    canvas_data: dict,
    state: dict,
    from_node: str,
) -> None:
    """Resume execution from a specific node."""
    try:
        await emit_execution_event(execution_id, {"event_type": "execution_status", "status": "running"})

        executor = HITLExecutor(execution_id, canvas_data, state)

        # Execute only from the pending node
        node_data = executor._node_map.get(from_node)
        if not node_data:
            return

        node_type = node_data.get("type", "")
        node_config = node_data.get("data", {})

        # Emit node_started
        executor._publish({
            "event_type": "node_started",
            "node_key": from_node,
            "node_type": node_type,
            "raw_content": {
                "label": node_config.get("label", node_type),
                "input": state.get("last_output", ""),
            },
        })

        result = executor._run_node(from_node, node_data)

        executor._publish({
            "event_type": "node_completed",
            "node_key": from_node,
            "node_type": node_type,
            "raw_content": {
                "label": node_config.get("label", node_type),
                "output": result.get("last_output", ""),
            },
        })

        state.update(result)

        async with AsyncSessionLocal() as db:
            execution = await db.get(Execution, execution_id)
            if execution:
                execution.output = {"last_output": result.get("last_output", "")}
                await db.commit()

        # Continue from next node
        next_node = executor._next_node(from_node)
        if next_node:
            # Rebuild the queue from next_node
            node_queue = [next_node]
            visit_counts: dict[str, int] = {from_node: 1}

            while node_queue:
                node_id = node_queue.pop(0)
                visit_counts[node_id] = visit_counts.get(node_id, 0) + 1
                if visit_counts[node_id] > 5:
                    async with AsyncSessionLocal() as db:
                        execution = await db.get(Execution, execution_id)
                        if execution:
                            execution.status = "paused"
                            execution.current_node_key = node_id
                            await db.commit()

                    executor._publish({
                        "event_type": "emergency_pause",
                        "node_key": node_id,
                        "raw_content": {
                            "reason": "Node dikunjungi lebih dari 5 kali. Eksekusi dipause untuk mencegah infinite loop.",
                        },
                    })
                    return

                nd = executor._node_map.get(node_id)
                if not nd:
                    continue

                nt = nd.get("type", "")
                nc = nd.get("data", {})
                ar = nc.get("approvalRequired", False) or nc.get("approval_required", False)

                executor._publish({
                    "event_type": "node_started",
                    "node_key": node_id,
                    "node_type": nt,
                    "raw_content": {
                        "label": nc.get("label", nt),
                        "input": state.get("last_output", ""),
                    },
                })

                if ar:
                    r = get_redis()
                    async with AsyncSessionLocal() as db:
                        execution = await db.get(Execution, execution_id)
                        if execution:
                            execution.status = "paused"
                            execution.current_node_key = node_id
                            await db.commit()

                    executor._publish({
                        "event_type": "hitl_paused",
                        "node_key": node_id,
                        "node_type": nt,
                        "raw_content": {
                            "label": nc.get("label", nt),
                            "current_thought": state.get("last_output", ""),
                        },
                    })

                    r.set(f"execution:{execution_id}:state", json.dumps(state, default=str), ex=3600)
                    r.set(f"execution:{execution_id}:pending_node", node_id, ex=3600)
                    await executor._checkpoint(node_key=node_id, status="paused", metadata={"event": "approval_required"})

                    decision = await executor._wait_for_decision(node_id)

                    if decision["action"] == "continue":
                        if "modified_input" in decision:
                            state["last_output"] = decision["modified_input"]
                        pass
                    elif decision["action"] == "redirect":
                        target = decision["target_node"]
                        if target in executor._node_map:
                            node_queue = [target]
                            continue
                    else:
                        return

                try:
                    res = executor._run_node(node_id, nd)
                    executor._publish({
                        "event_type": "node_completed",
                        "node_key": node_id,
                        "node_type": nt,
                        "raw_content": {
                            "label": nc.get("label", nt),
                            "output": res.get("last_output", ""),
                        },
                    })
                    state.update(res)
                    await executor._checkpoint(node_key=node_id, status="running", metadata={"event": "node_completed"})
                    async with AsyncSessionLocal() as db:
                        execution = await db.get(Execution, execution_id)
                        if execution:
                            execution.output = {"last_output": res.get("last_output", "")}
                            await db.commit()
                except Exception as exc:
                    executor._publish({
                        "event_type": "node_failed",
                        "node_key": node_id,
                        "node_type": nt,
                        "raw_content": {
                            "label": nc.get("label", nt),
                            "error": str(exc),
                        },
                    })
                    raise

                nn = executor._next_node(node_id)
                if nn:
                    node_queue.append(nn)

        # Complete
        async with AsyncSessionLocal() as db:
            execution = await db.get(Execution, execution_id)
            if execution and execution.status == "running":
                await update_execution_status(
                    db, execution, status="completed",
                    output={"last_output": state.get("last_output", "")},
                )

        await emit_execution_event(execution_id, {
            "event_type": "execution_status",
            "status": "completed",
        })

        r = get_redis()
        r.delete(f"execution:{execution_id}:state")
        r.delete(f"execution:{execution_id}:pending_node")

    except Exception as exc:
        error = traceback.format_exc()
        async with AsyncSessionLocal() as db:
            execution = await db.get(Execution, execution_id)
            if execution:
                await update_execution_status(
                    db, execution, status="failed", error_message=error,
                )
        await emit_execution_event(execution_id, {
            "event_type": "execution_status",
            "status": "failed",
        })