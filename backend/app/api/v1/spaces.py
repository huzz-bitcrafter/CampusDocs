"""An owner's named groups of pages. Open/default flags do not grant access."""

from uuid import UUID, uuid4

from fastapi import APIRouter, Depends, status
from sqlalchemy import select, update
from sqlalchemy.orm import Session

from app.core.errors import AppError
from app.core.security import get_current_user_id
from app.db.models import Space
from app.db.session import get_db
from app.schemas.workspace import SpaceCreate, SpaceOut, SpaceUpdate
from app.services.workspace_tree import (
    detach_space,
    lock_owner,
    order_space,
    place_page,
    require_owned_space,
    require_owned_workspace,
    require_unlocked,
)

router = APIRouter(prefix="/spaces", tags=["spaces"])


@router.get("", response_model=list[SpaceOut])
def list_spaces(
    user_id: UUID = Depends(get_current_user_id),
    db: Session = Depends(get_db),
) -> list[SpaceOut]:
    spaces = db.scalars(
        select(Space).where(Space.user_id == user_id)
        .order_by(Space.sort_order, Space.created_at, Space.id)
    )
    return [SpaceOut.model_validate(space) for space in spaces]


@router.get("/{sid}", response_model=SpaceOut)
def get_space(
    sid: UUID,
    user_id: UUID = Depends(get_current_user_id),
    db: Session = Depends(get_db),
) -> SpaceOut:
    return SpaceOut.model_validate(require_owned_space(sid, user_id, db))


def _save_space(db: Session, space: Space, payload: SpaceUpdate, *, creating: bool) -> SpaceOut:
    data = payload.model_dump(exclude_unset=True)
    home = None
    if payload.home_workspace_id is not None:
        home = require_owned_workspace(payload.home_workspace_id, space.user_id, db)
        if creating:
            require_unlocked(home)
        elif home.space_id != space.id:
            raise AppError("VALIDATION_ERROR", "Choose a home page inside this space.", 422)
    if creating or "sort_order" in data:
        order_space(db, space, data.pop("sort_order", None))
    if payload.is_default:
        db.execute(
            update(Space)
            .where(Space.user_id == space.user_id, Space.id != space.id, Space.is_default.is_(True))
            .values(is_default=False)
        )
    for field, value in data.items():
        setattr(space, field, value)
    if creating:
        db.add(space)
        if home is not None:
            # Insert the new space before assigning its home page and children.
            space.home_workspace_id = None
            db.flush()
            place_page(db, home, {"space_id": space.id, "parent_id": None})
            space.home_workspace_id = home.id
    db.commit()
    db.refresh(space)
    return SpaceOut.model_validate(space)


@router.post("", response_model=SpaceOut, status_code=status.HTTP_201_CREATED)
def create_space(
    payload: SpaceCreate,
    user_id: UUID = Depends(get_current_user_id),
    db: Session = Depends(get_db),
) -> SpaceOut:
    lock_owner(db, user_id)
    return _save_space(db, Space(id=uuid4(), user_id=user_id), payload, creating=True)


@router.patch("/{sid}", response_model=SpaceOut)
def update_space(
    sid: UUID,
    payload: SpaceUpdate,
    user_id: UUID = Depends(get_current_user_id),
    db: Session = Depends(get_db),
) -> SpaceOut:
    lock_owner(db, user_id)
    return _save_space(db, require_owned_space(sid, user_id, db), payload, creating=False)


@router.delete("/{sid}", status_code=status.HTTP_204_NO_CONTENT)
def delete_space(
    sid: UUID,
    user_id: UUID = Depends(get_current_user_id),
    db: Session = Depends(get_db),
) -> None:
    lock_owner(db, user_id)
    space = require_owned_space(sid, user_id, db)
    detach_space(db, space)
    db.delete(space)
    db.commit()
