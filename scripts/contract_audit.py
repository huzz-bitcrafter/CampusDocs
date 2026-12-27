"""CampusDocs Phase 4 T0 Static + Live API Contract Audit.

Dumps the live FastAPI OpenAPI specification, pairs every `frontend/src/api/client.ts`
method and `frontend/src/types/api.ts` interface field against FastAPI routes/Pydantic
schemas, and executes live HTTP roundtrips verifying serialized payloads & error envelopes.
"""

from __future__ import annotations

import argparse
from dataclasses import dataclass, asdict
import json
import os
from pathlib import Path
import re
import socket
import subprocess
import sys
import time
from typing import Any
import uuid

import httpx
import pymupdf

REPO_ROOT = Path(__file__).resolve().parents[1]
BACKEND_DIR = REPO_ROOT / "backend"
TYPES_FILE = REPO_ROOT / "frontend" / "src" / "types" / "api.ts"
CLIENT_FILE = REPO_ROOT / "frontend" / "src" / "api" / "client.ts"
DEFAULT_OPENAPI_OUT = REPO_ROOT / "docs" / "poc" / "phase4_openapi_snapshot.json"
DEFAULT_AUDIT_JSON_OUT = REPO_ROOT / "docs" / "poc" / "phase4_contract_audit_output.json"

TINY_PNG = (
    b"\x89PNG\r\n\x1a\n\x00\x00\x00\rIHDR\x00\x00\x00\x01\x00\x00\x00\x01"
    b"\x08\x02\x00\x00\x00\x90wS\xde\x00\x00\x00\x0cIDATx\x9cc```\x00\x00"
    b"\x00\x04\x00\x01\xf6\x178U\x00\x00\x00\x00IEND\xaeB`\x82"
)


@dataclass
class EndpointCheck:
    client_method: str
    verb: str
    path_template: str
    expected_response_type: str
    openapi_matched: bool
    openapi_schema: str | None
    phase5_deferred: bool
    notes: str = ""


def parse_ts_interfaces(ts_path: Path) -> dict[str, list[str]]:
    text = ts_path.read_text(encoding="utf-8")
    interfaces: dict[str, list[str]] = {}
    pattern = re.compile(r"export interface (\w+)\s*\{(.*?)\}", re.DOTALL)
    for name, body in pattern.findall(text):
        fields: list[str] = []
        for raw_line in body.splitlines():
            line = raw_line.strip()
            if not line or line.startswith("//") or line.startswith("|"):
                continue
            m = re.match(r"^([A-Za-z_]\w*)\??\s*:", line)
            if m:
                fields.append(m.group(1))
        interfaces[name] = fields
    return interfaces


def parse_ts_string_union(ts_path: Path, type_name: str) -> list[str]:
    text = ts_path.read_text(encoding="utf-8")
    m = re.search(rf"export type {re.escape(type_name)}\s*=\s*(.*?);", text, re.DOTALL)
    if not m:
        return []
    return re.findall(r"'([^']+)'", m.group(1))


def normalize_path_vars(path: str) -> str:
    return re.sub(r"\{[^}]+\}", "{var}", path)


