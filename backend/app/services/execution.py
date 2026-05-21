from datetime import datetime, timezone

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.workflow import Execution


def utc_now() -> datetime:
    return datetime.now(timezone.utc)


async def create_execution(
    db: AsyncSession,
    workflow_id: str,
    input_payload: dict | None = None,
) -> Execution:
    execution = Execution(
        workflow_id=workflow_id,
        status="running",
        input_payload=input_payload or {},
    )
    db.add(execution)
    await db.commit()
    await db.refresh(execution)
    return execution


async def get_execution(db: AsyncSession, execution_id: str) -> Execution | None:
    result = await db.execute(
        select(Execution).where(Execution.id == execution_id)
    )
    return result.scalar_one_or_none()


async def list_executions(
    db: AsyncSession, workflow_id: str | None = None
) -> list[Execution]:
    stmt = select(Execution).order_by(Execution.started_at.desc())
    if workflow_id:
        stmt = stmt.where(Execution.workflow_id == workflow_id)
    result = await db.execute(stmt)
    return result.scalars().all()


async def update_execution_status(
    db: AsyncSession,
    execution: Execution,
    status: str,
    output: dict | None = None,
    error_message: str | None = None,
) -> Execution:
    execution.status = status
    if output is not None:
        execution.output = output
    if error_message is not None:
        execution.error_message = error_message
    if status in ("completed", "failed", "stopped"):
        execution.completed_at = utc_now()
    await db.commit()
    await db.refresh(execution)
    return execution
