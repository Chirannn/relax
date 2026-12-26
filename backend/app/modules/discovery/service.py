import time
from dataclasses import dataclass
from datetime import UTC, datetime
from typing import Literal

import httpx
from pydantic import BaseModel

from app.integrations.music_providers.base import NormalizedTrack
from app.integrations.music_providers.registry import provider_registry

GENRES = [
    "Electronic",
    "Ambient",
    "Lo-fi",
    "Pop",
    "Rock",
    "Hip-Hop",
    "Rap",
    "Classical",
    "Jazz",
    "Indie",
    "Folk",
    "R&B",
    "Soul",
    "Instrumental",
    "Soundtracks",
    "Dance",
]

MOODS = [
    "Relax",
    "Chill",
    "Focus",
    "Study",
    "Sleep",
    "Workout",
    "Night",
    "Meditation",
    "Peaceful",
    "Energetic",
]

INDIAN_LANGUAGES = [
    "Tamil",
    "Hindi",
    "Telugu",
    "Kannada",
    "Malayalam",
    "Bengali",
    "Punjabi",
    "Marathi",
    "Gujarati",
]

INTERNATIONAL_LANGUAGES = [
    "English",
    "Korean",
    "Japanese",
    "Spanish",
    "French",
    "Arabic",
]

REGIONS = ["Global", "India", "North America", "Europe", "East Asia"]


class DiscoveryFeedSection(BaseModel):
    id: str
    title: str
    description: str
    contentType: Literal["tracks", "charts", "collections"] = "tracks"
    tracks: list[NormalizedTrack]
    source: str
    updatedAt: str
    available: bool = True
    error: str | None = None


class DiscoveryPreferencesSchema(BaseModel):
    preferredLanguages: list[str] = []
    preferredRegions: list[str] = []
    preferredGenres: list[str] = []
    allowExplicit: bool = True
    indieDiscovery: bool = True
    localDiscovery: bool = True
    hiddenTrackIds: list[str] = []
    hiddenArtistIds: list[str] = []


class DiscoveryFeedbackRequest(BaseModel):
    trackId: str | None = None
    artistId: str | None = None
    feedbackType: Literal["interested", "not_interested", "hide_track", "hide_artist"]


@dataclass
class _FeedCacheEntry:
    section: DiscoveryFeedSection
    expires_at: float