def build_client_endpoint_spec() -> list[tuple[str, str, str, str, bool]]:
    """Every backend-calling method in frontend/src/api/client.ts."""
    return [
        ("register", "POST", "/api/v1/auth/register", "AuthResponse", False),
        ("login", "POST", "/api/v1/auth/login", "AuthResponse", False),
        ("logout", "POST", "/api/v1/auth/logout", "void", False),
        ("me", "GET", "/api/v1/auth/me", "User", False),
        ("updateProfile", "PATCH", "/api/v1/auth/me", "User", False),
        ("importSource", "POST", "/api/v1/workspaces/{wid}/sources/url", "DocumentItem", False),
        ("updateSource", "PATCH", "/api/v1/workspaces/{wid}/documents/{did}", "DocumentItem", False),
        ("reprocessSource", "POST", "/api/v1/workspaces/{wid}/documents/{did}/reprocess", "DocumentItem", False),
        ("getSegments", "GET", "/api/v1/workspaces/{wid}/documents/{did}/segments", "SourceSegment[]", False),
        ("updateSegment", "PATCH", "/api/v1/workspaces/{wid}/documents/{did}/segments", "SourceSegment[]", False),
        ("generateChapters", "POST", "/api/v1/workspaces/{wid}/documents/{did}/chapters/generate", "SourceSegment[]", False),
        ("getHomeSummary", "GET", "/api/v1/home/summary", "HomeSummary", False),
        ("getSpaces", "GET", "/api/v1/spaces", "Space[]", False),
        ("getSpace", "GET", "/api/v1/spaces/{sid}", "Space", False),
        ("createSpace", "POST", "/api/v1/spaces", "Space", False),
        ("updateSpace", "PATCH", "/api/v1/spaces/{sid}", "Space", False),
        ("deleteSpace", "DELETE", "/api/v1/spaces/{sid}", "void", False),
        ("getFiles", "GET", "/api/v1/files", "LibraryFile[]", False),
        ("touchWorkspace", "POST", "/api/v1/workspaces/{wid}/touch", "Workspace", False),
        ("duplicateWorkspace", "POST", "/api/v1/workspaces/{wid}/duplicate", "Workspace", False),
        ("downloadDocument", "GET", "/api/v1/workspaces/{wid}/documents/{did}/file", "FileResponse", False),
        ("exportMarkdown", "GET", "/api/v1/workspaces/{wid}/export/markdown", "text/markdown", False),
        ("getWorkspaces", "GET", "/api/v1/workspaces", "Workspace[]", False),
        ("createWorkspace", "POST", "/api/v1/workspaces", "Workspace", False),
        ("updateWorkspace", "PATCH", "/api/v1/workspaces/{wid}", "Workspace", False),
        ("updateWorkspaceCustomization", "PATCH", "/api/v1/workspaces/{wid}", "Workspace", False),
        ("uploadWorkspaceCover", "POST", "/api/v1/workspaces/{wid}/cover", "CoverUploadResponse", False),
        ("deleteWorkspace", "DELETE", "/api/v1/workspaces/{wid}", "void", False),
        ("getDocuments", "GET", "/api/v1/workspaces/{wid}/documents", "DocumentItem[]", False),
        ("uploadDocuments", "POST", "/api/v1/workspaces/{wid}/documents", "UploadResponse", False),
        ("toggleDocumentSelection", "PATCH", "/api/v1/workspaces/{wid}/documents/{did}", "DocumentItem", False),
        ("getDocumentFileUrl", "GET", "/api/v1/workspaces/{wid}/documents/{did}/file", "FileResponse", False),
        ("getDocumentPage", "GET", "/api/v1/workspaces/{wid}/documents/{did}/pages/{page_number}", "DocumentPageContent", False),
        ("deleteDocument", "DELETE", "/api/v1/workspaces/{wid}/documents/{did}", "void", False),
        ("getConversations", "GET", "/api/v1/workspaces/{wid}/conversations", "Conversation[]", False),
        ("createConversation", "POST", "/api/v1/workspaces/{wid}/conversations", "Conversation", False),
        ("deleteConversation", "DELETE", "/api/v1/workspaces/{wid}/conversations/{cid}", "void", False),
        ("getMessages", "GET", "/api/v1/workspaces/{wid}/conversations/{cid}/messages", "Message[]", False),
        ("queryConversation", "POST", "/api/v1/workspaces/{wid}/conversations/{cid}/query", "QueryResponse", False),
        ("listChatModels", "GET", "/api/v1/workspaces/{wid}/conversations/models", "ChatModelOption[]", False),
        ("updateConversation", "PATCH", "/api/v1/workspaces/{wid}/conversations/{cid}", "Conversation", False),
        ("setMessageFeedback", "PATCH", "/api/v1/workspaces/{wid}/conversations/{cid}/messages/{mid}/feedback", "Message", False),
        ("streamQueryConversation", "POST", "/api/v1/workspaces/{wid}/conversations/{cid}/query/stream", "EventStream", False),
        ("listNotes", "GET", "/api/v1/workspaces/{wid}/notes", "StudyNote[]", False),
        ("createNote", "POST", "/api/v1/workspaces/{wid}/notes", "StudyNote", False),
        ("getNote", "GET", "/api/v1/workspaces/{wid}/notes/{nid}", "StudyNote", False),
        ("updateNote", "PATCH", "/api/v1/workspaces/{wid}/notes/{nid}", "StudyNote", False),
        ("deleteNote", "DELETE", "/api/v1/workspaces/{wid}/notes/{nid}", "void", False),
        ("setNoteIndexed", "POST", "/api/v1/workspaces/{wid}/notes/{nid}/index-as-source", "StudyNote", False),
        ("exportNoteMarkdown", "GET", "/api/v1/workspaces/{wid}/notes/{nid}/export/markdown", "FileResponse", False),
        ("generateSummary", "POST", "/api/v1/workspaces/{wid}/summaries/generate", "StudyNote", False),
        ("getMediaArtifacts", "GET", "/api/v1/workspaces/{wid}/media", "MediaArtifact[]", False),
        ("getHealth", "GET", "/api/v1/health", "HealthStatus", False),
        ("getQuota", "GET", "/api/v1/usage/quota", "QuotaSnapshot", False),
        # Phase 5 media routes (now live)
        ("getAudioVoices", "GET", "/api/v1/workspaces/{wid}/audio-voices", "AudioVoices", False),
        ("generateWorkspaceOverview", "POST", "/api/v1/workspaces/{wid}/audio-overview", "AudioOverviewPayload", False),
        ("generateAudioOverview", "POST", "/api/v1/workspaces/{wid}/messages/{mid}/audio-overview", "AudioOverviewPayload", False),
        ("createExplainerVideo", "POST", "/api/v1/workspaces/{wid}/explainer-videos", "MediaArtifact", False),
        ("getMediaArtifact", "GET", "/api/v1/workspaces/{wid}/media/{aid}", "MediaArtifact", False),
        ("getMediaDownloadUrl", "GET", "/api/v1/workspaces/{wid}/media/{aid}/download", "FileResponse", False),
    ] + build_expansion_endpoint_spec()


