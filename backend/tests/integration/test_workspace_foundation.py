"""C-01 migration regressions. Never migrate the configured application database here."""

from datetime import datetime, timezone
import os
import uuid

from alembic import command
from alembic.config import Config
from fastapi.testclient import TestClient
import pytest
import sqlalchemy as sa
from sqlalchemy.orm import Session

from app.core.config import REPO_ROOT, Settings
from app.core.security import create_access_token
from app.db.models import Conversation, Document, MediaArtifact, Message, Space, User, Workspace


PREVIOUS = "47f62a7b52d9"
FOUNDATION = "8ab394f27c61"


@pytest.fixture(params=["sqlite"] + (["postgresql"] if os.getenv("CAMPUSDOCS_TEST_POSTGRES_URL") else []))
def migration_db(request, tmp_path):
    if request.param == "postgresql":
        url = sa.engine.make_url(os.environ["CAMPUSDOCS_TEST_POSTGRES_URL"])
        assert url.get_backend_name() == "postgresql" and url.host in {"localhost", "127.0.0.1", "::1"}
        engine = sa.create_engine(url)
    else:
        engine = sa.create_engine(sa.URL.create("sqlite", database=str(tmp_path / "isolated.db")))

    try:
        with engine.connect() as conn, conn.begin() as transaction:
            if request.param == "postgresql":
                # No public fallback. All tables, including alembic_version, live in this transaction.
                schema = f"migration_test_{uuid.uuid4().hex}"
                conn.execute(sa.schema.CreateSchema(schema))
                conn.exec_driver_sql(f"SET LOCAL search_path TO {schema}")
                assert conn.scalar(sa.text("SELECT current_schema()")) == schema
            else:
                conn.exec_driver_sql("PRAGMA foreign_keys=ON")
            cfg = Config(str(REPO_ROOT / "backend/alembic.ini"))
            cfg.attributes["connection"] = conn
            command.upgrade(cfg, PREVIOUS)
            yield conn, cfg
            transaction.rollback()
    finally:
        engine.dispose()


def _seed_previous_schema(conn):
    legacy = sa.MetaData()
    legacy.reflect(bind=conn)
    tables = legacy.tables
    now = datetime.now(timezone.utc)
    owner, page, doc, chat, msg, recording = [uuid.uuid4().hex for _ in range(6)]
    cite = [{"index": 1, "file_name": "TCP.pdf", "document_id": doc, "page_number": 1}]
    conn.execute(tables["users"].insert(), dict(
        id=owner, email="migrate@example.org", full_name="Student", password_hash="unchanged",
        created_at=now, updated_at=now,
    ))
    conn.execute(tables["workspaces"].insert(), dict(
        id=page, user_id=owner, name="Networks", subject_code="CS302", description="Study",
        max_docs=50, use_custom_summary=True, custom_summary="Saved", is_featured=True,
        created_at=now, updated_at=now,
    ))
    conn.execute(tables["documents"].insert(), dict(
        id=doc, workspace_id=page, original_filename="TCP.pdf", stored_path="original.pdf",
        sha256_hash="a" * 64, file_size_bytes=1024, page_count=1, status="ready",
        indexing_progress=100, is_selected=True, chunk_count=1, created_at=now,
    ))
    conn.execute(tables["document_pages"].insert(), dict(
        id=uuid.uuid4().hex, document_id=doc, page_number=1, raw_char_count=3, cleaned_text="TCP", quality_flag="ok",
    ))
    conn.execute(tables["conversations"].insert(), dict(
        id=chat, workspace_id=page, user_id=owner, title="Revision", created_at=now, updated_at=now,
    ))
    conn.execute(tables["messages"].insert(), dict(
        id=msg, conversation_id=chat, role="assistant", input_mode="text", content="TCP [1].",
        citations_json=cite, insufficient_evidence=False, cached=True, helpful="up", created_at=now,
    ))
    conn.execute(tables["media_artifacts"].insert(), dict(
        id=recording, workspace_id=page, message_id=msg, artifact_type="audio_overview", topic="TCP",
        script_text="TCP.", citations_json=cite, storyboard_json=[], voice_id="amy",
        voice_version="b" * 64, audio_source_key="c" * 64, audio_cache_key="d" * 64,
        file_path="private.wav", duration_seconds=6, status="ready", pipeline_step="done", created_at=now,
    ))
    conn.execute(tables["api_usage_logs"].insert(), dict(
        id=uuid.uuid4().hex, user_id=owner, workspace_id=page, endpoint="/query", gemini_model="gemini",
        status_code=200, prompt_tokens=15, completion_tokens=10, latency_ms=120, created_at=now,
    ))
    return legacy


def _snapshot(conn, metadata):
    return {
        table.name: conn.execute(sa.select(table)).all()
        for table in metadata.tables.values() if table.name != "alembic_version"
    }


