"""List source files across the authenticated user's pages."""

from datetime import date, datetime, time, timezone
from uuid import UUID

from fastapi import APIRouter, Depends, Query
from sqlalchemy import or_, select
from sqlalchemy.orm import Session

from app.core.errors import AppError
from app.core.security import get_current_user_id
from app.db.models import Document, Workspace
from app.db.session import get_db
from app.schemas.document import FileOut

router = APIRouter(prefix="/files", tags=["files"])


@router.get("", response_model=list[FileOut])
def list_files(
    source_type: str | None = Query(None, max_length=24),
    status: str | None = Query(None, max_length=32),
    from_date: date | None = None,
    to_date: date | None = None,
    q: str | None = Query(None, max_length=255),
    user_id: UUID = Depends(get_current_user_id),
    db: Session = Depends(get_db),
) -> list[FileOut]:
    if from_date and to_date and from_date > to_date:
        raise AppError("VALIDATION_ERROR", "The end date must follow the start date.", 422)

    # Only fetch public document fields. Storage paths, hashes, and extraction
    # metadata are never part of the Files response.
    fields = [getattr(Document, key) for key in FileOut.model_fields if key != "workspace_name"]
    stmt = (
        select(*fields, Workspace.name.label("workspace_name"))
        .join(Workspace, Document.workspace_id == Workspace.id)
        .where(Workspace.user_id == user_id)
    )
    if source_type and source_type != "all":
        stmt = stmt.where(Document.source_type == source_type)
    if status == "processing":
        stmt = stmt.where(Document.status.in_(("pending", "extracting", "indexing")))
    elif status == "ready":
        stmt = stmt.where(Document.status.in_(("ready", "low_quality_warning")))
    elif status and status != "all":
        stmt = stmt.where(Document.status == status)
    if from_date:
        stmt = stmt.where(Document.created_at >= datetime.combine(from_date, time.min, timezone.utc))
    if to_date:
        stmt = stmt.where(Document.created_at <= datetime.combine(to_date, time.max, timezone.utc))
    if q and (term := q.strip()):
        stmt = stmt.where(or_(
            Document.original_filename.icontains(term, autoescape=True),
            Document.display_name.icontains(term, autoescape=True),
            Workspace.name.icontains(term, autoescape=True),
        ))
    rows = db.execute(stmt.order_by(Document.created_at.desc(), Document.id)).mappings()
    return [FileOut.model_validate(row) for row in rows]
