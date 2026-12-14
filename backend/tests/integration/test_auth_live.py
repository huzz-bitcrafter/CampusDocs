"""Integration tests for Phase 4 T2 live auth flow and error envelope mapping."""

from __future__ import annotations

from datetime import datetime, timedelta, timezone
import uuid

from fastapi.testclient import TestClient
import jwt

from app.core.config import Settings


def test_auth_register_login_duplicate_wrong_password_and_expired_token(
    client: TestClient,
    test_settings: Settings,
) -> None:
    email = f"t2_test_{uuid.uuid4().hex[:8]}@campus.edu"
    pw = "StudentPass123!"

    # 1. Register -> 201 + UserOut + JWT
    reg = client.post(
        "/api/v1/auth/register",
        json={"email": email, "full_name": "T2 Student", "password": pw},
    )
    assert reg.status_code == 201
    reg_body = reg.json()
    assert reg_body["user"]["email"] == email
    assert len(reg_body["access_token"]) > 20

    # 2. Authenticated /me + /workspaces
    headers = {"Authorization": f"Bearer {reg_body['access_token']}"}
    me = client.get("/api/v1/auth/me", headers=headers)
    assert me.status_code == 200
    assert me.json()["email"] == email
    assert client.get("/api/v1/workspaces", headers=headers).status_code == 200

    # 3. Duplicate email -> 409 AUTH_EMAIL_EXISTS
    dup = client.post(
        "/api/v1/auth/register",
        json={"email": email, "full_name": "Dup", "password": pw},
    )
    assert dup.status_code == 409
    assert dup.json()["error"]["code"] == "AUTH_EMAIL_EXISTS"

    # 4. Wrong password -> 401 AUTH_UNAUTHORIZED
    bad_pw = client.post("/api/v1/auth/login", json={"email": email, "password": "WrongPassword!"})
    assert bad_pw.status_code == 401
    assert bad_pw.json()["error"]["code"] == "AUTH_UNAUTHORIZED"

    # 5. Tampered / expired token -> 401 AUTH_UNAUTHORIZED
    expired = jwt.encode(
        {
            "sub": reg_body["user"]["id"],
            "type": "access",
            "exp": datetime.now(timezone.utc) - timedelta(minutes=5),
        },
        test_settings.JWT_SECRET_KEY,
        algorithm=test_settings.JWT_ALGORITHM,
    )
    exp_res = client.get("/api/v1/auth/me", headers={"Authorization": f"Bearer {expired}"})
    assert exp_res.status_code == 401
    assert exp_res.json()["error"]["code"] == "AUTH_UNAUTHORIZED"

    # 6. Logout -> 204
    assert client.post("/api/v1/auth/logout", json={}).status_code == 204