def build_expansion_endpoint_spec() -> list[tuple[str, str, str, str, bool]]:
    """Read the factory declarations so newly wired UI APIs cannot escape the audit."""
    source = (CLIENT_FILE.parent / "expansion.ts").read_text(encoding="utf-8")
    result = []
    for line in source.splitlines():
        match = re.match(r"^    (\w+):.*?=> call<(.+?)>\((.*)", line)
        if not match:
            continue
        name, response, expression = match.groups()
        verb = re.search(r"json\('([A-Z]+)'", expression)
        method = verb.group(1) if verb else "GET"
        expression = expression.split(", json(")[0].split(", { signal")[0]
        expression = expression.replace("ws(wid)", "'/workspaces/{wid}'")
        expression = re.sub(r"key\((\w+)\)", r"'{\1}'", expression)
        expression = re.sub(r"\+\s*index\s*\+", "+ '{index}' +", expression)
        path = "".join(re.findall(r"'([^']*)'", expression)).split("?")[0]
        if not path.startswith("/"):
            raise ValueError(f"Cannot resolve expansion route for {name}")
        result.append((name, method, "/api/v1" + path, response.removeprefix("T."), False))
    if not result:
        raise ValueError("No expansion client routes discovered")
    return result


def verify_client_methods_exist(client_path: Path, expected: list[tuple[str, str, str, str, bool]]) -> list[str]:
    content = client_path.read_text(encoding="utf-8")
    expansion = client_path.parent / "expansion.ts"
    if expansion.is_file():
        content += "\n" + expansion.read_text(encoding="utf-8")
    missing = [name for name, _, _, _, _ in expected if not re.search(rf"\b{re.escape(name)}\s*(?:\(|:)", content)]
    return missing


def resolve_schema_fields(openapi: dict[str, Any], schema_ref_or_obj: dict[str, Any] | None) -> set[str]:
    if not schema_ref_or_obj:
        return set()
    schemas = openapi.get("components", {}).get("schemas", {})
    if "$ref" in schema_ref_or_obj:
        ref_name = schema_ref_or_obj["$ref"].split("/")[-1]
        return set(schemas.get(ref_name, {}).get("properties", {}).keys())
    if schema_ref_or_obj.get("type") == "array" and "items" in schema_ref_or_obj:
        return resolve_schema_fields(openapi, schema_ref_or_obj["items"])
    if "anyOf" in schema_ref_or_obj:
        fields: set[str] = set()
        for opt in schema_ref_or_obj["anyOf"]:
            fields |= resolve_schema_fields(openapi, opt)
        return fields
    return set(schema_ref_or_obj.get("properties", {}).keys())


