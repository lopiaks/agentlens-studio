from fastapi import APIRouter, WebSocket, WebSocketDisconnect

from app.services.ws_manager import get_manager
from app.services.hitl import approve_execution, kill_execution, modify_input, redirect_execution

router = APIRouter()


@router.websocket("/ws/executions/{execution_id}")
async def execution_websocket(websocket: WebSocket, execution_id: str):
    manager = get_manager(execution_id)
    await manager.connect(websocket)
    try:
        while True:
            # Keep the connection alive, optionally handle client pings
            data = await websocket.receive_text()
            if data == "ping":
                await websocket.send_text("pong")
                continue

            import json
            try:
                message = json.loads(data)
            except Exception:
                continue

            event = message.get("event") or message.get("type")
            payload = message.get("payload") or message
            if event == "approve_gate":
                await approve_execution(execution_id)
            elif event == "modify_input":
                await modify_input(execution_id, payload.get("modified_input", ""))
            elif event == "redirect_node":
                await redirect_execution(execution_id, payload.get("to_node_key", ""))
            elif event == "kill_execution":
                await kill_execution(execution_id)
    except WebSocketDisconnect:
        await manager.disconnect(websocket)
