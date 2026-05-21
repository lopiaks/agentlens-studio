"""Persistent execution checkpoint helpers backed by LangGraph PostgresSaver.

The app currently uses a custom HITL executor for predictable visual-node
execution. This module still stores every node boundary in LangGraph's official
PostgresSaver tables so execution state survives worker/frontend restarts and
can be inspected/resumed by execution id (`thread_id`).
"""

from __future__ import annotations

import asyncio
from functools import lru_cache
from typing import Any

from langgraph.checkpoint.base import empty_checkpoint
from langgraph.checkpoint.postgres import PostgresSaver

from app.core.config import settings


def _postgres_checkpoint_url() -> str:
    """Convert SQLAlchemy asyncpg URL into a psycopg-compatible URL."""
    return settings.DATABASE_URL.replace("postgresql+asyncpg://", "postgresql://")


@lru_cache(maxsize=1)
def _ensure_checkpoint_tables() -> bool:
    """Create LangGraph checkpoint tables once per process."""
    with PostgresSaver.from_conn_string(_postgres_checkpoint_url()) as saver:
        saver.setup()
    return True


def save_checkpoint_sync(
    *,
    execution_id: str,
    state: dict[str, Any],
    node_key: str | None,
    step: int,
    status: str,
    metadata: dict[str, Any] | None = None,
) -> None:
    """Persist an execution checkpoint with LangGraph PostgresSaver."""
    _ensure_checkpoint_tables()
    checkpoint = empty_checkpoint()
    checkpoint["channel_values"] = {
        "state": state,
        "current_node_key": node_key,
        "status": status,
    }
    checkpoint["channel_versions"] = {
        "state": step,
        "current_node_key": step,
        "status": step,
    }
    checkpoint["updated_channels"] = ["state", "current_node_key", "status"]

    config = {
        "configurable": {
            "thread_id": execution_id,
            "checkpoint_ns": "agentlens",
        }
    }
    checkpoint_metadata = {
        "source": "agentlens_hitl_executor",
        "step": step,
        "writes": {},
        "parents": {},
        "node_key": node_key,
        "status": status,
        **(metadata or {}),
    }

    with PostgresSaver.from_conn_string(_postgres_checkpoint_url()) as saver:
        saver.put(
            config=config,
            checkpoint=checkpoint,
            metadata=checkpoint_metadata,
            new_versions=checkpoint["channel_versions"],
        )


async def save_checkpoint(
    *,
    execution_id: str,
    state: dict[str, Any],
    node_key: str | None,
    step: int,
    status: str,
    metadata: dict[str, Any] | None = None,
) -> None:
    """Async wrapper for saving checkpoints from FastAPI/Celery async code."""
    await asyncio.to_thread(
        save_checkpoint_sync,
        execution_id=execution_id,
        state=state,
        node_key=node_key,
        step=step,
        status=status,
        metadata=metadata,
    )


async def setup_checkpointer() -> None:
    """Ensure PostgresSaver checkpoint tables exist during app startup."""
    await asyncio.to_thread(_ensure_checkpoint_tables)