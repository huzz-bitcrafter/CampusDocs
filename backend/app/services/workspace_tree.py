"""Ownership, membership, and ordering invariants for an account's page tree.

Callers lock the owner before a tree change and commit once after all checks.
"""

from __future__ import annotations

from collections import defaultdict
from typing import Any
from uuid import UUID

from sqlalchemy import select, update
from sqlalchemy.orm import Session, load_only
from sqlalchemy.orm.attributes import flag_modified

from app.core.errors import AppError
from app.db.models import Space, User, Workspace

PLACEMENT_FIELDS = {"space_id", "parent_id", "sort_order", "visibility"}


def lock_owner(db: Session, user_id: UUID) -> None:
    # A single lock per owner also serializes concurrent moves between different
    # parents, where each individual request could otherwise create a cycle.
    if db.scalar(select(User.id).where(User.id == user_id).with_for_update()) is None:
        raise AppError("AUTH_UNAUTHORIZED", "Authenticated user not found.", 401)


def require_owned_workspace(wid: UUID, user_id: UUID, db: Session) -> Workspace:
    page = db.get(Workspace, wid)
    if page is None or page.user_id != user_id:
        raise AppError("WORKSPACE_FORBIDDEN", "Workspace not found or access denied.", 403)
    return page


def require_owned_space(sid: UUID, user_id: UUID, db: Session) -> Space:
    space = db.get(Space, sid)
    if space is None or space.user_id != user_id:
        raise AppError("SPACE_FORBIDDEN", "Space not found or access denied.", 403)
    return space


def require_unlocked(page: Workspace) -> None:
    if page.is_locked:
        raise AppError("WORKSPACE_LOCKED", "Unlock this page to make changes.", 423)


def require_ai_enabled(page: Workspace) -> None:
    if not page.ai_enabled:
        raise AppError("AI_DISABLED", "AI is disabled for this page.", 403)


def _pages(db: Session, user_id: UUID) -> list[Workspace]:
    # One bounded set of columns for every depth of the tree. Defer large
    # summaries, custom properties, etc. when only updating sibling order.
    return list(db.scalars(
        select(Workspace)
        .where(Workspace.user_id == user_id)
        .options(load_only(
            Workspace.id, Workspace.space_id, Workspace.parent_id,
            Workspace.sort_order, Workspace.updated_at,
        ))
        .order_by(Workspace.sort_order, Workspace.created_at, Workspace.id)
    ))


def _renumber(items: list[Workspace] | list[Space]) -> None:
    for index, item in enumerate(items):
        if item.sort_order != index:
            item.sort_order = index
            # Shifting siblings must not make them appear recently edited.
            if item.updated_at is not None:
                flag_modified(item, "updated_at")


def order_space(db: Session, space: Space, index: int | None, *, deleting: bool = False) -> None:
    others = list(db.scalars(
        select(Space)
        .where(Space.user_id == space.user_id, Space.id != space.id)
        .order_by(Space.sort_order, Space.created_at, Space.id)
    ))
    if not deleting:
        others.insert(index if index is not None else len(others), space)
    _renumber(others)


def _clear_home(db: Session, user_id: UUID, page_ids: set[UUID]) -> None:
    db.execute(
        update(Space)
        .where(Space.user_id == user_id, Space.home_workspace_id.in_(page_ids))
        .values(home_workspace_id=None)
    )


def place_page(db: Session, page: Workspace, data: dict[str, Any], *, creating: bool = False) -> None:
    """Validate the whole move before changing any of the source or target rows."""
    target_space = data.get("space_id", page.space_id)
    parent_id = data.get("parent_id", page.parent_id)
    if target_space is not None:
        require_owned_space(target_space, page.user_id, db)
    if data.get("visibility") == "private" and "space_id" not in data:
        target_space = None
    if "parent_id" not in data and target_space != page.space_id:
        parent_id = None  # Moving a nested page to another space's root.
    if parent_id is not None:
        parent = require_owned_workspace(parent_id, page.user_id, db)
        if "space_id" not in data:
            target_space = parent.space_id
        if target_space != parent.space_id:
            raise AppError("VALIDATION_ERROR", "The parent must belong to the target space.", 422)

    moved = (page.space_id, page.parent_id) != (target_space, parent_id)
    default_visibility = "space" if target_space else "private"
    visibility = data.get("visibility", default_visibility if creating or moved else page.visibility)
    if visibility not in (default_visibility, "shared"):
        raise AppError("VALIDATION_ERROR", "Visibility must match the selected space.", 422)

    pages = _pages(db, page.user_id)
    children: dict[UUID, list[Workspace]] = defaultdict(list)
    for item in pages:
        if item.parent_id is not None:
            children[item.parent_id].append(item)
    subtree = [page]
    seen = set()
    for item in subtree:
        if item.id in seen or item.id == parent_id:
            raise AppError("WORKSPACE_CYCLE", "A page cannot be nested under itself or a descendant.", 422)
        seen.add(item.id)
        subtree.extend(children[item.id])

    if moved and not creating:
        _renumber([item for item in pages if item.id != page.id
                   and item.space_id == page.space_id and item.parent_id == page.parent_id])
    if creating or moved or "sort_order" in data:
        siblings = [item for item in pages if item.id != page.id
                    and item.space_id == target_space and item.parent_id == parent_id]
        siblings.insert(data.get("sort_order", len(siblings)), page)
        _renumber(siblings)
    if page.space_id != target_space:
        if not creating:
            _clear_home(db, page.user_id, seen)
        for item in subtree:
            item.space_id = target_space
            item.visibility = default_visibility
    page.parent_id = parent_id
    page.visibility = visibility


def detach_children(db: Session, page: Workspace) -> None:
    """Promote direct children to the root, keeping deeper descendants intact."""
    _clear_home(db, page.user_id, {page.id})
    pages = [item for item in _pages(db, page.user_id)
             if item.id != page.id and item.space_id == page.space_id]
    roots = [item for item in pages if item.parent_id is None]
    if page.parent_id is not None:
        _renumber([item for item in pages if item.parent_id == page.parent_id])
    for item in pages:
        if item.parent_id == page.id:
            item.parent_id = None
            roots.append(item)
    _renumber(roots)


def detach_space(db: Session, space: Space) -> None:
    """Append the space's roots to Private without losing their nesting."""
    pages = _pages(db, space.user_id)
    roots = [item for item in pages if item.space_id is None and item.parent_id is None]
    for item in pages:
        if item.space_id == space.id:
            item.space_id = None
            item.visibility = "private"
            if item.parent_id is None:
                roots.append(item)
    _renumber(roots)
    order_space(db, space, None, deleting=True)
