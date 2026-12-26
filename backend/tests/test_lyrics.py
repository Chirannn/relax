from unittest.mock import AsyncMock, patch

from fastapi.testclient import TestClient

from app.main import app
from app.modules.lyrics.providers import ProviderLyricsResult

client = TestClient(app)


def test_lyrics_providers_and_capabilities() -> None:
    providers = client.get("/api/v1/lyrics/providers")
    assert providers.status_code == 200
    items = providers.json()
    assert any(p["id"] == "lrclib" and p["status"] == "active" for p in items)

    caps = client.get("/api/v1/lyrics/capabilities")
    assert caps.status_code == 200
    assert caps.json()["localLrc"] is True


def test_lyrics_resolve_and_search_mocked() -> None:
    fake = ProviderLyricsResult(
        provider_id="lrclib",
        provider_lyrics_id="101",
        title="Monochrome",
        artist_name="RELAX",
        album_title="Silence",
        duration_ms=180000,
        synced_lyrics="[00:05.00] Monochrome sky",
        plain_lyrics="Monochrome sky",
        instrumental=False,
        attribution="Lyrics provided by LRCLIB (lrclib.net)",
    )
    with patch(
        "app.api.v1.lyrics.lrclib_provider.get_lyrics",
        new=AsyncMock(return_value=fake),
    ):
        res = client.get(
            "/api/v1/lyrics/resolve",
            params={"title": "Monochrome", "artist": "RELAX", "duration_sec": 180},
        )
        assert res.status_code == 200
        body = res.json()
        assert body["providerId"] == "lrclib"
        assert "[00:05.00]" in body["syncedLyrics"]

    with patch(
        "app.api.v1.lyrics.lrclib_provider.search_lyrics",
        new=AsyncMock(return_value=[fake]),
    ):
        sr = client.get("/api/v1/lyrics/search", params={"q": "Monochrome RELAX"})
        assert sr.status_code == 200
        assert len(sr.json()) == 1


def test_lyrics_preferences_timing_offset_and_feedback() -> None:
    pref_resp = client.put(
        "/api/v1/lyrics/preferences",
        json={
            "preferredProvider": "lrclib",
            "preferredLanguage": "ta",
            "preferredTranslationLanguage": "en",
            "autoRetrieve": True,
            "defaultDisplayMode": "standard",
            "fontSize": "lg",
            "autoScroll": True,
            "wordHighlight": True,
            "showTranslation": False,
        },
    )
    assert pref_resp.status_code == 200
    assert pref_resp.json()["preferredLanguage"] == "ta"

    off = client.put(
        "/api/v1/lyrics/timing-offset",
        json={"trackId": "trk-offset-1", "offsetMs": -500},
    )
    assert off.status_code == 200
    assert off.json()["offsetMs"] == -500

    got_off = client.get("/api/v1/lyrics/timing-offset/trk-offset-1")
    assert got_off.status_code == 200
    assert got_off.json()["offsetMs"] == -500

    fb = client.post(
        "/api/v1/lyrics/feedback",
        json={
            "trackId": "trk-offset-1",
            "providerId": "lrclib",
            "reason": "timing_mismatch",
        },
    )
    assert fb.status_code == 200
    assert fb.json()["recorded"] is True