class DiscoveryService:
    def __init__(self) -> None:
        self._preferences = DiscoveryPreferencesSchema()
        self._feedback_log: list[DiscoveryFeedbackRequest] = []
        self._cache: dict[str, _FeedCacheEntry] = {}
        self._cache_ttl_sec = 300.0

    def get_preferences(self) -> DiscoveryPreferencesSchema:
        return self._preferences

    def update_preferences(self, prefs: DiscoveryPreferencesSchema) -> DiscoveryPreferencesSchema:
        self._preferences = prefs
        self._cache.clear()
        return self._preferences

    def reset_preferences(self) -> DiscoveryPreferencesSchema:
        self._preferences = DiscoveryPreferencesSchema()
        self._feedback_log.clear()
        self._cache.clear()
        return self._preferences

    def submit_feedback(self, feedback: DiscoveryFeedbackRequest) -> DiscoveryPreferencesSchema:
        self._feedback_log.append(feedback)
        if (
            feedback.feedbackType == "hide_track"
            and feedback.trackId
            and feedback.trackId not in self._preferences.hiddenTrackIds
        ):
            self._preferences.hiddenTrackIds.append(feedback.trackId)
        elif (
            feedback.feedbackType == "hide_artist"
            and feedback.artistId
            and feedback.artistId not in self._preferences.hiddenArtistIds
        ):
            self._preferences.hiddenArtistIds.append(feedback.artistId)
        self._cache.clear()
        return self._preferences

    def rank_and_filter(self, tracks: list[NormalizedTrack]) -> list[NormalizedTrack]:
        hidden_tracks = set(self._preferences.hiddenTrackIds)
        hidden_artists = set(self._preferences.hiddenArtistIds)
        artist_counts: dict[str, int] = {}
        ranked: list[NormalizedTrack] = []

        # Deterministic ranking: playable first, then metadata completeness, with artist diversity cap (max 3 per artist)
        sorted_tracks = sorted(
            tracks,
            key=lambda t: (
                0 if t.isPlayable else 1,
                0 if t.artworkUrl else 1,
                0 if t.genre else 1,
                t.id,
            ),
        )

        for track in sorted_tracks:
            if track.id in hidden_tracks:
                continue
            if any(a.id in hidden_artists for a in track.artists):
                continue
            if not self._preferences.allowExplicit and track.explicit:
                continue
            primary_artist = track.artists[0].id if track.artists else "unknown"
            count = artist_counts.get(primary_artist, 0)
            if count >= 3:
                continue
            artist_counts[primary_artist] = count + 1
            ranked.append(track)

        return ranked

    async def get_trending_section(
        self, time_range: str = "week", genre: str | None = None, limit: int = 15, refresh: bool = False
    ) -> DiscoveryFeedSection:
        cache_key = f"trending:{time_range}:{genre or 'all'}:{limit}"
        now = time.time()
        if not refresh and cache_key in self._cache and self._cache[cache_key].expires_at > now:
            return self._cache[cache_key].section

        now_iso = datetime.now(UTC).isoformat()
        query = f"{genre} trending music" if genre else "top trending music"
        spotify_enabled = provider_registry._enabled.get("spotify", False)
        youtube_enabled = provider_registry._enabled.get("youtube", False)

        if not spotify_enabled and not youtube_enabled:
            return DiscoveryFeedSection(
                id="trending-now",
                title="Trending Now",
                description="Live trending music from Spotify and YouTube.",
                contentType="charts",
                tracks=[],
                source="spotify+youtube",
                updatedAt=now_iso,
                available=False,
                error="Configure Spotify or YouTube API credentials to load live trending music.",
            )

        try:
            raw, failed = await provider_registry.search(query, limit=limit)
            filtered = self.rank_and_filter(raw)
            section = DiscoveryFeedSection(
                id="trending-now",
                title="Trending Now" if not genre else f"Trending in {genre}",
                description=f"Live {time_range}ly trending music via Spotify & YouTube.",
                contentType="charts",
                tracks=filtered,
                source="spotify+youtube",
                updatedAt=now_iso,
                available=len(filtered) > 0,
                error=f"Partial failure: {', '.join(failed)}" if failed else None,
            )
            if filtered:
                self._cache[cache_key] = _FeedCacheEntry(
                    section=section, expires_at=now + self._cache_ttl_sec
                )
            return section
        except (httpx.HTTPError, ValueError) as exc:
            return DiscoveryFeedSection(
                id="trending-now",
                title="Trending Now",
                description="Live trending music from Spotify and YouTube.",
                contentType="charts",
                tracks=[],
                source="spotify+youtube",
                updatedAt=now_iso,
                available=False,
                error=str(exc),
            )

    async def get_category_section(
        self,
        category_type: str,
        value: str,
        limit: int = 12,
        refresh: bool = False,
    ) -> DiscoveryFeedSection:
        cache_key = f"cat:{category_type}:{value.lower()}:{limit}"
        now = time.time()
        if not refresh and cache_key in self._cache and self._cache[cache_key].expires_at > now:
            return self._cache[cache_key].section

        now_iso = datetime.now(UTC).isoformat()
        tracks, failed = await provider_registry.search(value, limit=limit)
        filtered = self.rank_and_filter(tracks)
        section = DiscoveryFeedSection(
            id=f"{category_type}-{value.lower()}",
            title=value,
            description=f"Discovered {category_type} music for {value} from enabled providers.",
            contentType="tracks",
            tracks=filtered,
            source="multi-provider",
            updatedAt=now_iso,
            available=len(filtered) > 0 or len(failed) == 0,
            error=f"Partial provider failure: {', '.join(failed)}" if failed else None,
        )
        if filtered:
            self._cache[cache_key] = _FeedCacheEntry(section=section, expires_at=now + self._cache_ttl_sec)
        return section

    async def get_home_feed(self, refresh: bool = False) -> list[DiscoveryFeedSection]:
        trending = await self.get_trending_section(time_range="week", limit=8, refresh=refresh)
        relax_mix = await self.get_category_section("mood", "Relax", limit=8, refresh=refresh)
        ambient = await self.get_category_section("genre", "Ambient", limit=8, refresh=refresh)
        return [trending, relax_mix, ambient]

    async def get_radio_tracks(
        self, seed_type: str, seed_value: str, limit: int = 15
    ) -> list[NormalizedTrack]:
        if seed_type == "trending":
            sec = await self.get_trending_section(limit=limit)
            return sec.tracks
        tracks, _ = await provider_registry.search(seed_value, limit=limit)
        return self.rank_and_filter(tracks)


discovery_service = DiscoveryService()