def audit_openapi(openapi: dict[str, Any], ts_interfaces: dict[str, list[str]]) -> tuple[list[EndpointCheck], dict[str, Any]]:
    normalized_paths: dict[str, dict[str, Any]] = {}
    for route_path, methods in openapi.get("paths", {}).items():
        normalized_paths[normalize_path_vars(route_path)] = methods

    checks: list[EndpointCheck] = []
    for method_name, verb, route, ts_type, deferred in build_client_endpoint_spec():
        norm_route = normalize_path_vars(route)
        path_entry = normalized_paths.get(norm_route, {})
        op = path_entry.get(verb.lower())
        schema_name: str | None = None
        matched = op is not None
        if op:
            responses = op.get("responses", {})
            ok_resp = responses.get("200") or responses.get("201") or responses.get("202") or responses.get("204")
            if ok_resp and "content" in ok_resp:
                app_json = ok_resp["content"].get("application/json", {})
                schema_obj = app_json.get("schema", {})
                if "$ref" in schema_obj:
                    schema_name = schema_obj["$ref"].split("/")[-1]
                elif schema_obj.get("type") == "array" and "$ref" in schema_obj.get("items", {}):
                    schema_name = f"{schema_obj['items']['$ref'].split('/')[-1]}[]"
                elif "anyOf" in schema_obj:
                    schema_name = "MediaArtifact[] | FileResponse"
        note = "Deferred to Phase 5 (Audio/Video)" if deferred else ("OK" if matched else "MISSING ROUTE")
        checks.append(
            EndpointCheck(
                client_method=method_name,
                verb=verb,
                path_template=route,
                expected_response_type=ts_type,
                openapi_matched=matched,
                openapi_schema=schema_name,
                phase5_deferred=deferred,
                notes=note,
            )
        )

    # Compare key Pydantic schemas vs TS interfaces
    schemas = openapi.get("components", {}).get("schemas", {})
    schema_pairs = {
        "User": "UserOut",
        "Space": "SpaceOut",
        "SourceSegment": "SourceSegmentOut",
        "HomeSummary": "HomeSummaryOut",
        "AuthResponse": "AuthResponse",
        "Workspace": "WorkspaceOut",
        "DocumentItem": "DocumentOut",
        "DocumentPageContent": "DocumentPageOut",
        "AcademicPageParagraph": "DocumentParagraphOut",
        "Conversation": "ConversationOut",
        "Citation": "CitationOut",
        "Message": "MessageOut",
        "QueryRequest": "QueryRequestIn",
        "QuerySelectedContext": "QuerySelectedContextIn",
        "QueryResponse": "QueryResponseOut",
        "QuotaSnapshot": "QuotaSnapshotOut",
        "HealthStatus": "HealthStatusOut",
        "UploadRejection": "UploadRejectionOut",
        "UploadResponse": "UploadResponseOut",
        "MediaArtifact": "MediaArtifactOut",
        "AudioOverviewPayload": "AudioOverviewPayloadOut",
        "AudioVoice": "AudioVoiceOut",
        "AudioVoices": "AudioVoicesOut",
    }
    schema_diff: dict[str, dict[str, list[str]]] = {}
    for ts_name, py_name in schema_pairs.items():
        ts_fields = set(ts_interfaces.get(ts_name, []))
        py_fields = set(schemas.get(py_name, {}).get("properties", {}).keys())
        schema_diff[ts_name] = {
            "missing_on_backend": sorted(ts_fields - py_fields),
            "extra_on_backend": sorted(py_fields - ts_fields),
        }

    icon_literals = parse_ts_string_union(TYPES_FILE, "WorkspaceIconKey")
    cover_variants = parse_ts_string_union(TYPES_FILE, "FeaturedCoverVariant")
    doc_error_codes = parse_ts_string_union(TYPES_FILE, "DocumentErrorCode")

    ws_update_props = schemas.get("WorkspaceUpdate", {}).get("properties", {})
    ws_out_props = schemas.get("WorkspaceOut", {}).get("properties", {})

    def _extract_enum(prop: dict[str, Any]) -> list[str]:
        if "enum" in prop:
            return list(prop["enum"])
        for opt in prop.get("anyOf", []):
            if "enum" in opt:
                return list(opt["enum"])
        return []

    enum_audit = {
        "WorkspaceIconKey": {
            "frontend": icon_literals,
            "backend_update": _extract_enum(ws_update_props.get("icon", {})),
            "backend_out": _extract_enum(ws_out_props.get("icon", {})),
        },
        "FeaturedCoverVariant": {
            "frontend": cover_variants,
            "backend_update": _extract_enum(ws_update_props.get("cover_variant", {})),
            "backend_out": _extract_enum(ws_out_props.get("cover_variant", {})),
        },
        "DocumentErrorCode": doc_error_codes,
    }
    return checks, {"schema_diff": schema_diff, "enum_audit": enum_audit}


def _make_pdf_bytes(text: str) -> bytes:
    doc = pymupdf.open()
    page = doc.new_page()
    page.insert_text((72, 72), text)
    raw = doc.tobytes()
    doc.close()
    return raw