def test_upgrade_downgrade_and_reapply_preserve_existing_data(migration_db):
    conn, cfg = migration_db
    legacy = _seed_previous_schema(conn)
    before = _snapshot(conn, legacy)
    assert len(before) == 8
    for attempt in range(2):
        command.upgrade(cfg, FOUNDATION)
        assert conn.scalar(sa.text("SELECT version_num FROM alembic_version")) == FOUNDATION
        assert _snapshot(conn, legacy) == before
        inspector = sa.inspect(conn)
        new_counts = {"users": 4, "workspaces": 11, "documents": 7, "conversations": 3,
                      "messages": 5, "media_artifacts": 6}
        for table, count in new_counts.items():
            cols = {c["name"]: c for c in inspector.get_columns(table)}
            added = cols.keys() - set(legacy.tables[table].c.keys())
            assert len(added) == count
            if conn.dialect.name == "postgresql":
                for name in added:
                    if name.endswith("_json"):
                        assert isinstance(cols[name]["type"], sa.dialects.postgresql.JSONB)
        if conn.dialect.name == "postgresql":
            assert not conn.scalar(sa.text("""
                SELECT EXISTS (
                    SELECT FROM pg_roles WHERE rolname IN ('anon', 'authenticated')
                    AND has_table_privilege(oid, 'spaces', 'SELECT, INSERT, UPDATE, DELETE')
                )
            """))
        with Session(conn) as db:
            owner = db.scalars(sa.select(User)).one()
            page = db.scalars(sa.select(Workspace)).one()
            doc = db.scalars(sa.select(Document)).one()
            chat = db.scalars(sa.select(Conversation)).one()
            msg = db.scalars(sa.select(Message)).one()
            audio = db.scalars(sa.select(MediaArtifact)).one()
            assert owner.daily_flashcard_goal == 50 and owner.oauth_subject is None
            assert page.space_id is None and page.parent_id is None and page.visibility == "private"
            assert page.page_type == "document" and page.properties_json == {} and page.ai_enabled
            assert not page.is_starred and not page.is_locked and page.sort_order == 0
            assert doc.source_type == "pdf" and doc.metadata_json == {} and doc.display_name is None
            assert chat.chat_mode == "hybrid" and chat.chat_settings_json == {}
            assert msg.chat_mode == "sources" and msg.grounding_status is None
            assert msg.web_citations_json == msg.search_queries_json == msg.mentioned_doc_ids_json == []
            assert audio.secondary_voice_id is None and audio.transcript_segments_json == []
        if attempt == 0:
            command.downgrade(cfg, PREVIOUS)
            assert conn.scalar(sa.text("SELECT version_num FROM alembic_version")) == PREVIOUS
            inspector = sa.inspect(conn)
            assert not inspector.has_table("spaces")
            for table in legacy.tables.values():
                assert {c["name"] for c in inspector.get_columns(table.name)} == set(table.c.keys())
            assert _snapshot(conn, legacy) == before


def test_removing_space_or_parent_keeps_child_page(migration_db):
    conn, cfg = migration_db
    command.upgrade(cfg, FOUNDATION)
    with Session(conn) as db:
        owner = User(email="owner@example.org", full_name="Owner", password_hash="unused")
        db.add(owner)
        db.flush()
        group = Space(user_id=owner.id, name="Courses")
        db.add(group)
        db.flush()
        assert group.is_open and not group.is_default and group.sort_order == 0
        parent = Workspace(user_id=owner.id, space_id=group.id, name="Networks")
        db.add(parent)
        db.flush()
        child = Workspace(user_id=owner.id, space_id=group.id, parent_id=parent.id, name="TCP")
        group.home_workspace_id = parent.id
        db.add(child)
        db.flush()
        db.delete(parent)
        db.flush()
        db.refresh(group)
        db.refresh(child)
        assert group.home_workspace_id is None and child.parent_id is None
        assert child.space_id == group.id
        db.delete(group)
        db.flush()
        db.refresh(child)
        assert child.space_id is None and child.name == "TCP"
        db.add(Space(user_id=owner.id, name="Another"))
        db.flush()
        db.delete(owner)
        db.flush()
        assert db.scalar(sa.select(sa.func.count()).select_from(Space)) == 0


def test_api_keeps_oauth_private_and_rejects_foreign_space(
    client: TestClient, db_session: Session, test_settings: Settings
) -> None:
    owner = User(email="a@example.org", full_name="A", password_hash="unused", oauth_subject="private")
    other = User(email="b@example.org", full_name="B", password_hash="unused")
    page = Workspace(owner=owner, name="Existing")
    db_session.add_all([page, other])
    db_session.flush()
    group = Space(user_id=other.id, name="Other user's space")
    db_session.add(group)
    db_session.commit()
    headers = {"Authorization": f"Bearer {create_access_token(str(owner.id), test_settings)}"}
    profile = client.get("/api/v1/auth/me", headers=headers)
    assert profile.status_code == 200 and "oauth_subject" not in profile.json()
    response = client.patch(
        f"/api/v1/workspaces/{page.id}", headers=headers,
        json={"name": "Updated", "space_id": str(group.id), "visibility": "shared", "ai_enabled": False},
    )
    assert response.status_code == 403
    assert response.json()["error"]["code"] == "SPACE_FORBIDDEN"
    db_session.refresh(page)
    assert page.name == "Existing"
    assert page.space_id is None and page.visibility == "private" and page.ai_enabled
