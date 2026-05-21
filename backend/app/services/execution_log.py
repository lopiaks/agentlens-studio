import asyncio
import threading
from typing import Any

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.db.session import AsyncSessionLocal
from app.models.workflow import ExecutionLog
from app.services.redis_pubsub import publish_event
from app.services.translation import translate_event_to_narrative


async def create_execution_log(
    db: AsyncSession,
    execution_id: str,
    event_type: str,
    node_key: str | None = None,
    node_type: str | None = None,
    raw_content: dict | None = None,
    narrative_content: str | None = None,
) -> ExecutionLog:
    log = ExecutionLog(
        execution_id=execution_id,
        node_key=node_key,
        node_type=node_type,
        event_type=event_type,
        raw_content=raw_content or {},
        narrative_content=narrative_content,
    )
    db.add(log)
    await db.commit()
    await db.refresh(log)
    return log


async def get_execution_logs(db: AsyncSession, execution_id: str) -> list[ExecutionLog]:
    result = await db.execute(
        select(ExecutionLog)
        .where(ExecutionLog.execution_id == execution_id)
        .order_by(ExecutionLog.created_at.asc())
    )
    return result.scalars().all()


async def emit_execution_event(
    execution_id: str,
    event: dict[str, Any],
) -> dict[str, Any]:
    """Translate, persist, and publish a workflow execution event.

    This is the single Flight Recorder path used by background execution:
    raw event -> human narrative -> PostgreSQL log -> Redis Pub/Sub.
    """
    event_type = str(event.get("event_type", "unknown"))
    node_key = event.get("node_key")
    node_type = event.get("node_type")
    raw_content = event.get("raw_content") or {}

    narrative_content = event.get("narrative_content")
    if narrative_content is None:
        narrative_content = await translate_event_to_narrative(
            event_type=event_type,
            node_type=node_type,
            node_key=node_key,
            raw_content=raw_content,
        )

    enriched_event = {
        **event,
        "narrative_content": narrative_content,
    }

    async with AsyncSessionLocal() as db:
        log = await create_execution_log(
            db=db,
            execution_id=execution_id,
            event_type=event_type,
            node_key=node_key,
            node_type=node_type,
            raw_content=raw_content,
            narrative_content=narrative_content,
        )
        enriched_event["log_id"] = log.id
        enriched_event["timestamp"] = log.created_at.isoformat()

    publish_event(execution_id, enriched_event)
    return enriched_event


def emit_execution_event_sync(execution_id: str, event: dict[str, Any]) -> None:
    """Fire-and-forget wrapper for sync code paths inside the executor."""
    try:
        loop = asyncio.get_running_loop()
    except RuntimeError:
        def _runner() -> None:
            asyncio.run(emit_execution_event(execution_id, event))

        threading.Thread(target=_runner, daemon=True).start()
        return

    loop.create_task(emit_execution_event(execution_id, event))
