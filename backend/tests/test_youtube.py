from unittest.mock import AsyncMock, patch

from fastapi.testclient import TestClient

from app.integrations.music_providers.registry import provider_registry
from app.integrations.music_providers.youtube import (
    classify_youtube_version,
    parse_iso8601_duration_ms,
    parse_youtube_url,
)
from app.main import app

client = TestClient(app)


def test_youtube_duration_and_version_helpers() -> None:
    assert parse_iso8601_duration_ms("PT4M12S") == 252000
    assert parse_iso8601_duration_ms("PT1H2M3S") == 3723000
    assert classify_youtube_version("Track (Slowed & Reverb)") == "slowed_reverb"
    assert classify_youtube_version("Song Live Performance") == "live"
    assert classify_youtube_version("Official Video Song") == "original"

    assert parse_youtube_url("https://music.youtube.com/watch?v=dQw4w9WgXcQ")["videoId"] == "dQw4w9WgXcQ"
    assert parse_youtube_url("https://youtu.be/dQw4w9WgXcQ")["videoId"] == "dQw4w9WgXcQ"
    assert parse_youtube_url("https://www.youtube.com/playlist?list=PL1234567890")["kind"] == "playlist"


def test_youtube_zero_credential_import_and_channel_feed() -> None:
    provider_registry.youtube.api_key = ""

    status = client.get("/api/v1/youtube/status")
    assert status.status_code == 200
    assert status.json()["zeroCredentialMode"] is True
    assert status.json()["supportsUrlImport"] is True

    pl_resp = client.post(
        "/api/v1/youtube/import",
        json={"url": "https://www.youtube.com/playlist?list=PL1234567890"},
    )
    assert pl_resp.status_code == 200
    assert pl_resp.json()["kind"] == "playlist"
    assert "videoseries?list=PL1234567890" in pl_resp.json()["track"]["sourceUri"]

    atom_xml = """<?xml version="1.0" encoding="UTF-8"?>
    <feed xmlns:yt="http://www.youtube.com/xml/schemas/2015" xmlns="http://www.w3.org/2005/Atom">
      <title>Sony Music South</title>
      <entry>
        <yt:videoId>abcDEF12345</yt:videoId>
        <title>Latest Tamil Track</title>
        <published>2026-12-25T10:00:00+00:00</published>
      </entry>
    </feed>"""

    with patch("httpx.AsyncClient.get", new=AsyncMock(return_value=type("Resp", (), {"status_code": 200, "text": atom_xml})())):
        feed_resp = client.get("/api/v1/youtube/channel-feed?channel_id=UC_x5XG1OV2P6uZZ5FSM9Ttw")
        assert feed_resp.status_code == 200
        tracks = feed_resp.json()["tracks"]
        assert len(tracks) == 1
        assert tracks[0]["title"] == "Latest Tamil Track"
        assert tracks[0]["providerTrackId"] == "abcDEF12345"


def test_youtube_search_prioritizes_official_channels_and_checks_embeddable() -> None:
    provider_registry.youtube.api_key = "test_yt_key"

    mock_search_resp = {
        "nextPageToken": "NEXT_PAGE_2",
        "items": [
            {
                "id": {"videoId": "fan_cover_1"},
                "snippet": {
                    "title": "Hukum Cover",
                    "channelTitle": "Random Fan Channel",
                    "channelId": "ch_fan",
                    "publishedAt": "2026-12-01T00:00:00Z",
                    "thumbnails": {"high": {"url": "https://i.ytimg.com/vi/fan/hq.jpg"}},
                },
            },
            {
                "id": {"videoId": "official_1"},
                "snippet": {
                    "title": "Hukum - Official Video",
                    "channelTitle": "Sun TV Official",
                    "channelId": "ch_suntv",
                    "publishedAt": "2026-12-10T00:00:00Z",
                    "thumbnails": {"high": {"url": "https://i.ytimg.com/vi/off/hq.jpg"}},
                },
            },
        ],
    }

    mock_videos_resp = {
        "items": [
            {
                "id": "fan_cover_1",
                "contentDetails": {"duration": "PT3M10S"},
                "status": {"embeddable": True},
            },
            {
                "id": "official_1",
                "contentDetails": {"duration": "PT3M45S"},
                "status": {"embeddable": True},
            },
        ]
    }

    with patch.object(
        provider_registry.youtube,
        "_youtube_get",
        new=AsyncMock(side_effect=[mock_search_resp, mock_videos_resp]),
    ):
        resp = client.get("/api/v1/youtube/search?q=Anirudh+Hukum&region_code=IN&limit=10")
        assert resp.status_code == 200
        data = resp.json()
        assert data["nextPageToken"] == "NEXT_PAGE_2"
        # Official channel must be sorted ahead of fan channel
        assert data["tracks"][0]["providerTrackId"] == "official_1"
        assert data["tracks"][0]["sourceUri"] == "https://www.youtube.com/embed/official_1?enablejsapi=1"
        assert data["tracks"][0]["durationMs"] == 225000

    provider_registry.youtube.api_key = ""
