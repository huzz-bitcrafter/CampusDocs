"""Integration tests for C-09 through C-14: slides, search, calendar, sharing, canvas, channels & huddles."""

from __future__ import annotations

from datetime import datetime, timedelta, timezone
from unittest.mock import Mock

import pytest

from app.core.security import create_access_token
from app.db.models import User, Workspace
from app.services import llm_service
from app.services.llm_service import GeminiTransportResponse, SlidingWindowRateLimiter


@pytest.fixture
def exp_env(client, db_session, test_settings, monkeypatch):
    owner = User(email="exp-owner@campus.edu", full_name="Owner", password_hash="unused")
    other = User(email="exp-other@campus.edu", full_name="Other", password_hash="unused")
    ws = Workspace(
        owner=owner,
        name="Machine Learning",
        subject_code="CS500",
        due_at=datetime.now(timezone.utc) + timedelta(days=3),
    )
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


def test_c09_slides_crud_and_remix(client, exp_env):
    base = f"/api/v1/workspaces/{exp_env['wid']}/slide-decks"
    deck = client.post(
        base,
        headers=exp_env["owner"],
        json={"title": "Gradient Descent", "slides_json": [{"title": "Intro", "bullets": ["Loss"]}]},
    ).json()
    sid = deck["id"]
    assert client.get(base, headers=exp_env["other"]).status_code == 403
    remixed = client.post(
        f"{base}/{sid}/slides/0/remix",
        headers=exp_env["owner"],
        json={"title": "Intuition", "layout_variant": "split"},
    ).json()
    assert remixed["slides_json"][0]["title"] == "Intuition"
    assert client.delete(f"{base}/{sid}", headers=exp_env["owner"]).status_code == 204


def test_c10_global_search_isolation(client, exp_env):
    client.post(
        f"/api/v1/workspaces/{exp_env['wid']}/notes",
        headers=exp_env["owner"],
        json={"title": "Backpropagation Secret", "markdown": "Chain rule gradient flow."},
    ).raise_for_status()
    owner_hits = client.get("/api/v1/search?q=Backpropagation", headers=exp_env["owner"]).json()["results"]
    assert len(owner_hits) == 1 and owner_hits[0]["kind"] == "note"
    other_hits = client.get("/api/v1/search?q=Backpropagation", headers=exp_env["other"]).json()["results"]
    assert other_hits == []


def test_c11_calendar_events_and_due_soon(client, exp_env):
    now = datetime.now(timezone.utc)
    ev = client.post(
        "/api/v1/calendar/events",
        headers=exp_env["owner"],
        json={
            "title": "Midterm Review",
            "starts_at": (now + timedelta(days=1)).isoformat(),
            "ends_at": (now + timedelta(days=1, hours=2)).isoformat(),
            "invitee_emails": ["peer@campus.edu"],
        },
    )
    assert ev.status_code == 201
    due = client.get("/api/v1/home/due-soon?days=14", headers=exp_env["owner"]).json()["items"]
    assert any(item["title"] == "Machine Learning" for item in due)
    items = client.get("/api/v1/calendar/items", headers=exp_env["owner"]).json()
    assert len(items["events"]) == 1


def test_c12_share_revoke_duplicate_and_translate_cache(client, exp_env):
    base = f"/api/v1/workspaces/{exp_env['wid']}"
    share = client.post(f"{base}/shares", headers=exp_env["owner"], json={"permission": "view"}).json()
    pub = client.get(f"/api/v1/public/p/{share['slug']}")
    assert pub.status_code == 200 and pub.json()["title"] == "Machine Learning"
    assert "messages" not in pub.json()

    # Immediate revocation returns 404
    client.delete(f"{base}/shares/{share['id']}", headers=exp_env["owner"]).raise_for_status()
    assert client.get(f"/api/v1/public/p/{share['slug']}").status_code == 404

    # Duplicate workspace (existing C-02 route returns 201)
    dup_resp = client.post(f"{base}/duplicate", headers=exp_env["owner"])
    assert dup_resp.status_code == 201 and "copy" in dup_resp.json()["name"].lower()

    # Translation caching
    exp_env["gemini"].return_value = GeminiTransportResponse("Aprendizaje automático", 10, 5)
    t1 = client.post("/api/v1/translate", headers=exp_env["owner"], json={"text": "Machine learning", "target_language": "Spanish"}).json()
    t2 = client.post("/api/v1/translate", headers=exp_env["owner"], json={"text": "Machine learning", "target_language": "Spanish"}).json()
    assert t1["cached"] is False and t2["cached"] is True and t1["translated_text"] == t2["translated_text"]


def test_c13_canvas_optimistic_locking(client, exp_env):
    base = f"/api/v1/workspaces/{exp_env['wid']}/canvas"
    c = client.post(base, headers=exp_env["owner"], json={"title": "Concept Map", "nodes_json": [{"id": "n1"}]}).json()
    assert c["version"] == 1
    upd = client.patch(f"{base}/{c['id']}", headers=exp_env["owner"], json={"version": 1, "nodes_json": [{"id": "n1"}, {"id": "n2"}]})
    assert upd.status_code == 200 and upd.json()["version"] == 2
    stale = client.patch(f"{base}/{c['id']}", headers=exp_env["owner"], json={"version": 1, "nodes_json": []})
    assert stale.status_code == 409 and stale.json()["error"]["code"] == "VERSION_CONFLICT"


def test_c14_channels_membership_lock_and_huddle_config(client, exp_env):
    ch = client.post("/api/v1/channels", headers=exp_env["owner"], json={"name": "#study-group"}).json()
    cid = ch["id"]
    assert ch["name"] == "study-group"
    # Non-member cannot read or post
    assert client.get(f"/api/v1/channels/{cid}/messages", headers=exp_env["other"]).status_code == 403
    msg = client.post(f"/api/v1/channels/{cid}/messages", headers=exp_env["owner"], json={"content": "Welcome!"}).json()
    assert msg["content"] == "Welcome!"

    # Lock channel (owner can toggle)
    locked = client.patch(f"/api/v1/channels/{cid}/lock?locked=true", headers=exp_env["owner"]).json()
    assert locked["is_locked"] is True

    # Huddle config reports honestly
    huddle = client.get(f"/api/v1/workspaces/{exp_env['wid']}/huddle", headers=exp_env["owner"]).json()
    assert huddle["webrtc_configured"] is False
    assert "STUN/TURN" in huddle["message"]