def run_live_roundtrip(base_url: str, ts_interfaces: dict[str, list[str]]) -> dict[str, Any]:
    api = f"{base_url.rstrip('/')}/api/v1"
    email = f"contract_audit_{uuid.uuid4().hex[:8]}@campus.edu"
    pw = "AuditPass!2026"
    results: dict[str, Any] = {"base_url": base_url, "checks": {}}

    with httpx.Client(timeout=30.0, trust_env=False) as client:
        # 1. Health check
        h = client.get(f"{api}/health")
        assert h.status_code == 200, h.text
        h_json = h.json()
        assert set(ts_interfaces["HealthStatus"]).issubset(h_json.keys())
        results["checks"]["health"] = h_json

        # 2. Register & Login & /me + Error shapes (409, 401)
        reg = client.post(
            f"{api}/auth/register",
            json={"email": email, "full_name": "Contract Auditor", "password": pw},
        )
        assert reg.status_code == 201, reg.text
        reg_json = reg.json()
        assert {"user", "access_token"}.issubset(reg_json.keys())
        assert set(ts_interfaces["User"]).issubset(reg_json["user"].keys())

        dup = client.post(
            f"{api}/auth/register",
            json={"email": email, "full_name": "Dup", "password": pw},
        )
        assert dup.status_code == 409
        assert "error" in dup.json() and {"code", "message"}.issubset(dup.json()["error"].keys())

        bad_pw = client.post(f"{api}/auth/login", json={"email": email, "password": "wrong"})
        assert bad_pw.status_code == 401
        assert bad_pw.json()["error"]["code"] == "AUTH_UNAUTHORIZED"

        login = client.post(f"{api}/auth/login", json={"email": email, "password": pw})
        assert login.status_code == 200
        token = login.json()["access_token"]
        headers = {"Authorization": f"Bearer {token}"}

        me = client.get(f"{api}/auth/me", headers=headers)
        assert me.status_code == 200
        assert me.json()["email"] == email

        results["checks"]["auth_and_error_envelope"] = "PASS"

        # 3. Workspace creation + icon default + full customization PATCH + cover ?access_token= stream
        ws_res = client.post(
            f"{api}/workspaces",
            json={"name": "Contract Networks", "subject_code": "CS302", "description": "Audit"},
            headers=headers,
        )
        assert ws_res.status_code == 201, ws_res.text
        ws_json = ws_res.json()
        wid = ws_json["id"]
        assert ws_json["icon"] == "scroll"
        assert set(ts_interfaces["Workspace"]).issubset(ws_json.keys())

        patch_res = client.patch(
            f"{api}/workspaces/{wid}",
            json={
                "icon": "matrix",
                "is_featured": True,
                "is_archived": False,
                "publisher": "Campus CSE",
                "cover_variant": "networks",
                "linked_workspace_id": "ws_ref",
                "use_custom_summary": True,
                "custom_summary": "TCP handshake and routing algorithms.",
            },
            headers=headers,
        )
        assert patch_res.status_code == 200, patch_res.text
        assert patch_res.json()["icon"] == "matrix"
        assert patch_res.json()["cover_variant"] == "networks"

        cov = client.post(
            f"{api}/workspaces/{wid}/cover",
            files={"file": ("cover.png", TINY_PNG, "image/png")},
            headers=headers,
        )
        assert cov.status_code == 200, cov.text
        assert cov.json()["cover_image_url"] == f"/api/v1/workspaces/{wid}/media?asset=cover"
        cov_stream = client.get(f"{api}/workspaces/{wid}/media?asset=cover&access_token={token}")
        assert cov_stream.status_code == 200
        assert cov_stream.headers["content-type"].startswith("image/png")

        # Verify patching hydrated cover URL strips access_token in DB
        strip_patch = client.patch(
            f"{api}/workspaces/{wid}",
            json={"cover_image_url": f"http://localhost:8000/api/v1/workspaces/{wid}/media?asset=cover&access_token={token}"},
            headers=headers,
        )
        assert strip_patch.status_code == 200
        assert strip_patch.json()["cover_image_url"] == f"/api/v1/workspaces/{wid}/media?asset=cover"

        media_list = client.get(f"{api}/workspaces/{wid}/media", headers=headers)
        assert media_list.status_code == 200
        assert media_list.json() == []
        results["checks"]["workspace_customization_and_media"] = "PASS"
        profile = client.patch(f"{api}/auth/me", json={"daily_flashcard_goal": 15}, headers=headers)
        assert profile.status_code == 200 and profile.json()["daily_flashcard_goal"] == 15
        space = client.post(f"{api}/spaces", json={"name": "First term"}, headers=headers)
        assert space.status_code == 201, space.text
        sid = space.json()["id"]
        assert set(ts_interfaces["Space"]).issubset(space.json().keys())
        assert client.get(f"{api}/spaces/{sid}", headers=headers).json()["name"] == "First term"
        assert client.get(f"{api}/spaces", headers=headers).json()[0]["id"] == sid
        renamed = client.patch(f"{api}/spaces/{sid}", json={"name": "Second term"}, headers=headers)
        assert renamed.json()["name"] == "Second term"
        moved = client.patch(f"{api}/workspaces/{wid}", json={"space_id": sid, "is_starred": True}, headers=headers)
        assert moved.status_code == 200, moved.text
        assert moved.json()["space_id"] == sid and moved.json()["is_starred"]
        touched = client.post(f"{api}/workspaces/{wid}/touch", headers=headers)
        assert touched.json()["last_opened_at"] and touched.json()["updated_at"] == moved.json()["updated_at"]
        exported = client.get(f"{api}/workspaces/{wid}/export/markdown", headers=headers)
        assert exported.headers["content-type"].startswith("text/markdown") and ws_json["name"] in exported.text
        copy = client.post(f"{api}/workspaces/{wid}/duplicate", headers=headers)
        assert copy.status_code == 201 and copy.json()["space_id"] == sid
        assert client.delete(f"{api}/workspaces/{copy.json()['id']}", headers=headers).status_code == 204
        assert client.delete(f"{api}/spaces/{sid}", headers=headers).status_code == 204
        assert client.get(f"{api}/workspaces", headers=headers).json()[0]["space_id"] is None
        results["checks"]["page_lifecycle_and_profile"] = "PASS"
        catalog = client.get(f"{api}/workspaces/{wid}/audio-voices", headers=headers)
        assert catalog.status_code == 200
        voices = catalog.json()["voices"]
        assert all(set(v) == {"id", "label"} for v in voices)
        assert catalog.json()["default_voice_id"] == (voices[0]["id"] if voices else None)
        results["checks"]["audio_voices"] = "PASS"

        # 4. Upload mixed PDF + invalid + blank, poll until ready, check PageContent + ?access_token= file
        pdf_bytes = _make_pdf_bytes("TCP 3-way handshake SYN, SYN-ACK, ACK ensures reliable delivery in CS302.")
        up = client.post(
            f"{api}/workspaces/{wid}/documents",
            files=[
                ("files", ("tcp_notes.pdf", pdf_bytes, "application/pdf")),
                ("files", ("bad.csv", b"hello", "text/csv")),
                ("files", ("empty.pdf", b"", "application/pdf")),
            ],
            headers=headers,
        )
        assert up.status_code == 202, up.text
        up_json = up.json()
        assert len(up_json["uploaded"]) == 1
        assert len(up_json["rejected"]) == 2
        assert {r["error_code"] for r in up_json["rejected"]} == {"UNSUPPORTED_FILE_TYPE", "PDF_EMPTY"}
        did = up_json["uploaded"][0]["id"]
        assert set(ts_interfaces["DocumentItem"]).issubset(up_json["uploaded"][0].keys())

        deadline = time.time() + 20.0
        doc_ready: dict[str, Any] | None = None
        while time.time() < deadline:
            docs = client.get(f"{api}/workspaces/{wid}/documents", headers=headers).json()
            match = next((d for d in docs if d["id"] == did), None)
            if match and match["status"] in ("ready", "low_quality_warning", "failed"):
                doc_ready = match
                break
            time.sleep(0.3)
        assert doc_ready and doc_ready["status"] == "ready", f"Doc did not become ready: {doc_ready}"

        library = client.get(f"{api}/files", params={"q": ws_json["name"], "source_type": "pdf"}, headers=headers)
        assert library.status_code == 200, library.text
        assert len(library.json()) == 1 and library.json()[0]["id"] == did
        assert library.json()[0]["workspace_name"] == ws_json["name"]
        results["checks"]["cross_page_files"] = "PASS"
        page = client.get(f"{api}/workspaces/{wid}/documents/{did}/pages/1", headers=headers)
        assert page.status_code == 200, page.text
        page_json = page.json()
        assert set(ts_interfaces["DocumentPageContent"]).issubset(page_json.keys())
        assert isinstance(page_json["paragraphs"], list) and len(page_json["paragraphs"]) >= 1
        assert "cleaned_text" in page_json and "quality_flag" in page_json

        pdf_stream = client.get(f"{api}/workspaces/{wid}/documents/{did}/file?access_token={token}")
        assert pdf_stream.status_code == 200
        assert pdf_stream.content.startswith(b"%PDF-")
        results["checks"]["documents_upload_page_stream"] = "PASS"

        summary = client.get(f"{api}/home/summary", headers=headers)
        assert summary.status_code == 200, summary.text
        assert set(ts_interfaces["HomeSummary"]).issubset(summary.json())
        assert [w["id"] for w in summary.json()["recent"]] == [wid]
        assert summary.json()["counts"] == {"spaces": 0, "pages": 1, "files": 1}
        results["checks"]["home_summary"] = "PASS"

        # 5. Conversations + OOS/empty threshold shape check on /query + Quota
        conv_res = client.post(f"{api}/workspaces/{wid}/conversations", json={}, headers=headers)
        assert conv_res.status_code == 201, conv_res.text
        conv_json = conv_res.json()
        cid = conv_json["id"]
        assert set(ts_interfaces["Conversation"]).issubset(conv_json.keys())

        # Deselect doc and test NO_ACTIVE_SOURCES error shape (zero Gemini tokens spent)
        sel_off = client.patch(
            f"{api}/workspaces/{wid}/documents/{did}",
            json={"is_selected": False},
            headers=headers,
        )
        assert sel_off.status_code == 200
        assert sel_off.json()["is_selected"] is False
        no_src = client.post(
            f"{api}/workspaces/{wid}/conversations/{cid}/query",
            json={"question": "What is TCP?", "input_mode": "text"},
            headers=headers,
        )
        assert no_src.status_code == 400
        assert no_src.json()["error"]["code"] == "NO_ACTIVE_SOURCES"

        no_vid_src = client.post(
            f"{api}/workspaces/{wid}/explainer-videos",
            json={"topic": "TCP Congestion Control"},
            headers=headers,
        )
        assert no_vid_src.status_code == 400
        assert no_vid_src.json()["error"]["code"] == "NO_ACTIVE_SOURCES"

        media_list = client.get(f"{api}/workspaces/{wid}/media", headers=headers)
        assert media_list.status_code == 200
        assert isinstance(media_list.json(), list)

        missing_aid = str(uuid.uuid4())
        miss_art = client.get(f"{api}/workspaces/{wid}/media/{missing_aid}", headers=headers)
        assert miss_art.status_code == 404
        assert miss_art.json()["error"]["code"] == "MEDIA_NOT_FOUND"

        unauth_dl = client.get(f"{api}/workspaces/{wid}/media/{missing_aid}/download")
        assert unauth_dl.status_code == 401
        assert unauth_dl.json()["error"]["code"] == "AUTH_UNAUTHORIZED"

        miss_dl = client.get(
            f"{api}/workspaces/{wid}/media/{missing_aid}/download?access_token={token}"
        )
        assert miss_dl.status_code == 404
        assert miss_dl.json()["error"]["code"] == "MEDIA_NOT_FOUND"

        quota = client.get(f"{api}/usage/quota", headers=headers)
        assert quota.status_code == 200
        assert set(ts_interfaces["QuotaSnapshot"]).issubset(quota.json().keys())
        results["checks"]["conversations_quota_and_errors"] = "PASS"

        # Upload real text in both formats and round-trip logical pages and original bytes.
        text_bytes = ("Café study notes. TCP manages network congestion and reliable delivery. " * 5).encode("utf-8")
        md_bytes = b"# Revision\n\n" + text_bytes + b"\fCheckpoint two. " + text_bytes
        batch = client.post(f"{api}/workspaces/{wid}/documents", headers=headers, files=[
            ("files", ("revision.txt", text_bytes, "text/plain")),
            ("files", ("outline.md", md_bytes, "text/markdown")),
            ("files", ("malformed.txt", b"\xff", "text/plain")),
        ])
        assert batch.status_code == 202, batch.text
        assert [r["error_code"] for r in batch.json()["rejected"]] == ["INVALID_TEXT"]
        items = batch.json()["uploaded"]
        assert {d["source_type"] for d in items} == {"text", "markdown"}
        for document in items:
            is_md = document["source_type"] == "markdown"
            base = f"{api}/workspaces/{wid}/documents/{document['id']}"
            deadline = time.monotonic() + 30
            while time.monotonic() < deadline:
                rows = client.get(f"{api}/workspaces/{wid}/documents", headers=headers).json()
                row = next(r for r in rows if r["id"] == document["id"])
                if row["status"] in ("ready", "low_quality_warning", "failed"):
                    break
                time.sleep(0.2)
            assert row["status"] in ("ready", "low_quality_warning") and row["chunk_count"] > 0, row
            page = client.get(f"{base}/pages/{2 if is_md else 1}", headers=headers)
            assert page.status_code == 200 and "Café" in page.json()["cleaned_text"]
            assert client.get(f"{base}/file", headers=headers).content == (md_bytes if is_md else text_bytes)
        results["checks"]["text_and_markdown_round_trip"] = "PASS"

        # 6. A manually supplied transcript keeps this check independent of external sites.
        source = client.post(f"{api}/workspaces/{wid}/sources/url", headers=headers, json={
            "url": "https://youtu.be/J7DzL2_Na80",
            "transcript": "00:00 An introduction to the course and its learning objectives.\n"
                          "00:12 The second section covers a practical example and its solution.",
        })
        assert source.status_code == 201, source.text
        video = source.json()
        assert video["source_type"] == "youtube" and video["external_id"] == "J7DzL2_Na80"
        base = f"{api}/workspaces/{wid}/documents/{video['id']}"

        def wait_for_source() -> None:
            for _ in range(100):
                entries = client.get(f"{api}/workspaces/{wid}/documents", headers=headers).json()
                item = next(r for r in entries if r["id"] == video["id"])
                if item["status"] == "ready":
                    assert item["page_count"] == 2 and item["chunk_count"] >= 1
                    return
                assert item["status"] != "failed", item
                time.sleep(0.25)
            raise AssertionError("Transcript was not indexed in time")

        wait_for_source()
        lines = client.get(base + "/segments", headers=headers).json()
        assert len(lines) == 2 and lines[1]["start_sec"] == 12
        assert set(ts_interfaces["SourceSegment"]).issubset(lines[1])
        patch = client.patch(base, headers=headers, json={
            "display_name": "Test lecture", "scope_range_json": {"start_sec": 1, "end_sec": 10},
        })
        assert patch.status_code == 200 and patch.json()["display_name"] == "Test lecture", patch.text
        edit = client.patch(base + "/segments", headers=headers, json={
            "id": lines[0]["id"], "text": "The revised course introduction and learning objectives.",
        })
        assert edit.status_code == 200 and edit.json()[0]["text"].startswith("The revised"), edit.text
        wait_for_source()
        reprocess = client.post(base + "/reprocess", headers=headers)
        assert reprocess.status_code == 202, reprocess.text
        wait_for_source()
        assert client.post(base + "/chapters/generate").status_code == 401
        assert "The revised" in client.get(base + "/pages/1", headers=headers).json()["cleaned_text"]
        results["checks"]["transcript_scope_and_reindex"] = "PASS"

        # 7. Delete workspace (cascade cleanup)
        del_ws = client.delete(f"{api}/workspaces/{wid}", headers=headers)
        assert del_ws.status_code == 204
        assert client.get(f"{api}/workspaces", headers=headers).json() == []
        results["checks"]["cascade_delete"] = "PASS"

    return results


