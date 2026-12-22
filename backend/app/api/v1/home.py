"""Owner-scoped home totals and the most recently opened pages."""

from uuid import UUID

from fastapi import APIRouter, Depends
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.api.v1.workspaces import workspace_to_out
from app.core.security import get_current_user_id
from app.db.models import Document, Space, Workspace
from app.db.session import get_db
from app.schemas.workspace import HomeCounts, HomeSummaryOut

router = APIRouter(prefix="/home", tags=["home"])


@router.get("/summary", response_model=HomeSummaryOut)
def home_summary(
    user_id: UUID = Depends(get_current_user_id),
    db: Session = Depends(get_db),
) -> HomeSummaryOut:
    # Independent counts avoid multiplying pages by their number of sources.
    counts = db.execute(
        select(
            select(func.count(Workspace.id)).where(Workspace.user_id == user_id).scalar_subquery().label("pages"),
            select(func.count(Space.id)).where(Space.user_id == user_id).scalar_subquery().label("spaces"),
            select(func.count(Document.id))
            .join(Workspace, Workspace.id == Document.workspace_id)
            .where(Workspace.user_id == user_id)
            .scalar_subquery().label("files"),
        )
    ).mappings().one()
    file_count = select(func.count(Document.id)).where(Document.workspace_id == Workspace.id).scalar_subquery()
    recent = db.execute(
        select(Workspace, file_count)
        .where(Workspace.user_id == user_id, Workspace.last_opened_at.is_not(None))
        .order_by(Workspace.last_opened_at.desc(), Workspace.id)
        .limit(10)
    )
    return HomeSummaryOut(
        recent=[workspace_to_out(page, count) for page, count in recent],
        counts=HomeCounts.model_validate(counts),
    )
