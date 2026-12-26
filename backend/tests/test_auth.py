import uuid

import pytest
from fastapi.testclient import TestClient

from app.database.session import SessionLocal
from app.main import app
from app.modules.auth.models import PasswordResetTokenModel, UserModel
from app.modules.security.service import auth_rate_limiter, hash_token

client = TestClient(app)


@pytest.fixture(autouse=True)
def _reset_rate_limiter() -> None:
    auth_rate_limiter.reset()


def _register_user(suffix: str, password: str = "MonochromePass123!") -> dict[str, object]:
    email = f"user-{suffix}@relax.local"
    resp = client.post(
        "/api/v1/auth/register",
        json={
            "displayName": f"User {suffix}",
            "email": email,
            "password": password,
            "passwordConfirm": password,
            "acceptTerms": True,
            "deviceName": "Pytest Client",
            "platform": "web",
        },
    )
    assert resp.status_code == 201, resp.text
    return resp.json()


def test_register_argon2id_and_duplicate_conflict() -> None:
    uid = uuid.uuid4().hex[:8]
    data = _register_user(uid)
    assert data["email"] == f"user-{uid}@relax.local"
    assert data["isVerified"] is False
    assert data["emailDeliveryConfigured"] is False
    assert isinstance(data["accessToken"], str) and len(data["accessToken"]) > 20

    with SessionLocal() as db:
        user = db.get(UserModel, data["userId"])
        assert user is not None
        assert user.password_hash.startswith("$argon2id$")

    dup = client.post(
        "/api/v1/auth/register",
        json={
            "displayName": "Dup",
            "email": f"user-{uid}@relax.local",
            "password": "MonochromePass123!",
            "passwordConfirm": "MonochromePass123!",
            "acceptTerms": True,
        },
    )
    assert dup.status_code == 409


def test_login_refresh_and_session_revocation() -> None:
    uid = uuid.uuid4().hex[:8]
    _register_user(uid)
    email = f"user-{uid}@relax.local"

    bad = client.post(
        "/api/v1/auth/login",
        json={"email": email, "password": "WrongPassword!"},
    )
    assert bad.status_code == 401

    good = client.post(
        "/api/v1/auth/login",
        json={"email": email, "password": "MonochromePass123!"},
    )
    assert good.status_code == 200
    token1 = good.json()["accessToken"]

    me = client.get("/api/v1/users/me", headers={"Authorization": f"Bearer {token1}"})
    assert me.status_code == 200
    assert me.json()["email"] == email

    refreshed = client.post("/api/v1/auth/refresh", headers={"Authorization": f"Bearer {token1}"})
    assert refreshed.status_code == 200
    token2 = refreshed.json()["accessToken"]
    assert token2 != token1

    sessions = client.get("/api/v1/auth/sessions", headers={"Authorization": f"Bearer {token2}"})
    assert sessions.status_code == 200
    assert len(sessions.json()) >= 1

    revoked = client.post(
        "/api/v1/auth/sessions/revoke",
        json={"revokeAll": True},
        headers={"Authorization": f"Bearer {token2}"},
    )
    assert revoked.status_code == 200
    assert revoked.json()["revokedCount"] >= 1

    after_revoke = client.get("/api/v1/users/me", headers={"Authorization": f"Bearer {token2}"})
    assert after_revoke.status_code == 401


