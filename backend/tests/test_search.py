from unittest.mock import AsyncMock, patch

from fastapi.testclient import TestClient

from app.integrations.music_providers.base import NormalizedArtistSummary, NormalizedTrack
from app.integrations.music_providers.registry import provider_registry
from app.main import app

client = TestClient(app)


def test_global_search_cache_and_intent() -> None:
    sample = [
        NormalizedTrack(
            id="spotify:trk_ambient_1",
            title="Ambient Horizon",
            artists=[NormalizedArtistSummary(id="spotify:artist:amb", name="Ambient Artist")],
            durationMs=210000,
            providerId="spotify",
            providerTrackId="trk_ambient_1",
            streamType="full",
            isPlayable=True,
        )
    ]
    with patch.object(
        provider_registry,
        "search",
        new=AsyncMock(return_value=(sample, [])),
    ):
        first = client.get("/api/v1/search", params={"q": "artist:ambient ambient", "limit": 3})
        assert first.status_code == 200
        data1 = first.json()
        assert data1["intent"] == "artist_search"
        assert len(data1["tracks"]) > 0

        second = client.get("/api/v1/search", params={"q": "artist:ambient ambient", "limit": 3})
        assert second.status_code == 200
        assert second.json()["cached"] is True

        status_resp = client.get("/api/v1/search/status")
        assert status_resp.status_code == 200
        assert status_resp.json()["cacheHits"] >= 1


def test_search_history_crud() -> None:
    client.delete("/api/v1/search/history")
    post_resp = client.post("/api/v1/search/history", json={"query": "தமிழ்", "scope": "global"})
    assert post_resp.status_code == 200
    assert post_resp.json()["query"] == "தமிழ்"

    list_resp = client.get("/api/v1/search/history")
    assert list_resp.status_code == 200
    assert any(item["query"] == "தமிழ்" for item in list_resp.json())

    del_resp = client.delete("/api/v1/search/history")
    assert del_resp.status_code == 200
