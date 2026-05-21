from fastapi import APIRouter

from app.api.v1.endpoints import executions, health, templates, websocket, workflows

api_router = APIRouter()
api_router.include_router(health.router, prefix="/health", tags=["health"])
api_router.include_router(workflows.router, prefix="/workflows", tags=["workflows"])
api_router.include_router(executions.router, prefix="/executions", tags=["executions"])
api_router.include_router(templates.router, prefix="/templates", tags=["templates"])
api_router.include_router(websocket.router, prefix="", tags=["websocket"])
