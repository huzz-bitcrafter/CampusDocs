"""C-02 owner isolation, page tree invariants, file filters and read-only behavior."""

from datetime import datetime, timezone
from uuid import UUID, uuid4

from fastapi.testclient import TestClient
import pytest
from sqlalchemy.orm import Session

from app.core.config import Settings
from app.core.security import create_access_token
from app.db.models import Document, Message, User

PAGES = "/api/v1/workspaces"
SPACES = "/api/v1/spaces"
FILES = "/api/v1/files"
ME = "/api/v1/auth/me"


@pytest.fixture()
def accounts(client: TestClient, db_session: Session, test_settings: Settings):
    users = [User(email=f"{name}@example.org", full_name=name, password_hash="unused",
                  oauth_subject="private") for name in ("Owner", "Other")]
    db_session.add_all(users)
    db_session.commit()
    owner, other = [
        {"Authorization": f"Bearer {create_access_token(str(user.id), test_settings)}"} for user in users
    ]
    client.headers.update(owner)
    return other


def _create(client, endpoint, name, **fields):
    reply = client.post(endpoint, json={"name": name, **fields})
    assert reply.status_code == 201, reply.text
    return reply.json()["id"]


def _pages(client):
    result = client.get(PAGES)
    assert result.status_code == 200
    return {page["id"]: page for page in result.json()}


def _document(db, wid, name, **values):
    doc = Document(workspace_id=UUID(wid), original_filename=name, stored_path="/private/path",
                   sha256_hash="a" * 64, file_size_bytes=500, **values)
    db.add(doc)
    db.commit()
    return str(doc.id)


def test_owner_only_routes_and_links(client, accounts):
    sid = _create(client, SPACES, "General", is_open=True, is_default=True)
    wid = _create(client, PAGES, "Course", space_id=sid)
    other = client.post(PAGES, headers=accounts, json={"name": "Other page"}).json()["id"]
    assert client.get(SPACES, headers=accounts).json() == []
    for method, route, payload in [
        ("GET", f"{SPACES}/{sid}", None),
        ("PATCH", f"{SPACES}/{sid}", {"name": "Changed"}),
        ("DELETE", f"{SPACES}/{sid}", None),
        ("POST", SPACES, {"name": "New", "home_workspace_id": wid}),
        ("POST", PAGES, {"name": "New", "space_id": sid}),
        ("POST", PAGES, {"name": "New", "parent_id": wid}),
        ("PATCH", f"{PAGES}/{other}", {"parent_id": wid}),
        ("PATCH", f"{PAGES}/{other}", {"linked_workspace_id": wid}),
        ("PATCH", f"{PAGES}/{other}", {"space_id": sid}),
        ("POST", f"{PAGES}/{wid}/touch", None),
        ("POST", f"{PAGES}/{wid}/duplicate", None),
        ("GET", f"{PAGES}/{wid}/export/markdown", None),
    ]:
        result = client.request(method, route, headers=accounts, json=payload)
        assert result.status_code == 403, (route, result.text)
    assert client.patch(f"{SPACES}/{sid}", json={"home_workspace_id": other}).status_code == 403
    assert client.get(f"{SPACES}/{sid}").json()["name"] == "General"
    assert _pages(client)[wid]["last_opened_at"] is None
    assert [p["id"] for p in client.get(PAGES, headers=accounts).json()] == [other]


