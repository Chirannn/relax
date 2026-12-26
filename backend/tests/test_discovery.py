from unittest.mock import AsyncMock, patch

from fastapi.testclient import TestClient

from app.integrations.music_providers.base import NormalizedArtistSummary, NormalizedTrack
from app.integrations.music_providers.registry import provider_registry
from app.main import app

client = TestClient(app)


def test_explore_taxonomy() -> None:
    resp = client.get("/api/v1/discovery/explore")
    assert resp.status_code == 200
    data = resp.json()
    assert "Ambient" in data["genres"]
    assert "Relax" in data["moods"]
    assert "Tamil" in data["indianLanguages"]
    assert "Hindi" in data["indianLanguages"]
    assert "English" in data["internationalLanguages"]


def test_trending_and_feedback_filtering_with_mocked_provider() -> None:
    sample_tracks = [
        NormalizedTrack(
            id="spotify:trk_101",
            title="Munbe Vaa",
            artists=[NormalizedArtistSummary(id="spotify:artist:arr", name="A. R. Rahman")],
            durationMs=290000,
            providerId="spotify",
            providerTrackId="trk_101",
            streamType="full",
            isPlayable=True,
        ),
        NormalizedTrack(
            id="youtube:vid_202",
            title="Why This Kolaveri Di",
            artists=[NormalizedArtistSummary(id="youtube:channel:anirudh", name="Sony Music India")],
            durationMs=250000,
            providerId="youtube",
            providerTrackId="vid_202",
            streamType="full",
            isPlayable=True,
        ),
    ]

    with (
        patch.dict(provider_registry._enabled, {"spotify": True, "youtube": True}),
        patch.object(
            provider_registry,
            "search",
            new=AsyncMock(return_value=(sample_tracks, [])),
        ),
    ):
        resp = client.get("/api/v1/discovery/trending", params={"limit": 3, "refresh": True})
        assert resp.status_code == 200
        data = resp.json()
        assert data["available"] is True
        assert data["source"] == "spotify+youtube"
        assert len(data["tracks"]) == 2

        hidden_id = data["tracks"][0]["id"]
        fb = client.post(
            "/api/v1/discovery/feedback",
            json={"trackId": hidden_id, "feedbackType": "hide_track"},
        )
        assert fb.status_code == 200
        assert hidden_id in fb.json()["hiddenTrackIds"]

        reset = client.post("/api/v1/discovery/preferences/reset")
        assert reset.status_code == 200
        assert reset.json()["hiddenTrackIds"] == []


def test_radio_generation_mocked() -> None:
    sample = [
        NormalizedTrack(
            id="youtube:vid_303",
            title="Ambient Piano",
            artists=[NormalizedArtistSummary(id="youtube:channel:c1", name="Official Artist")],
            durationMs=180000,
            providerId="youtube",
            providerTrackId="vid_303",
            streamType="full",
            isPlayable=True,
        )
    ]
    with patch.object(
        provider_registry,
        "search",
        new=AsyncMock(return_value=(sample, [])),
    ):
        resp = client.get(
            "/api/v1/discovery/radio",
            params={"seed_type": "genre", "seed_value": "Ambient", "limit": 3},
        )
        assert resp.status_code == 200
        data = resp.json()
        assert data["seedType"] == "genre"
        assert len(data["tracks"]) == 1
