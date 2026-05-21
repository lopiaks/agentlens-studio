import asyncio
import json
import operator
from typing import Annotated, Any

from langgraph.graph import END, START, StateGraph
from langgraph.types import interrupt
from typing_extensions import TypedDict

from app.services.llm_service import call_llm


class AgentState(TypedDict):
    messages: Annotated[list, operator.add]
    context: dict
    last_output: str


# ── Mock Tools ──────────────────────────────────────────────

def mock_google_search(query: str) -> str:
    return f"[Mock Search Result for '{query}']: AgentLens is a visual orchestration platform for AI agents."


def mock_web_scraper(url: str) -> str:
    return f"[Mock Scraper Result for '{url}']: Page contains AI orchestration content."


TOOL_REGISTRY = {
    "google_search": mock_google_search,
    "web_scraper": mock_web_scraper,
    "search": mock_google_search,
}


# ── Async helpers wrapped for sync usage ────────────────────

def _run_async(coro):
    """Run an async coroutine in a new event loop (safe for nested contexts)."""
    try:
        loop = asyncio.get_running_loop()
    except RuntimeError:
        return asyncio.run(coro)
    import nest_asyncio
    nest_asyncio.apply()
    return loop.run_until_complete(coro)


# ── Node Handlers (sync for LangGraph compatibility) ────────

def trigger_node(state: AgentState, config: dict[str, Any]) -> dict[str, Any]:
    """Entry point — initialise state with input payload if present."""
    payload = config.get("input_payload", {})
    message = payload.get("message", "")
    return {
        "messages": [("human", message)] if message else [],
        "context": {"input": payload},
        "last_output": message,
    }


def llm_node(state: AgentState, config: dict[str, Any]) -> dict[str, Any]:
    """Call LLM with prompt + model + temperature from node config."""
    prompt_template = config.get("prompt", "")
    model = config.get("model", "gpt-4o")
    temperature = config.get("temperature", 0.7)

    # Simple template substitution: {last_output}
    prompt = prompt_template.replace("{last_output}", state["last_output"])

    try:
        result = _run_async(call_llm(prompt=prompt, model=model, temperature=temperature))
    except Exception as exc:
        result = f"[LLM Error: {exc}]"

    return {
        "messages": [("ai", result)],
        "context": {**state["context"], "llm_response": result},
        "last_output": result,
    }


def action_node(state: AgentState, config: dict[str, Any]) -> dict[str, Any]:
    """Execute a mock tool."""
    tool_name = config.get("toolName", "search")
    arguments = config.get("arguments", {})

    tool_fn = TOOL_REGISTRY.get(tool_name)
    if tool_fn is None:
        result = f"[Tool '{tool_name}' not found in registry]"
    else:
        try:
            # Resolve argument values (simple template substitution)
            resolved_args = {}
            for k, v in arguments.items():
                if isinstance(v, str):
                    v = v.replace("{last_output}", state["last_output"])
                resolved_args[k] = v
            result = tool_fn(**resolved_args)
        except Exception as exc:
            result = f"[Tool Error: {exc}]"

    return {
        "messages": [("tool", result)],
        "context": {**state["context"], "tool_result": result},
        "last_output": result,
    }


def condition_node(state: AgentState, config: dict[str, Any]) -> dict[str, Any]:
    """Evaluate condition and store boolean result in context."""
    comparison_field = config.get("comparisonField", "")
    comparison_value = config.get("comparisonValue", "")

    # Evaluate: check if last_output contains comparison_value (simple substring match)
    last = state["last_output"]
    result = comparison_value in last if comparison_value else True

    return {
        "messages": [],
        "context": {
            **state["context"],
            "condition_result": result,
            "condition_field": comparison_field,
            "condition_value": comparison_value,
        },
        "last_output": last,
    }


def end_node(state: AgentState, config: dict[str, Any]) -> dict[str, Any]:
    """Terminal node — just pass through state."""
    return {
        "messages": [],
        "context": state["context"],
        "last_output": state["last_output"],
    }


NODE_HANDLERS = {
    "trigger": trigger_node,
    "llm": llm_node,
    "action": action_node,
    "condition": condition_node,
    "end": end_node,
}


# ── Compiler ────────────────────────────────────────────────