def test_space_defaults_renaming_reordering_and_deletion(client, accounts):
    page = _create(client, PAGES, "Personal")
    course = _create(client, SPACES, "First", is_default=True, home_workspace_id=page)
    urgent = _create(client, SPACES, "Second", is_default=True, sort_order=0)
    spaces = client.get(SPACES).json()
    assert [(s["id"], s["sort_order"], s["is_default"]) for s in spaces] == [
        (urgent, 0, True), (course, 1, False),
    ]
    assert spaces[1]["home_workspace_id"] == page
    assert _pages(client)[page]["space_id"] == course
    assert client.patch(f"{SPACES}/{urgent}", json={"home_workspace_id": page}).status_code == 422
    assert client.patch(f"{SPACES}/{course}", json={"name": " Physics ", "sort_order": 0}).status_code == 200
    assert client.get(SPACES).json()[0]["name"] == "Physics"
    root = _create(client, PAGES, "Private")
    child = _create(client, PAGES, "Chapter", parent_id=page)
    assert client.delete(f"{SPACES}/{course}").status_code == 204
    assert client.get(SPACES).json()[0]["sort_order"] == 0
    pages = client.get(PAGES, params={"visibility": "private"}).json()
    assert {p["id"] for p in pages} == {root, page, child}
    assert all(p["space_id"] is None for p in pages)
    items = _pages(client)
    assert items[child]["parent_id"] == page
    assert items[page]["sort_order"] == 1 and items[root]["sort_order"] == 0


def test_move_subtree_reject_cycles_and_promote_orphans(client, accounts):
    source = _create(client, SPACES, "General")
    target = _create(client, SPACES, "Math")
    root = _create(client, PAGES, "Start", space_id=source)
    second = _create(client, PAGES, "Next", space_id=source)
    child = _create(client, PAGES, "Chapter", parent_id=root)
    leaf = _create(client, PAGES, "Section", parent_id=child)
    target_page = _create(client, PAGES, "Target", space_id=target)
    assert client.patch(f"{SPACES}/{source}", json={"home_workspace_id": leaf}).status_code == 200
    before = _pages(client)
    for patch in ({"parent_id": root}, {"parent_id": leaf}, {"space_id": target, "parent_id": child}):
        response = client.patch(f"{PAGES}/{root}", json={**patch, "name": "Do not persist"})
        assert response.status_code == 422
    assert _pages(client) == before
    client.patch(f"{PAGES}/{second}", json={"sort_order": 0}).raise_for_status()
    moved = _pages(client)
    assert moved[second]["sort_order"] == 0 and moved[root]["sort_order"] == 1
    assert moved[root]["updated_at"] == before[root]["updated_at"]
    client.patch(f"{PAGES}/{root}", json={"space_id": target, "sort_order": 0}).raise_for_status()
    moved = _pages(client)
    assert moved[target_page]["sort_order"] == 1 and moved[second]["sort_order"] == 0
    assert moved[leaf]["parent_id"] == child and moved[child]["parent_id"] == root
    assert all(moved[wid]["space_id"] == target for wid in [root, child, leaf])
    assert client.get(f"{SPACES}/{source}").json()["home_workspace_id"] is None
    client.patch(f"{SPACES}/{target}", json={"home_workspace_id": root}).raise_for_status()
    client.delete(f"{PAGES}/{root}").raise_for_status()
    promoted = _pages(client)
    assert promoted[leaf]["parent_id"] == child and promoted[child]["parent_id"] is None
    assert promoted[child]["sort_order"] == 1 and promoted[target_page]["sort_order"] == 0
    assert client.get(f"{SPACES}/{target}").json()["home_workspace_id"] is None
    client.patch(f"{PAGES}/{child}", json={"visibility": "private"}).raise_for_status()
    assert _pages(client)[leaf]["space_id"] is None


def test_profile_preferences_are_bounded_and_account_scoped(client, accounts):
    reply = client.patch(ME, json={
        "full_name": " Student ", "daily_flashcard_goal": 25,
        "default_chat_settings_json": {"mode": "sources", "role": "default"},
    })
    assert reply.status_code == 200
    assert reply.json()["full_name"] == "Student"
    client.patch(ME, json={"default_chat_settings_json": {"length": "shorter"}}).raise_for_status()
    current = client.get(ME).json()
    assert current["default_chat_settings_json"] == {
        "mode": "sources", "role": "default", "length": "shorter",
    }
    assert current["daily_flashcard_goal"] == 25
    assert "oauth_subject" not in current and "password_hash" not in current
    assert client.get(ME, headers=accounts).json()["daily_flashcard_goal"] == 50
    for patch in ({"full_name": "  "}, {"daily_flashcard_goal": 1001}, {"daily_flashcard_goal": 0},
                  {"oauth_subject": "new"}, {"default_chat_settings_json": {"mode": "fake"}}):
        assert client.patch(ME, json=patch).status_code == 422
    assert client.get(ME).json() == current


