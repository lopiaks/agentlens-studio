from fastapi import APIRouter, Depends, HTTPException, status
from pydantic import BaseModel
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.deps import get_db
from app.schemas.workflow import ExecutionLogOut, ExecutionOut
from app.services.execution import get_execution, list_executions
from app.services.execution_log import get_execution_logs
from app.services.hitl import (
    approve_execution,
    kill_execution,
    modify_input,
    redirect_execution,
)

router = APIRouter()


class RedirectRequest(BaseModel):
    to_node_key: str


class ModifyRequest(BaseModel):
    modified_input: str


@router.get("/{execution_id}", response_model=ExecutionOut)
async def get_execution_detail(
    execution_id: str,
    db: AsyncSession = Depends(get_db),
) -> ExecutionOut:
    execution = await get_execution(db, execution_id)
    if not execution:
        raise HTTPException(status_code=404, detail="Execution not found")
    return ExecutionOut.model_validate(execution)


@router.get("", response_model=list[ExecutionOut])
async def get_executions(
    workflow_id: str | None = None,
    db: AsyncSession = Depends(get_db),
) -> list[ExecutionOut]:
    executions = await list_executions(db, workflow_id=workflow_id)
    return [ExecutionOut.model_validate(e) for e in executions]


@router.get("/{execution_id}/logs", response_model=list[ExecutionLogOut])
async def get_execution_logs_endpoint(
    execution_id: str,
    db: AsyncSession = Depends(get_db),
) -> list[ExecutionLogOut]:
    logs = await get_execution_logs(db, execution_id)
    return [ExecutionLogOut.model_validate(log) for log in logs]


# ── HITL Control Endpoints ──────────────────────────────────


@router.post("/{execution_id}/approve", response_model=dict)
async def approve_paused_execution(
    execution_id: str,
    db: AsyncSession = Depends(get_db),
) -> dict:
    """Approve a paused HITL gate."""
    execution = await get_execution(db, execution_id)
    if not execution:
        raise HTTPException(status_code=404, detail="Execution not found")
    if execution.status != "paused":
        raise HTTPException(status_code=400, detail="Execution is not paused")

    success = await approve_execution(execution_id)
    if not success:
        raise HTTPException(status_code=400, detail="No pending decision found")
    return {"status": "approved", "execution_id": execution_id}


@router.post("/{execution_id}/modify", response_model=dict)
async def modify_paused_execution(
    execution_id: str,
    body: ModifyRequest,
    db: AsyncSession = Depends(get_db),
) -> dict:
    """Modify input of a paused node and resume."""
    execution = await get_execution(db, execution_id)
    if not execution:
        raise HTTPException(status_code=404, detail="Execution not found")
    if execution.status != "paused":
        raise HTTPException(status_code=400, detail="Execution is not paused")

    success = await modify_input(execution_id, body.modified_input)
    if not success:
        raise HTTPException(status_code=400, detail="No pending decision found")
    return {"status": "modified", "execution_id": execution_id}


@router.post("/{execution_id}/redirect", response_model=dict)
async def redirect_paused_execution(
    execution_id: str,
    body: RedirectRequest,
    db: AsyncSession = Depends(get_db),
) -> dict:
    """Redirect a paused execution to a different node."""
    execution = await get_execution(db, execution_id)
    if not execution:
        raise HTTPException(status_code=404, detail="Execution not found")
    if execution.status != "paused":
        raise HTTPException(status_code=400, detail="Execution is not paused")

    success = await redirect_execution(execution_id, body.to_node_key)
    if not success:
        raise HTTPException(status_code=400, detail="No pending decision found")
    return {"status": "redirected", "execution_id": execution_id, "target": body.to_node_key}


@router.post("/{execution_id}/kill", response_model=dict)
async def kill_an_execution(
    execution_id: str,
    db: AsyncSession = Depends(get_db),
) -> dict:
    """Hard stop an execution."""
    execution = await get_execution(db, execution_id)
    if not execution:
        raise HTTPException(status_code=404, detail="Execution not found")
    if execution.status not in ("running", "paused"):
        raise HTTPException(status_code=400, detail="Execution is not active")

    success = await kill_execution(execution_id)
    if not success:
        raise HTTPException(status_code=500, detail="Failed to stop execution")
    return {"status": "stopped", "execution_id": execution_id}