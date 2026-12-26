from fastapi.testclient import TestClient

from app.main import app

client = TestClient(app)


def test_list_providers_audio_only() -> None:
    resp = client.get("/api/v1/streaming/providers")
    assert resp.status_code == 200
    providers = resp.json()
    ids = {p["id"] for p in providers}
    assert ids == {"audius", "internet_archive", "jamendo", "spotify"}

    audius = next(p for p in providers if p["id"] == "audius")
    assert audius["enabled"] is True
    ia = next(p for p in providers if p["id"] == "internet_archive")
    assert ia["enabled"] is True

    # Video providers must not be present or toggleable in audio streaming
    for removed in ("youtube", "apple_music"):
        assert removed not in ids
        toggle_removed = client.post(
            f"/api/v1/streaming/providers/{removed}/toggle",
            json={"enabled": True},
        )
        assert toggle_removed.status_code == 404


def test_toggle_audius_and_clear_cache() -> None:
    toggle_off = client.post("/api/v1/streaming/providers/audius/toggle", json={"enabled": False})
    assert toggle_off.status_code == 200
    assert toggle_off.json()["enabled"] is False

    toggle_on = client.post("/api/v1/streaming/providers/audius/toggle", json={"enabled": True})
    assert toggle_on.status_code == 200
    assert toggle_on.json()["enabled"] is True

    resp = client.delete("/api/v1/streaming/cache")
    assert resp.status_code == 200
    assert "clearedEntries" in resp.json()
