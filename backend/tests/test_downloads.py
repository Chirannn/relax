import uuid

from fastapi.testclient import TestClient

from app.main import app

client = TestClient(app)


def _register(suffix: str) -> dict[str, object]:
    resp = client.post(
        "/api/v1/auth/register",
        json={
            "displayName": f"Offline {suffix}",
            "email": f"offline-{suffix}@relax.local",
            "password": "MonochromePass123!",
            "passwordConfirm": "MonochromePass123!",
            "acceptTerms": True,
        },
    )
    assert resp.status_code == 201
    return resp.json()


def test_download_capabilities_and_authorization() -> None:
    caps = client.get("/api/v1/downloads/capabilities")
    assert caps.status_code == 200
    assert any(c["providerId"] == "librivox" and c["supportsPermanentDownload"] for c in caps.json())

    # Streaming-only provider denied
    denied = client.post(
        "/api/v1/downloads/authorize",
        json={
            "contentId": "aud-1",
            "providerId": "audius",
            "sourceUrl": "https://example.com/track.mp3",
        },
    )
    assert denied.status_code == 403

    # SSRF blocked
    ssrf = client.post(
        "/api/v1/downloads/authorize",
        json={
            "contentId": "rss-1",
            "providerId": "rss",
            "sourceUrl": "http://127.0.0.1/secret.mp3",
        },
    )
    assert ssrf.status_code == 400


def test_download_manifest_isolation_and_preferences() -> None:
    u1 = _register(uuid.uuid4().hex[:8])
    u2 = _register(uuid.uuid4().hex[:8])
    h1 = {"Authorization": f"Bearer {u1['accessToken']}"}
    h2 = {"Authorization": f"Bearer {u2['accessToken']}"}

    created = client.post(
        "/api/v1/downloads/manifests",
        json={
            "contentId": "ep-dl-1",
            "category": "podcast",
            "title": "Monochrome Cast",
            "providerId": "rss",
            "quality": "normal",
            "byteSize": 2048,
            "sha256": "abc123",
        },
        headers=h1,
    )
    assert created.status_code == 200
    mid = created.json()["id"]

    # User 2 cannot delete User 1's manifest
    assert client.delete(f"/api/v1/downloads/manifests/{mid}", headers=h2).status_code == 403
    assert client.delete(f"/api/v1/downloads/manifests/{mid}", headers=h1).status_code == 200

    prefs = client.put(
        "/api/v1/downloads/preferences",
        json={
            "offlineMode": True,
            "wifiOnly": True,
            "maxConcurrentDownloads": 2,
            "storageBudgetMb": 1024,
            "musicQuality": "high",
            "podcastQuality": "normal",
            "audiobookQuality": "normal",
            "smartDownloadsEnabled": False,
        },
        headers=h1,
    )
    assert prefs.status_code == 200
    assert prefs.json()["offlineMode"] is True
