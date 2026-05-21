from typing import Any

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.workflow import Edge, Node, Workflow


async def create_workflow(db: AsyncSession, name: str, description: str | None = None) -> Workflow:
    workflow = Workflow(name=name, description=description)
    db.add(workflow)
    await db.commit()
    await db.refresh(workflow)
    return workflow


async def get_workflow(db: AsyncSession, workflow_id: str) -> Workflow | None:
    result = await db.execute(
        select(Workflow).where(Workflow.id == workflow_id)
    )
    return result.scalar_one_or_none()


async def list_workflows(db: AsyncSession) -> list[Workflow]:
    result = await db.execute(select(Workflow).order_by(Workflow.created_at.desc()))
    return result.scalars().all()


async def update_workflow(db: AsyncSession, workflow: Workflow, data: dict[str, Any]) -> Workflow:
    for key, value in data.items():
        if value is not None and hasattr(workflow, key):
            setattr(workflow, key, value)
    await db.commit()
    await db.refresh(workflow)
    return workflow


async def delete_workflow(db: AsyncSession, workflow: Workflow) -> None:
    await db.delete(workflow)
    await db.commit()


async def save_canvas(
    db: AsyncSession,
    workflow: Workflow,
    nodes_data: list[dict[str, Any]],
    edges_data: list[dict[str, Any]],
) -> Workflow:
    # Delete existing nodes and edges
    await db.execute(select(Node).where(Node.workflow_id == workflow.id))
    for existing_node in workflow.nodes:
        await db.delete(existing_node)
    for existing_edge in workflow.edges:
        await db.delete(existing_edge)
    await db.flush()

    # Insert new nodes
    for n in nodes_data:
        node = Node(
            workflow_id=workflow.id,
            node_key=n["id"],
            type=n.get("type", "default"),
            position_x=n.get("position", {}).get("x", 0),
            position_y=n.get("position", {}).get("y", 0),
            config=n.get("data", {}),
        )
        db.add(node)

    # Insert new edges
    for e in edges_data:
        edge = Edge(
            workflow_id=workflow.id,
            edge_key=e["id"],
            source_node_key=e.get("source", ""),
            target_node_key=e.get("target", ""),
            condition=e.get("data", {}),
        )
        db.add(edge)

    workflow.canvas_data = {"nodes": nodes_data, "edges": edges_data}
    workflow.version += 1
    await db.commit()
    await db.refresh(workflow)
    return workflow
