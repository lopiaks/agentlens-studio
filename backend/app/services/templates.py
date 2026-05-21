from __future__ import annotations

from typing import Any

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.workflow import Template, Workflow


def _edge(edge_id: str, source: str, target: str, source_handle: str | None = None) -> dict[str, Any]:
    data = {"id": edge_id, "source": source, "target": target, "animated": True}
    if source_handle:
        data["sourceHandle"] = source_handle
    return data


SEED_TEMPLATES: list[dict[str, Any]] = [
    {
        "name": "Competitor Research Agent",
        "description": "Research competitors, search the market, and produce a concise strategic analysis.",
        "category": "research",
        "canvas_data": {
            "nodes": [
                {"id": "trigger_1", "type": "trigger", "position": {"x": 0, "y": 160}, "data": {"label": "Research Brief", "color": "#3b82f6"}},
                {"id": "llm_1", "type": "llm", "position": {"x": 260, "y": 120}, "data": {"label": "Plan Research", "prompt": "Create a research plan for this competitor brief: {last_output}. Return search keywords and angles.", "model": "gpt-4o", "temperature": 0.4, "color": "#a855f7"}},
                {"id": "action_1", "type": "action", "position": {"x": 550, "y": 140}, "data": {"label": "Search Market", "toolName": "search", "arguments": {"query": "{last_output}"}, "color": "#22c55e"}},
                {"id": "llm_2", "type": "llm", "position": {"x": 840, "y": 120}, "data": {"label": "Analyze Findings", "prompt": "Analyze these competitor findings and produce strengths, weaknesses, pricing clues, and recommended positioning: {last_output}", "model": "gpt-4o", "temperature": 0.5, "approvalRequired": True, "color": "#a855f7"}},
                {"id": "end_1", "type": "end", "position": {"x": 1140, "y": 160}, "data": {"label": "Research Report", "color": "#ef4444"}},
            ],
            "edges": [_edge("e1", "trigger_1", "llm_1"), _edge("e2", "llm_1", "action_1"), _edge("e3", "action_1", "llm_2"), _edge("e4", "llm_2", "end_1")],
        },
    },
    {
        "name": "Content Repurposing Agent",
        "description": "Scrape long-form content, summarize it, and rewrite it into social posts.",
        "category": "content",
        "canvas_data": {
            "nodes": [
                {"id": "trigger_1", "type": "trigger", "position": {"x": 0, "y": 160}, "data": {"label": "Content URL/Input", "color": "#3b82f6"}},
                {"id": "action_1", "type": "action", "position": {"x": 260, "y": 140}, "data": {"label": "Scrape Source", "toolName": "web_scraper", "arguments": {"url": "{last_output}"}, "color": "#22c55e"}},
                {"id": "llm_1", "type": "llm", "position": {"x": 550, "y": 120}, "data": {"label": "Summarize", "prompt": "Summarize the core message, audience, and 5 reusable insights from this content: {last_output}", "model": "gpt-4o", "temperature": 0.3, "color": "#a855f7"}},
                {"id": "llm_2", "type": "llm", "position": {"x": 840, "y": 120}, "data": {"label": "Rewrite for Social", "prompt": "Turn this summary into: 1 Twitter/X thread, 1 LinkedIn post, and 3 short hooks. Keep it concise and engaging: {last_output}", "model": "gpt-4o", "temperature": 0.8, "approvalRequired": True, "color": "#a855f7"}},
                {"id": "end_1", "type": "end", "position": {"x": 1140, "y": 160}, "data": {"label": "Social Pack", "color": "#ef4444"}},
            ],
            "edges": [_edge("e1", "trigger_1", "action_1"), _edge("e2", "action_1", "llm_1"), _edge("e3", "llm_1", "llm_2"), _edge("e4", "llm_2", "end_1")],
        },
    },
    {
        "name": "Customer Support Router",
        "description": "Classify customer sentiment, route positive messages to reply, and escalate negative cases.",
        "category": "support",
        "canvas_data": {
            "nodes": [
                {"id": "trigger_1", "type": "trigger", "position": {"x": 0, "y": 180}, "data": {"label": "Customer Message", "color": "#3b82f6"}},
                {"id": "llm_1", "type": "llm", "position": {"x": 260, "y": 160}, "data": {"label": "Sentiment Analysis", "prompt": "Classify this customer message as Positive or Negative and explain briefly: {last_output}", "model": "gpt-4o", "temperature": 0.2, "color": "#a855f7"}},
                {"id": "condition_1", "type": "condition", "position": {"x": 550, "y": 160}, "data": {"label": "Positive?", "comparisonField": "last_output", "comparisonValue": "Positive", "color": "#eab308"}},
                {"id": "action_1", "type": "action", "position": {"x": 840, "y": 60}, "data": {"label": "Draft Reply", "toolName": "search", "arguments": {"query": "friendly support reply template {last_output}"}, "approvalRequired": True, "color": "#22c55e"}},
                {"id": "action_2", "type": "action", "position": {"x": 840, "y": 260}, "data": {"label": "Escalate Ticket", "toolName": "search", "arguments": {"query": "urgent escalation steps {last_output}"}, "approvalRequired": True, "color": "#22c55e"}},
                {"id": "end_1", "type": "end", "position": {"x": 1140, "y": 160}, "data": {"label": "Resolved Route", "color": "#ef4444"}},
            ],
            "edges": [_edge("e1", "trigger_1", "llm_1"), _edge("e2", "llm_1", "condition_1"), _edge("e3", "condition_1", "action_1", "true"), _edge("e4", "condition_1", "action_2", "false"), _edge("e5", "action_1", "end_1"), _edge("e6", "action_2", "end_1")],
        },
    },
]


async def seed_templates(db: AsyncSession) -> None:
    for template_data in SEED_TEMPLATES:
        existing = await db.execute(select(Template).where(Template.name == template_data["name"]))
        if existing.scalar_one_or_none():
            continue
        db.add(Template(**template_data, compiled_json={"version": 1, "source": "seed"}))
    await db.commit()


async def list_templates(db: AsyncSession, category: str | None = None) -> list[Template]:
    stmt = select(Template).order_by(Template.created_at.asc())
    if category:
        stmt = stmt.where(Template.category == category)
    result = await db.execute(stmt)
    return list(result.scalars().all())


async def get_template(db: AsyncSession, template_id: str) -> Template | None:
    return await db.get(Template, template_id)


async def import_template_as_workflow(db: AsyncSession, template: Template) -> Workflow:
    workflow = Workflow(
        name=template.name,
        description=template.description,
        status="draft",
        canvas_data=template.canvas_data,
        compiled_json=template.compiled_json,
    )
    template.download_count += 1
    db.add(workflow)
    await db.commit()
    await db.refresh(workflow)
    return workflow