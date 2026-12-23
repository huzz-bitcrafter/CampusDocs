"""C-07 integration tests for Flashcards, FSRS-4.5 scheduling, stats, CSV/TSV export, and generation."""

from __future__ import annotations

import json
from datetime import datetime, timezone
from unittest.mock import Mock
from uuid import uuid4

import pytest

from app.core.security import create_access_token
from app.db.models import Document, User, Workspace
from app.services import llm_service
from app.services.embedding_service import get_shared_embedding_service
from app.services.fsrs_service import FSRSState, mastery_bucket, schedule_review
from app.services.llm_service import GeminiTransportResponse, SlidingWindowRateLimiter


def test_fsrs_scheduler_intervals_and_buckets():
    now = datetime(2026, 12, 23, 12, 0, tzinfo=timezone.utc)
    new_card = FSRSState("new", 0.0, 0.0, 0, 0, 0, 0, now)
    assert mastery_bucket(new_card.state, new_card.stability, new_card.scheduled_days) == "new"

    again = schedule_review(new_card, 1, now=now)
    assert again.state == "learning" and again.scheduled_days == 0 and again.due_at > now

    good = schedule_review(new_card, 3, now=now)
    assert good.state == "review" and good.scheduled_days >= 1

    easy = schedule_review(new_card, 4, now=now)
    assert easy.state == "review" and easy.scheduled_days >= good.scheduled_days

    later = schedule_review(good, 3, now=good.due_at)
    assert later.scheduled_days > good.scheduled_days

    lapsed = schedule_review(later, 1, now=later.due_at)
    assert lapsed.state == "relearning" and lapsed.lapses == 1


@pytest.fixture
def fc_env(client, db_session, test_settings, monkeypatch):
    owner = User(email="c07-owner@campus.edu", full_name="Owner", password_hash="unused")
    other = User(email="c07-other@campus.edu", full_name="Other", password_hash="unused")
    ws = Workspace(owner=owner, name="Physics", subject_code="PHY101")
    db_session.add_all([ws, other])
    db_session.commit()
    stub = Mock()
    limiter = SlidingWindowRateLimiter()
    monkeypatch.setattr(llm_service, "GoogleGenAITransport", lambda key: stub)
    monkeypatch.setattr(llm_service, "get_process_limiter", lambda s: limiter)
    return {
        "ws": ws,
        "wid": ws.id,
        "owner": {"Authorization": f"Bearer {create_access_token(str(owner.id), test_settings)}"},
        "other": {"Authorization": f"Bearer {create_access_token(str(other.id), test_settings)}"},
        "gemini": stub,
    }


def test_deck_cards_review_stats_export_and_isolation(client, fc_env):
    base = f"/api/v1/workspaces/{fc_env['wid']}"
    deck = client.post(f"{base}/flashcard-decks", headers=fc_env["owner"], json={"title": "Kinematics"}).json()
    did = deck["id"]
    assert client.get(f"{base}/flashcard-decks", headers=fc_env["other"]).status_code == 403

    card = client.post(
        f"{base}/flashcard-decks/{did}/cards",
        headers=fc_env["owner"],
        json={"front": "What is v = u + at?", "back": "Final velocity equation", "tags": ["motion"]},
    ).json()
    cid = card["id"]

    reviewed = client.post(f"{base}/flashcards/{cid}/review", headers=fc_env["owner"], json={"rating": 3})
    assert reviewed.status_code == 200
    assert reviewed.json()["state"] == "review" and reviewed.json()["reps"] == 1

    stats = client.get(f"{base}/flashcards/stats", headers=fc_env["owner"]).json()
    assert stats["reviewed_today"] == 1 and stats["streak_days"] >= 1

    csv_exp = client.get(f"{base}/flashcard-decks/{did}/export?fmt=csv", headers=fc_env["owner"])
    assert csv_exp.status_code == 200 and "What is v = u + at?" in csv_exp.text
    tsv_exp = client.get(f"{base}/flashcard-decks/{did}/export?fmt=tsv", headers=fc_env["owner"])
    assert tsv_exp.status_code == 200 and "\t" in tsv_exp.text


def test_generate_flashcards_deck(client, fc_env, db_session):
    base = f"/api/v1/workspaces/{fc_env['wid']}"
    ws = fc_env["ws"]
    doc = Document(
        workspace_id=ws.id, original_filename="laws.pdf", stored_path="unused.pdf",
        file_size_bytes=50, sha256_hash=uuid4().hex, status="ready", is_selected=True,
        page_count=1, chunk_count=1,
    )
    db_session.add(doc)
    db_session.commit()
    emb = get_shared_embedding_service("all-MiniLM-L6-v2").embed_texts(["F = ma describes Newton's second law."])
    client.app.state.vector_service.upsert_chunks(
        ids=[f"{doc.id}_p1_c0"], documents=["F = ma describes Newton's second law."], embeddings=emb,
        metadatas=[{
            "workspace_id": str(ws.id), "document_id": str(doc.id), "file_name": "laws.pdf",
            "page_number": 1, "chunk_id": f"{doc.id}_p1_c0", "chunk_index": 0, "char_start": 0, "char_end": 37,
        }],
    )
    fc_env["gemini"].return_value = GeminiTransportResponse(
        json.dumps({"cards": [{"front": "State Newton's 2nd law", "back": "F = ma", "card_type": "basic", "explanation": "Force equals mass times acceleration."}]}),
        20, 15,
    )
    r = client.post(f"{base}/flashcard-decks/generate", headers=fc_env["owner"], json={"card_count": 5, "difficulty": "easy"})
    assert r.status_code == 201, r.text
    assert r.json()["card_count"] == 1