def _port_open(host: str, port: int) -> bool:
    with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as s:
        s.settimeout(0.5)
        return s.connect_ex((host, port)) == 0


def _start_ephemeral_uvicorn(port: int) -> subprocess.Popen[bytes]:
    py = BACKEND_DIR / ".venv" / "Scripts" / "python.exe"
    env = os.environ.copy()
    env.setdefault("HF_HUB_DISABLE_XET", "1")
    proc = subprocess.Popen(
        [str(py), "-m", "uvicorn", "app.main:app", "--host", "127.0.0.1", "--port", str(port)],
        cwd=str(BACKEND_DIR),
        env=env,
        stdout=subprocess.DEVNULL,
        stderr=subprocess.DEVNULL,
    )
    deadline = time.time() + 60.0
    while time.time() < deadline:
        if _port_open("127.0.0.1", port):
            return proc
        if proc.poll() is not None:
            raise RuntimeError(f"Ephemeral uvicorn exited prematurely ({proc.returncode})")
        time.sleep(0.3)
    proc.terminate()
    raise TimeoutError("Timed out waiting for ephemeral uvicorn server to bind")


def main() -> int:
    parser = argparse.ArgumentParser(description="CampusDocs Phase 4 contract audit")
    parser.add_argument("--openapi-only", action="store_true", help="Inspect routes and schemas without creating or modifying any server data")
    parser.add_argument("--base-url", default="http://127.0.0.1:8018")
    parser.add_argument("--openapi-out", default=str(DEFAULT_OPENAPI_OUT))
    parser.add_argument("--out", default=str(DEFAULT_AUDIT_JSON_OUT))
    args = parser.parse_args()

    ts_interfaces = parse_ts_interfaces(TYPES_FILE)
    missing_methods = verify_client_methods_exist(CLIENT_FILE, build_client_endpoint_spec())
    if missing_methods:
        raise RuntimeError(f"Missing expected client.ts methods: {missing_methods}")

    proc: subprocess.Popen[bytes] | None = None
    parsed_port = int(args.base_url.rsplit(":", 1)[-1].split("/")[0])
    parsed_host = args.base_url.split("://")[-1].split(":")[0]
    if not _port_open(parsed_host, parsed_port):
        proc = _start_ephemeral_uvicorn(parsed_port)

    try:
        with httpx.Client(timeout=15.0, trust_env=False) as oa_client:
            openapi_resp = oa_client.get(f"{args.base_url.rstrip('/')}/openapi.json")
        openapi_resp.raise_for_status()
        openapi = openapi_resp.json()
        Path(args.openapi_out).write_text(json.dumps(openapi, indent=2), encoding="utf-8")

        endpoint_checks, schema_summary = audit_openapi(openapi, ts_interfaces)
        missing = [c for c in endpoint_checks if not c.openapi_matched and not c.phase5_deferred]
        if missing:
            raise RuntimeError("Unmatched API routes: " + ", ".join(c.client_method for c in missing))
        live_results = {"checks": {}, "executed": False} if args.openapi_only else run_live_roundtrip(args.base_url, ts_interfaces)

        # Verify QueryResponse fields directly from OpenAPI schema (even without consuming Gemini live credits)
        schemas = openapi["components"]["schemas"]
        qr_props = set(schemas["QueryResponseOut"]["properties"].keys())
        msg_props = set(schemas["MessageOut"]["properties"].keys())
        cit_props = set(schemas["CitationOut"]["properties"].keys())
        assert {"user_message", "assistant_message", "cached"}.issubset(qr_props)
        assert {"insufficient_evidence", "cached", "input_mode", "citations"}.issubset(msg_props)
        assert {"index", "document_id", "file_name", "page_number", "chunk_id", "excerpt", "score"}.issubset(cit_props)

        report = {
            "openapi_path_count": len(openapi.get("paths", {})),
            "client_methods_checked": len(endpoint_checks),
            "phase4_routes_matched": sum(1 for c in endpoint_checks if not c.phase5_deferred and c.openapi_matched),
            "phase4_routes_total": sum(1 for c in endpoint_checks if not c.phase5_deferred),
            "phase5_deferred_routes": [c.path_template for c in endpoint_checks if c.phase5_deferred],
            "endpoints": [asdict(c) for c in endpoint_checks],
            "schema_summary": schema_summary,
            "live_roundtrip": live_results,
            "openapi_only": args.openapi_only,
        }
        Path(args.out).write_text(json.dumps(report, indent=2), encoding="utf-8")
        print(
            json.dumps(
                {
                    "status": "PASS",
                    "openapi_paths": report["openapi_path_count"],
                    "phase4_routes_matched": f"{report['phase4_routes_matched']}/{report['phase4_routes_total']}",
                    "phase5_deferred": len(report["phase5_deferred_routes"]),
                    "live_checks": list(live_results["checks"].keys()),
                },
                indent=2,
            )
        )
        return 0
    finally:
        if proc is not None:
            proc.terminate()
            try:
                proc.wait(timeout=5)
            except subprocess.TimeoutExpired:
                proc.kill()


if __name__ == "__main__":
    sys.exit(main())
