from typing import Any

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.deps import get_db
from app.schemas.workflow import (
    CanvasData,
    WorkflowCreate,
    WorkflowOut,
    WorkflowListOut,
    WorkflowUpdate,
)
from app.services.workflow import (
    create_workflow,
    delete_workflow,
    get_workflow,
    list_workflows,
    save_canvas,
    update_workflow,
)

router = APIRouter()


@router.post("", response_model=WorkflowOut, status_code=status.HTTP_201_CREATED)
async def create_new_workflow(
    data: WorkflowCreate,
    db: AsyncSession = Depends(get_db),
) -> WorkflowOut:
    workflow = await create_workflow(db, name=data.name, description=data.description)
    return WorkflowOut.model_validate(workflow)


@router.get("", response_model=list[WorkflowListOut])
async def get_workflows(
    db: AsyncSession = Depends(get_db),
) -> list[WorkflowListOut]:
    workflows = await list_workflows(db)
    return [WorkflowListOut.model_validate(w) for w in workflows]


@router.get("/{workflow_id}", response_model=WorkflowOut)
async def get_single_workflow(
    workflow_id: str,
    db: AsyncSession = Depends(get_db),
) -> WorkflowOut:
    workflow = await get_workflow(db, workflow_id)
    if not workflow:
        raise HTTPException(status_code=404, detail="Workflow not found")
    return WorkflowOut.model_validate(workflow)


@router.put("/{workflow_id}", response_model=WorkflowOut)
async def update_single_workflow(
    workflow_id: str,
    data: WorkflowUpdate,
    db: AsyncSession = Depends(get_db),
) -> WorkflowOut:
    workflow = await get_workflow(db, workflow_id)
    if not workflow:
        raise HTTPException(status_code=404, detail="Workflow not found")
    updated = await update_workflow(db, workflow, data.model_dump())
    return WorkflowOut.model_validate(updated)


@router.delete("/{workflow_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_single_workflow(
    workflow_id: str,
    db: AsyncSession = Depends(get_db),
) -> None:
    workflow = await get_workflow(db, workflow_id)
    if not workflow:
        raise HTTPException(status_code=404, detail="Workflow not found")
    await delete_workflow(db, workflow)


@router.put("/{workflow_id}/canvas", response_model=WorkflowOut)
async def update_canvas(
    workflow_id: str,
    data: CanvasData,
    db: AsyncSession = Depends(get_db),
) -> WorkflowOut:
    workflow = await get_workflow(db, workflow_id)
    if not workflow:
        raise HTTPException(status_code=404, detail="Workflow not found")
    updated = await save_canvas(
        db, workflow, nodes_data=data.nodes, edges_data=data.edges
    )
    return WorkflowOut.model_validate(updated)


@router.post("/{workflow_id}/execute", response_model=dict[str, Any], status_code=status.HTTP_202_ACCEPTED)
async def execute_workflow(
    workflow_id: str,
    payload: dict[str, Any] | None = None,
    db: AsyncSession = Depends(get_db),
) -> dict[str, Any]:
    from app.services.execution import create_execution
    from app.tasks import execute_workflow_task

    workflow = await get_workflow(db, workflow_id)
    if not workflow:
        raise HTTPException(status_code=404, detail="Workflow not found")

    canvas_data = workflow.canvas_data or {"nodes": [], "edges": []}
    input_payload = payload or {}

    execution = await create_execution(db, workflow_id, input_payload)

    # Dispatch Celery task
    task = execute_workflow_task.delay(
        execution_id=str(execution.id),
        workflow_id=workflow_id,
        canvas_data=canvas_data,
        input_payload=input_payload,
    )
    execution.celery_task_id = task.id
    await db.commit()

    return {
        "execution_id": str(execution.id),
        "celery_task_id": task.id,
        "status": "running",
        "message": "Workflow execution started",
    }
