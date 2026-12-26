import pytest
from fastapi.testclient import TestClient

from app.core.config import Settings
from app.main import app

client = TestClient(app)


def test_security_headers_present_on_api_responses() -> None:
    resp = client.get("/api/v1/health")
    assert resp.status_code == 200
    assert resp.headers.get("X-Content-Type-Options") == "nosniff"
    assert resp.headers.get("X-Frame-Options") == "DENY"
    assert resp.headers.get("Referrer-Policy") == "strict-origin-when-cross-origin"


def test_production_secret_key_validation_rejects_default() -> None:
    with pytest.raises(RuntimeError, match="SECRET_KEY"):
        Settings(app_env="production").validate_production_security()

    # Non-default strong key succeeds
    Settings(
        app_env="production",
        secret_key="relax-prod-verified-random-key-example-64chars-long",
    ).validate_production_security()


def test_protected_endpoints_reject_unauthenticated_requests() -> None:
    for path in (
        "/api/v1/users/me",
        "/api/v1/sync/status",
        "/api/v1/sync/snapshot",
        "/api/v1/connect/devices",
    ):
        resp = client.get(path)
        assert resp.status_code == 401, f"Expected 401 for {path}, got {resp.status_code}"


def test_client_guest_id_cannot_authenticate_backend() -> None:
    resp = client.get(
        "/api/v1/users/me",
        headers={"Authorization": "Bearer guest_client_generated_id"},
    )
    assert resp.status_code == 401


def test_google_token_endpoint_requires_configured_client_id() -> None:
    resp = client.post(
        "/api/v1/auth/google/token",
        json={"idToken": "x" * 32},
    )
    assert resp.status_code in (401, 503)


def test_google_token_endpoint_rejects_invalid_token_without_500(monkeypatch) -> None:
    from app.core.config import get_settings

    monkeypatch.setenv("GOOGLE_CLIENT_ID", "test-client-id.apps.googleusercontent.com")
    get_settings.cache_clear()
    try:
        resp = client.post(
            "/api/v1/auth/google/token",
            json={"idToken": "x" * 32},
        )
        assert resp.status_code == 401
    finally:
        get_settings.cache_clear()


def test_google_token_endpoint_full_login_flow(monkeypatch) -> None:
    from google.oauth2 import id_token as google_id_token

    from app.core.config import get_settings

    monkeypatch.setenv("GOOGLE_CLIENT_ID", "test-client-id.apps.googleusercontent.com")
    get_settings.cache_clear()
    monkeypatch.setattr(
        google_id_token,
        "verify_oauth2_token",
        lambda token, req, aud: {
            "iss": "https://accounts.google.com",
            "sub": "google_sub_test_12345",
            "email": "google.tester@example.com",
            "email_verified": True,
            "name": "Google Tester",
            "picture": "https://example.com/avatar.png",
        },
    )
    try:
        resp = client.post(
            "/api/v1/auth/google/token",
            json={"idToken": "valid.mock.google.id.token.string"},
        )
        assert resp.status_code == 200
        body = resp.json()
        assert body["email"] == "google.tester@example.com"
        assert body["accessToken"]
        assert body["userId"].startswith("usr_")
    finally:
        get_settings.cache_clear()
