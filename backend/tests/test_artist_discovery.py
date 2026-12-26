from fastapi.testclient import TestClient

from app.main import app
from app.modules.music_metadata.artist_classifier import (
    classify_entity_name,
    extract_youtube_artists,
    is_compilation_or_non_song,
    is_eligible_music_artist,
    normalize_song_display_title,
)

client = TestClient(app)


def test_entity_classifier_excludes_record_labels_and_publishers() -> None:
    excluded = [
        "Sony Music South",
        "Divo Music",
        "Lahari Music",
        "T-Series Tamil",
        "KBSMusicLabel",
        "Think Music India",
        "Saregama",
        "Sun Pictures",
        "Various Artists",
    ]
    for name in excluded:
        cls = classify_entity_name(name)
        assert not is_eligible_music_artist(cls), f"{name} was misclassified as {cls}"

    for artist in ("Anirudh Ravichander", "A. R. Rahman", "The Weeknd", "Sid Sriram"):
        cls = classify_entity_name(artist)
        assert is_eligible_music_artist(cls), f"{artist} was rejected as {cls}"


def test_youtube_artist_extraction_separates_credits_from_label_uploaders() -> None:
    artists = extract_youtube_artists(
        title="Leo - Naa Ready Lyric Video | Thalapathy Vijay | Anirudh Ravichander",
        channel_title="Sony Music South",
    )
    names = [name for name, _ in artists]
    assert "Anirudh Ravichander" in names
    assert "Sony Music South" not in names

    # Generic label jukebox without artist credits should not return label as artist
    jukebox_artists = extract_youtube_artists(
        title="Latest Tamil Hits Jukebox 2026",
        channel_title="Think Music India",
    )
    assert jukebox_artists == []


def test_discover_artists_endpoint_returns_language_artists_without_labels(monkeypatch) -> None:
    async def _fake_mb(*_args, **_kwargs):
        return []

    async def _fake_search(*_args, **_kwargs):
        return [], []

    monkeypatch.setattr("app.modules.music_metadata.musicbrainz._query_musicbrainz", _fake_mb)
    monkeypatch.setattr("app.integrations.music_providers.registry.provider_registry.search", _fake_search)

    tamil_resp = client.get("/api/v1/streaming/artists/discover?languages=Tamil&limit=10")
    assert tamil_resp.status_code == 200
    tamil_names = [a["name"] for a in tamil_resp.json()["artists"]]
    assert "Anirudh Ravichander" in tamil_names
    assert "A. R. Rahman" in tamil_names
    assert "Sony Music South" not in tamil_names
    assert "T-Series Tamil" not in tamil_names

    english_resp = client.get("/api/v1/streaming/artists/discover?languages=English&limit=10")
    assert english_resp.status_code == 200
    english_names = [a["name"] for a in english_resp.json()["artists"]]
    assert "The Weeknd" in english_names
    assert "Taylor Swift" in english_names


def test_song_title_normalization_and_compilation_filtering() -> None:
    assert (
        normalize_song_display_title("Naa Ready (Official Video) | Leo | Thalapathy Vijay | Anirudh")
        == "Naa Ready"
    )
    assert normalize_song_display_title("Blinding Lights (Official Music Video) [4K]") == "Blinding Lights"
    assert is_compilation_or_non_song("Best Tamil Jukebox 2026", 180_000) is True
    assert is_compilation_or_non_song("Hukum", 20 * 60 * 1000) is True
    assert is_compilation_or_non_song("Hukum - Anirudh Ravichander", 210_000) is False
