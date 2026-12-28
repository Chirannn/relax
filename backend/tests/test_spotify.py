from types import SimpleNamespace
from unittest.mock import AsyncMock, patch

from fastapi import FastAPI
from fastapi.testclient import TestClient

from app.api.v1 import spotify as legacy
from app.integrations.music_providers.spotify import (
    SpotifyOAuthSession,
    SpotifyProvider,
    classify_release_edition,
)

provider_registry = SimpleNamespace(
    spotify=SpotifyProvider(client_id="", client_secret=""),
    refresh_spotify_registration=lambda: None,
)
app = FastAPI()
app.include_router(legacy.spotify_router, prefix="/api/v1")
legacy.provider_registry = provider_registry

client = TestClient(app)


def test_spotify_status_and_pkce_flow() -> None:
    provider_registry.spotify.client_id = "test_spotify_client_id"
    provider_registry.spotify.disconnect_user()

    status = client.get("/api/v1/spotify/status")
    assert status.status_code == 200
    assert status.json()["clientIdConfigured"] is True
    assert status.json()["oauthConnected"] is False

    start = client.post(
        "/api/v1/spotify/oauth/start",
        json={"redirectUri": "http://127.0.0.1:8000/settings"},
    )
    assert start.status_code == 200
    assert "accounts.spotify.com/authorize" in start.json()["authorizeUrl"]
    assert "code_challenge_method=S256" in start.json()["authorizeUrl"]


def test_spotify_paginated_search_and_new_releases_mocked() -> None:
    provider_registry.spotify.client_id = "test_client"
    provider_registry.spotify._user_session = SpotifyOAuthSession(
        access_token="mock_access_token",
        expires_at=9999999999.0,
        subscription_tier="premium",
        market="IN",
    )

    mock_search_payload = {
        "tracks": {
            "total": 40,
            "items": [
                {
                    "id": "sp_trk_1",
                    "name": "Uyire (Tamil)",
                    "duration_ms": 240000,
                    "explicit": False,
                    "is_playable": True,
                    "external_ids": {"isrc": "INT100000001"},
                    "artists": [{"id": "sp_art_1", "name": "A. R. Rahman"}],
                    "album": {
                        "id": "sp_alb_1",
                        "name": "Bombay",
                        "release_date": "1995-03-10",
                        "images": [{"url": "https://i.scdn.co/image/mock"}],
                    },
                }
            ],
        },
        "albums": {"items": []},
        "artists": {"items": []},
        "playlists": {"items": []},
    }

    mock_releases_payload = {
        "albums": {
            "total": 2,
            "items": [
                {
                    "id": "rel_1",
                    "name": "New Tamil Single",
                    "album_type": "single",
                    "release_date": "2026-12-20",
                    "total_tracks": 1,
                    "artists": [{"id": "a1", "name": "Anirudh"}],
                    "images": [],
                },
                {
                    "id": "rel_2",
                    "name": "Classic (2026 Remastered)",
                    "album_type": "album",
                    "release_date": "2026-12-18",
                    "total_tracks": 10,
                    "artists": [{"id": "a2", "name": "Artist"}],
                    "images": [],
                },
            ],
        }
    }

    with patch.object(
        provider_registry.spotify,
        "_spotify_get",
        new=AsyncMock(side_effect=[mock_search_payload, mock_releases_payload]),
    ):
        search_resp = client.get(
            "/api/v1/spotify/search?q=Rahman&market=IN&limit=20&offset=0"
        )
        assert search_resp.status_code == 200
        sdata = search_resp.json()
        assert sdata["total"] == 40
        assert sdata["hasMore"] is True
        assert sdata["tracks"][0]["title"] == "Uyire (Tamil)"
        assert sdata["tracks"][0]["streamType"] == "full"

        rel_resp = client.get("/api/v1/spotify/new-releases?market=IN&refresh=true")
        assert rel_resp.status_code == 200
        rdata = rel_resp.json()
        assert rdata["items"][0]["editionType"] == "original"
        assert rdata["items"][1]["editionType"] == "remaster"

    assert classify_release_edition("Album (Deluxe Edition)", "album") == "deluxe"
    provider_registry.spotify.disconnect_user()
