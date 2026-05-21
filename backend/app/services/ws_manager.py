"""WebSocket connection manager for execution event streaming."""

import asyncio
import json
from typing import Any

from fastapi import WebSocket

from app.services.redis_pubsub import get_channel_name, get_pubsub


class ExecutionWSManager:
    """Manages WebSocket connections for a single execution, backed by Redis Pub/Sub."""

    def __init__(self, execution_id: str):
        self.execution_id = execution_id
        self.websockets: list[WebSocket] = []
        self._pubsub_task: asyncio.Task | None = None

    async def connect(self, websocket: WebSocket) -> None:
        await websocket.accept()
        self.websockets.append(websocket)
        if self._pubsub_task is None:
            self._pubsub_task = asyncio.create_task(self._pubsub_listener())

    async def disconnect(self, websocket: WebSocket) -> None:
        if websocket in self.websockets:
            self.websockets.remove(websocket)
        if not self.websockets and self._pubsub_task:
            self._pubsub_task.cancel()
            self._pubsub_task = None

    async def send_to_all(self, message: dict[str, Any]) -> None:
        closed = []
        for ws in self.websockets:
            try:
                await ws.send_json(message)
            except Exception:
                closed.append(ws)
        for ws in closed:
            if ws in self.websockets:
                self.websockets.remove(ws)

    async def _pubsub_listener(self) -> None:
        """Subscribe to Redis Pub/Sub and forward messages to all connected WebSockets."""
        pubsub = get_pubsub()
        channel = get_channel_name(self.execution_id)
        pubsub.subscribe(channel)

        try:
            while True:
                raw_message = await asyncio.to_thread(
                    pubsub.get_message,
                    ignore_subscribe_messages=True,
                    timeout=1.0,
                )
                if raw_message is None:
                    await asyncio.sleep(0.05)
                    continue
                if raw_message.get("type") == "message":
                    data = json.loads(raw_message["data"])
                    await self.send_to_all(data)
        except asyncio.CancelledError:
            pass
        finally:
            pubsub.unsubscribe(channel)
            pubsub.close()


# Global registry: execution_id -> manager
_managers: dict[str, ExecutionWSManager] = {}


def get_manager(execution_id: str) -> ExecutionWSManager:
    if execution_id not in _managers:
        _managers[execution_id] = ExecutionWSManager(execution_id)
    return _managers[execution_id]
