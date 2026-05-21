import asyncio
import traceback
from typing import Any

from app.celery_app import celery_app
from app.core.config import settings
from app.db.session import AsyncSessionLocal
from app.models.workflow import Execution
from app.services.compiler import WorkflowCompiler
from app.services.execution import update_execution_status
from app.services.execution_log import create_execution_log
from app.services.redis_pubsub import publish_event
from app.services.translation import translate_event_to_narrative


@celery_app.task(bind=True, max_retries=1)
def execute_workflow_task(self, execution_id: str, workflow_id: str, canvas_data: dict, input_payload: dict | None = None):
    """Celery task that runs a workflow with HITL support."""
    try:
        result = asyncio.run(_run_workflow_hilt(execution_id, workflow_id, canvas_data, input_payload))
        return result
    except Exception as exc:
        asyncio.run(_mark_failed(execution_id, str(exc)))
        raise self.retry(exc=exc, countdown=5)


async def _run_workflow_hilt(
    execution_id: str,
    workflow_id: str,
    canvas_data: dict,
    input_payload: dict | None = None,
) -> dict:
    """Run workflow with HITL support via the HITLExecutor."""
    from app.services.hitl import run_workflow_background

    await run_workflow_background(
        execution_id=execution_id,
        workflow_id=workflow_id,
        canvas_data=canvas_data,
        input_payload=input_payload,
    )

    # Return final output from DB
    async with AsyncSessionLocal() as db:
        execution = await db.get(Execution, execution_id)
        if execution:
            return execution.output or {}
    return {}


async def _mark_failed(execution_id: str, error: str):
    async with AsyncSessionLocal() as db:
        execution = await db.get(Execution, execution_id)
        if execution:
            await update_execution_status(
                db,
                execution,
                status="failed",
                error_message=error,
            )