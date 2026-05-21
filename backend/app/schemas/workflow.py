from datetime import datetime
from typing import Any

from pydantic import BaseModel, ConfigDict


class NodeConfig(BaseModel):
    model_config = ConfigDict(extra="allow")

    prompt: str | None = None
    model: str | None = None
    temperature: float | None = None
    tools: list[str] | None = None
    tool_name: str | None = None
    arguments: dict[str, Any] | None = None
    comparison_field: str | None = None
    comparison_value: str | None = None
    approval_required: bool = False


class NodeCreate(BaseModel):
    node_key: str
    type: str
    position_x: float
    position_y: float
    config: NodeConfig = NodeConfig()


class NodeOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    node_key: str
    type: str
    position_x: float
    position_y: float
    config: dict[str, Any]
    created_at: datetime


class EdgeCreate(BaseModel):
    edge_key: str
    source_node_key: str
    target_node_key: str
    condition: dict[str, Any] | None = None


class EdgeOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    edge_key: str
    source_node_key: str
    target_node_key: str
    condition: dict[str, Any] | None = None
    created_at: datetime


class CanvasData(BaseModel):
    model_config = ConfigDict(extra="allow")

    nodes: list[dict[str, Any]]
    edges: list[dict[str, Any]]


class WorkflowCreate(BaseModel):
    name: str
    description: str | None = None


class WorkflowUpdate(BaseModel):
    name: str | None = None
    description: str | None = None
    status: str | None = None


class WorkflowOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    name: str
    description: str | None = None
    status: str
    canvas_data: dict[str, Any]
    version: int
    is_template: bool
    created_at: datetime
    updated_at: datetime
    nodes: list[NodeOut] = []
    edges: list[EdgeOut] = []


class WorkflowListOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    name: str
    description: str | None = None
    status: str
    version: int
    created_at: datetime
    updated_at: datetime


class ExecutionCreate(BaseModel):
    input_payload: dict[str, Any] | None = None


class ExecutionOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    workflow_id: str
    status: str
    current_node_key: str | None = None
    input_payload: dict[str, Any] | None = None
    output: dict[str, Any] | None = None
    error_message: str | None = None
    celery_task_id: str | None = None
    started_at: datetime
    completed_at: datetime | None = None


class ExecutionLogOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    execution_id: str
    node_key: str | None = None
    node_type: str | None = None
    event_type: str
    raw_content: dict[str, Any]
    narrative_content: str | None = None
    created_at: datetime


class TemplateOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    name: str
    description: str | None = None
    category: str | None = None
    canvas_data: dict[str, Any]
    compiled_json: dict[str, Any] | None = None
    download_count: int = 0
    created_at: datetime


class TemplateImportOut(BaseModel):
    workflow_id: str
    template_id: str
    message: str