def test_files_match_only_owned_sources_and_inclusive_utc_dates(client, accounts, db_session):
    wid = _create(client, PAGES, "Statistics")
    second = _create(client, PAGES, "Networks")
    foreign = client.post(PAGES, json={"name": "Foreign"}, headers=accounts).json()["id"]
    at = datetime(2026, 1, 2, 23, 59, 59, 999999, tzinfo=timezone.utc)
    doc = _document(db_session, wid, "data%20.pdf", created_at=at, display_name="Lecture",
                    status="low_quality_warning")
    pending = _document(db_session, second, "download.txt", source_type="text", status="indexing",
                        created_at=datetime(2026, 1, 3, tzinfo=timezone.utc))
    other = _document(db_session, foreign, "private.pdf", created_at=at)
    files = client.get(FILES).json()
    assert [item["id"] for item in files] == [pending, doc]
    assert all({"sha256_hash", "stored_path", "metadata_json"}.isdisjoint(file) for file in files)
    assert [item["id"] for item in client.get(FILES, headers=accounts).json()] == [other]
    for criteria in ({"q": "%"}, {"q": "STATISTICS"}, {"q": "lect"}, {"source_type": "pdf"},
                     {"status": "ready"}, {"from_date": "2026-01-02", "to_date": "2026-01-02"}):
        assert [item["id"] for item in client.get(FILES, params=criteria).json()] == [doc]
    assert client.get(FILES, params={"status": "processing"}).json()[0]["id"] == pending
    assert client.get(FILES, params={"q": "private"}).json() == []
    assert client.get(FILES, params={"from_date": "2026-01-02", "to_date": "2025-01-02"}).status_code == 422


def test_locks_block_mutations_and_ai_switch_stops_generation(client, accounts, db_session, monkeypatch):
    wid = _create(client, PAGES, "Locked")
    path = f"{PAGES}/{wid}"
    doc = _document(db_session, wid, "demo.pdf", status="ready")
    chat = client.post(f"{path}/conversations").json()["id"]
    message = Message(conversation_id=UUID(chat), content="Study", role="assistant")
    db_session.add(message)
    db_session.commit()
    # Exercise authorization independently of local Piper model availability.
    monkeypatch.setattr("app.api.v1.media.select_voice", lambda *args: None)
    client.patch(path, json={"is_locked": True}).raise_for_status()
    for method, route, kwargs in [
        ("PATCH", path, {"json": {"name": "Edit", "is_locked": False}}),
        ("PATCH", path, {"json": {"sort_order": 1}}),
        ("DELETE", path, {}),
        ("POST", f"{path}/cover", {"files": {"file": ("a.png", b"png", "image/png")}}),
        ("POST", f"{path}/documents", {"files": {"files": ("a.pdf", b"pdf", "application/pdf")}}),
        ("PATCH", f"{path}/documents/{doc}", {"json": {"is_selected": False}}),
        ("DELETE", f"{path}/documents/{doc}", {}),
        ("POST", f"{path}/conversations", {}),
        ("DELETE", f"{path}/conversations/{chat}", {}),
    ]:
        result = client.request(method, route, **kwargs)
        assert result.status_code == 423, (route, result.text)
        assert result.json()["error"]["code"] == "WORKSPACE_LOCKED"
    assert client.get(f"{path}/documents").json()[0]["id"] == doc
    assert client.get(f"{path}/conversations").json()[0]["id"] == chat
    assert client.patch(path, json={"is_starred": True}).json()["is_starred"]
    assert client.get(path + "/export/markdown").status_code == 200
    assert client.post(path + "/touch").status_code == 200
    for code, error in [(423, "WORKSPACE_LOCKED"), (403, "AI_DISABLED")]:
        if code == 403:
            client.patch(path, json={"is_locked": False}).raise_for_status()
            client.patch(path, json={"ai_enabled": False}).raise_for_status()
        for endpoint, payload in [
            (f"conversations/{chat}/query", {"question": "What is TCP?"}),
            ("audio-overview", {}),
            (f"messages/{message.id}/audio-overview", None),
            ("explainer-videos", {"topic": "TCP"}),
        ]:
            response = client.post(f"{path}/{endpoint}", json=payload)
            assert response.status_code == code, response.text
            assert response.json()["error"]["code"] == error


