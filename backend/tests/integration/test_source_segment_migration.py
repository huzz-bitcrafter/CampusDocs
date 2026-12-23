"""C-04 on the same isolated, rollback-only database fixture as C-01."""

from alembic import command
import sqlalchemy as sa
from sqlalchemy.orm import Session

from app.db.models import Document, SourceSegment, User, Workspace
from tests.integration.test_workspace_foundation import (
    FOUNDATION,
    _seed_previous_schema,
    _snapshot,
    migration_db,
)

SEGMENTS = "d54c46f06d21"


def test_source_segment_upgrade_downgrade_and_cascade(migration_db):
    conn, cfg = migration_db
    _seed_previous_schema(conn)
    command.upgrade(cfg, FOUNDATION)
    foundation = sa.MetaData()
    foundation.reflect(bind=conn)
    before = _snapshot(conn, foundation)
    command.upgrade(cfg, SEGMENTS)
    inspector = sa.inspect(conn)
    assert _snapshot(conn, foundation) == before
    assert {column["name"] for column in inspector.get_columns("source_segments")} == set(
        SourceSegment.__table__.c.keys()
    )
    assert inspector.get_unique_constraints("source_segments")[0]["column_names"] == [
        "document_id", "segment_kind", "sort_order"
    ]
    if conn.dialect.name == "postgresql":
        assert not conn.scalar(sa.text("""
            SELECT EXISTS (
                SELECT FROM pg_roles WHERE rolname IN ('anon', 'authenticated')
                AND has_table_privilege(oid, 'source_segments', 'SELECT, INSERT, UPDATE, DELETE')
            )
        """))
    command.downgrade(cfg, FOUNDATION)
    assert not sa.inspect(conn).has_table("source_segments")
    assert _snapshot(conn, foundation) == before
    command.upgrade(cfg, SEGMENTS)
    with Session(conn) as db:
        page = db.scalars(sa.select(Workspace)).one()
        doc = db.scalars(sa.select(Document)).one()
        db.add(SourceSegment(
            workspace_id=page.id, document_id=doc.id, segment_kind="transcript",
            start_sec=0.125, end_sec=2.75, text="Spoken words", sort_order=0,
        ))
        db.flush()
        assert db.scalars(sa.select(SourceSegment.start_sec)).one() == 0.125
        # Bypass ORM relationships to exercise database-level ON DELETE.
        db.execute(sa.delete(Document).where(Document.id == doc.id))
        assert db.scalar(sa.select(SourceSegment)) is None
        assert db.scalar(sa.select(User)) is not None