def test_password_reset_revokes_existing_sessions() -> None:
    uid = uuid.uuid4().hex[:8]
    reg = _register_user(uid)
    email = f"user-{uid}@relax.local"
    old_token = str(reg["accessToken"])

    forgot = client.post("/api/v1/auth/forgot-password", json={"email": email})
    assert forgot.status_code == 200
    assert forgot.json()["emailDeliveryConfigured"] is False

    # Simulate issuing a reset token directly via DB to test single-use reset + revocation
    raw_reset = f"reset-{uuid.uuid4().hex}"
    from datetime import UTC, datetime, timedelta

    with SessionLocal() as db:
        db.add(
            PasswordResetTokenModel(
                user_id=str(reg["userId"]),
                token_hash=hash_token(raw_reset),
                expires_at=datetime.now(UTC) + timedelta(minutes=30),
            )
        )
        db.commit()

    reset_resp = client.post(
        "/api/v1/auth/reset-password",
        json={"token": raw_reset, "newPassword": "NewMonochromePass456!"},
    )
    assert reset_resp.status_code == 200
    assert reset_resp.json()["reset"] is True

    # Old session must be revoked
    assert (
        client.get("/api/v1/users/me", headers={"Authorization": f"Bearer {old_token}"}).status_code
        == 401
    )

    # New password works
    new_login = client.post(
        "/api/v1/auth/login",
        json={"email": email, "password": "NewMonochromePass456!"},
    )
    assert new_login.status_code == 200


def test_cross_user_playlist_isolation_sharing_and_collaboration() -> None:
    u1 = _register_user(uuid.uuid4().hex[:8])
    u2 = _register_user(uuid.uuid4().hex[:8])
    h1 = {"Authorization": f"Bearer {u1['accessToken']}"}
    h2 = {"Authorization": f"Bearer {u2['accessToken']}"}

    pl = client.post(
        "/api/v1/playlists",
        json={"title": "Private Session", "visibility": "private"},
        headers=h1,
    )
    assert pl.status_code == 201
    pid = pl.json()["id"]

    # User 2 cannot read or edit User 1's private playlist
    assert client.get(f"/api/v1/playlists/{pid}", headers=h2).status_code == 403
    assert (
        client.patch(f"/api/v1/playlists/{pid}", json={"title": "Hacked"}, headers=h2).status_code
        == 403
    )

    # User 1 generates a share link
    share = client.post(f"/api/v1/playlists/{pid}/share", headers=h1)
    assert share.status_code == 200
    share_token = share.json()["shareToken"]
    shared_view = client.get(f"/api/v1/playlists/shared/{share_token}")
    assert shared_view.status_code == 200
    assert shared_view.json()["id"] == pid

    # User 1 adds User 2 as editor collaborator
    collab = client.post(
        f"/api/v1/playlists/{pid}/collaborators",
        json={"memberId": u2["userId"], "role": "editor"},
        headers=h1,
    )
    assert collab.status_code == 200

    # User 2 can now add a track, but still cannot delete the playlist
    add_trk = client.post(
        f"/api/v1/playlists/{pid}/tracks",
        json={
            "trackId": "t-collab-1",
            "title": "Collab Track",
            "artistName": "RELAX",
            "durationMs": 120000,
        },
        headers=h2,
    )
    assert add_trk.status_code == 200
    assert len(add_trk.json()["entries"]) == 1

    assert client.delete(f"/api/v1/playlists/{pid}", headers=h2).status_code == 403


def test_user_data_export_and_account_deletion() -> None:
    uid = uuid.uuid4().hex[:8]
    reg = _register_user(uid)
    headers = {"Authorization": f"Bearer {reg['accessToken']}"}

    export = client.get("/api/v1/users/me/export", headers=headers)
    assert export.status_code == 200
    body = export.json()
    assert body["user"]["email"] == f"user-{uid}@relax.local"
    assert "password_hash" not in str(body)

    deleted = client.post(
        "/api/v1/users/me/delete",
        json={"password": "MonochromePass123!", "confirm": True},
        headers=headers,
    )
    assert deleted.status_code == 200
    assert deleted.json()["deleted"] is True

    # Session is gone
    assert client.get("/api/v1/users/me", headers=headers).status_code == 401


def test_login_rate_limiting() -> None:
    uid = uuid.uuid4().hex[:8]
    _register_user(uid)
    email = f"user-{uid}@relax.local"

    for _ in range(10):
        resp = client.post(
            "/api/v1/auth/login",
            json={"email": email, "password": "WrongPassword!"},
        )
        assert resp.status_code == 401

    throttled = client.post(
        "/api/v1/auth/login",
        json={"email": email, "password": "WrongPassword!"},
    )
    assert throttled.status_code == 429