class WorkflowCompiler:
    """Compiles visual workflow canvas data into a runnable LangGraph StateGraph."""

    def __init__(self, canvas_data: dict[str, Any]):
        self.nodes = canvas_data.get("nodes", [])
        self.edges = canvas_data.get("edges", [])
        self._node_map = {n["id"]: n for n in self.nodes}
        self._outgoing: dict[str, list[dict]] = {}
        for e in self.edges:
            src = e.get("source")
            self._outgoing.setdefault(src, []).append(e)
        self.event_callback: Any = None

    def _make_handler(self, node_data: dict[str, Any]):
        """Return a LangGraph-compatible handler for a given visual node."""
        node_type = node_data.get("type", "")
        config = node_data.get("data", {})
        node_id = node_data.get("id", "")
        handler = NODE_HANDLERS.get(node_type)

        if handler is None:
            def unknown_handler(state: AgentState):
                return {"messages": [], "context": state["context"], "last_output": f"[Unknown node type: {node_type}]"}
            return unknown_handler

        def wrapper(state: AgentState):
            if config.get("approvalRequired") or config.get("approval_required"):
                resume_payload = interrupt({
                    "event_type": "hitl_paused",
                    "node_key": node_id,
                    "node_type": node_type,
                    "current_thought": state.get("last_output", ""),
                    "label": config.get("label", node_type),
                })
                if isinstance(resume_payload, dict) and resume_payload.get("modified_input"):
                    state = {
                        **state,
                        "last_output": resume_payload["modified_input"],
                    }

            # Emit started event
            if self.event_callback:
                self.event_callback({
                    "event_type": "node_started",
                    "node_key": node_id,
                    "node_type": node_type,
                    "raw_content": {"label": config.get("label", node_type), "input": state.get("last_output", "")},
                })

            try:
                result = handler(state, config)
            except Exception as exc:
                if self.event_callback:
                    self.event_callback({
                        "event_type": "node_failed",
                        "node_key": node_id,
                        "node_type": node_type,
                        "raw_content": {"label": config.get("label", node_type), "error": str(exc)},
                    })
                raise

            # Emit completed event
            if self.event_callback:
                self.event_callback({
                    "event_type": "node_completed",
                    "node_key": node_id,
                    "node_type": node_type,
                    "raw_content": {"label": config.get("label", node_type), "output": result.get("last_output", "")},
                })

            return result

        return wrapper

    def _conditional_router(self, node_id: str):
        """Build a conditional edge function for a condition node."""
        outgoing = self._outgoing.get(node_id, [])
        # Map sourceHandle (true/false) to target node id
        route_map = {}
        for e in outgoing:
            handle = e.get("sourceHandle", "")
            target = e.get("target", "")
            if handle:
                route_map[handle] = target
            else:
                route_map["true"] = target

        def router(state: AgentState) -> str:
            result = state["context"].get("condition_result", True)
            return route_map.get("true" if result else "false", END)

        return router

    def compile(self) -> StateGraph:
        """Compile visual graph to LangGraph StateGraph."""
        builder = StateGraph(AgentState)

        # 1. Add all nodes
        for node in self.nodes:
            node_id = node["id"]
            builder.add_node(node_id, self._make_handler(node))

        # 2. Add edges
        for node in self.nodes:
            node_id = node["id"]
            node_type = node.get("type", "")
            outgoing = self._outgoing.get(node_id, [])

            if node_type == "trigger":
                # Trigger is entry point
                builder.add_edge(START, node_id)
                for e in outgoing:
                    builder.add_edge(node_id, e.get("target", END))

            elif node_type == "condition":
                # Conditional edges
                if outgoing:
                    builder.add_conditional_edges(
                        node_id,
                        self._conditional_router(node_id),
                    )

            elif node_type == "end":
                # End routes to ...END
                builder.add_edge(node_id, END)

            else:
                # Normal edges (action, llm, etc.)
                for e in outgoing:
                    builder.add_edge(node_id, e.get("target", END))

        # Ensure there is at least one entry point
        triggers = [n["id"] for n in self.nodes if n.get("type") == "trigger"]
        if not triggers and self.nodes:
            # If no trigger, first node becomes entry
            builder.add_edge(START, self.nodes[0]["id"])

        return builder.compile()

    @staticmethod
    def build_and_run(
        canvas_data: dict[str, Any],
        input_payload: dict[str, Any] | None = None,
        event_callback: Any = None,
    ) -> dict[str, Any]:
        """Sync helper: compile graph and invoke it."""
        # Inject input_payload into first trigger node config if present
        if input_payload and canvas_data.get("nodes"):
            for n in canvas_data["nodes"]:
                if n.get("type") == "trigger":
                    n.setdefault("data", {})
                    n["data"]["input_payload"] = input_payload
                    break

        compiler = WorkflowCompiler(canvas_data)
        compiler.event_callback = event_callback
        graph = compiler.compile()

        final_state = graph.invoke({"messages": [], "context": {}, "last_output": ""})
        return {
            "messages": final_state.get("messages", []),
            "context": final_state.get("context", {}),
            "last_output": final_state.get("last_output", ""),
        }
