from fastapi.testclient import TestClient

from app.main import app

client = TestClient(app)


def test_list_providers_only_spotify_and_youtube() -> None:
    resp = client.get("/api/v1/streaming/providers")
    assert resp.status_code == 200
    providers = resp.json()
    ids = {p["id"] for p in providers}
    assert ids == {"spotify", "youtube"}

    # Unwanted providers must not be present or toggleable
    for removed in ("audius", "internet_archive", "jamendo", "apple_music"):
        assert removed not in ids
        toggle_removed = client.post(
            f"/api/v1/streaming/providers/{removed}/toggle",
            json={"enabled": True},
        )
        assert toggle_removed.status_code == 404


def test_toggle_youtube_and_clear_cache() -> None:
    toggle_off = client.post("/api/v1/streaming/providers/youtube/toggle", json={"enabled": False})
    assert toggle_off.status_code == 200
    assert toggle_off.json()["enabled"] is False

    resp = client.delete("/api/v1/streaming/cache")
    assert resp.status_code == 200
    assert "clearedEntries" in resp.json()