def test_touch_export_and_duplicate_preserve_page_boundaries(client, accounts, db_session):
    sid = _create(client, SPACES, "General")
    root = _create(client, PAGES, "Root", space_id=sid)
    wid = _create(client, PAGES, "Exam", parent_id=root, page_type="notes", description="Cells",
                  due_at="2027-01-01T06:30:00+05:30", properties_json={"tags": ["Revision"]})
    path = f"{PAGES}/{wid}"
    cid = client.post(path + "/conversations", json={"title": "Revision"}).json()["id"]
    _document(db_session, wid, "Cells.pdf")
    foreign_chat = client.post(f"{PAGES}/{root}/conversations").json()["id"]
    db_session.add_all([
        Message(conversation_id=UUID(foreign_chat), content="Unrelated answer", role="assistant"),
        Message(conversation_id=UUID(cid), content="Cells [1].", role="assistant",
                citations_json=[{"index": 1, "file_name": "Cells.pdf", "page_number": 4}]),
    ])
    db_session.commit()
    page = client.patch(path, json={
        "is_starred": True, "use_custom_summary": True, "custom_summary": "Cell division",
        "is_locked": True, "ai_enabled": False,
    }).json()
    touched = client.post(path + "/touch").json()
    assert touched["updated_at"] == page["updated_at"] and touched["last_opened_at"] is not None
    assert touched["due_at"] == "2027-01-01T01:00:00Z"
    assert touched["doc_count"] == 1 and _pages(client)[wid] == touched
    exported = client.get(path + "/export/markdown")
    assert exported.headers["Content-Type"].startswith("text/markdown")
    assert "attachment" in exported.headers["Content-Disposition"]
    for value in ("# Exam", "Cell division", "Revision", "Cells [1].", "[1] Cells.pdf, p. 4"):
        assert value in exported.text
    assert "/private/path" not in exported.text and "Unrelated answer" not in exported.text
    result = client.post(path + "/duplicate")
    assert result.status_code == 201
    copy = result.json()
    assert copy["name"] == "Exam (copy)" and copy["id"] != wid and copy["sort_order"] == 1
    assert copy["last_opened_at"] is None and copy["doc_count"] == 0
    assert not copy["is_locked"] and not copy["is_starred"]
    for key in ("subject_code", "page_type", "icon", "ai_enabled", "properties_json", "due_at",
                "custom_summary", "use_custom_summary", "description", "space_id", "parent_id"):
        assert copy[key] == page[key]
    assert client.get(f"{PAGES}/{copy['id']}/conversations").json() == []


def test_invalid_and_unauthenticated_requests(client, accounts):
    for route in (ME, SPACES, FILES):
        headers = {"Authorization": "Bearer invalid"}
        assert client.get(route, headers=headers).status_code == 401
    wid = _create(client, PAGES, "Valid")
    for patch in ({"name": "   "}, {"name": None}, {"sort_order": -1}, {"sort_order": 1.2},
                  {"page_type": "unknown"}, {"visibility": "space"}, {"properties_json": []},
                  {"due_at": "2026-12-22T12:00:00"}):
        result = client.patch(f"{PAGES}/{wid}", json=patch)
        assert result.status_code == 422, (patch, result.text)
    assert client.post(SPACES, json={"name": " "}).status_code == 422
    assert client.post(SPACES, json={"name": "Bad", "user_id": str(uuid4())}).status_code == 422
    assert _pages(client)[wid]["name"] == "Valid"
