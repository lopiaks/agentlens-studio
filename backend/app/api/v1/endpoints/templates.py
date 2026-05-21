from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.deps import get_db
from app.schemas.workflow import TemplateImportOut, TemplateOut
from app.services.templates import get_template, import_template_as_workflow, list_templates

router = APIRouter()


@router.get("", response_model=list[TemplateOut])
async def get_templates(
    category: str | None = None,
    db: AsyncSession = Depends(get_db),
) -> list[TemplateOut]:
    templates = await list_templates(db, category=category)
    return [TemplateOut.model_validate(template) for template in templates]


@router.post("/{template_id}/import", response_model=TemplateImportOut, status_code=status.HTTP_201_CREATED)
async def import_template(
    template_id: str,
    db: AsyncSession = Depends(get_db),
) -> TemplateImportOut:
    template = await get_template(db, template_id)
    if not template:
        raise HTTPException(status_code=404, detail="Template not found")
    workflow = await import_template_as_workflow(db, template)
    return TemplateImportOut(
        workflow_id=workflow.id,
        template_id=template.id,
        message="Template imported successfully",
    )