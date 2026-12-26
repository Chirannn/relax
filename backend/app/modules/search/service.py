import re
import time
from dataclasses import dataclass

import httpx
from pydantic import BaseModel

from app.integrations.music_providers.base import NormalizedTrack
from app.integrations.music_providers.registry import provider_registry


class MetadataEnrichmentResult(BaseModel):
    source: str
    title: str
    artist: str | None = None
    releaseDate: str | None = None
    musicbrainzId: str | None = None
    coverArtUrl: str | None = None
    confidence: float


@dataclass
class _SearchCacheItem:
    tracks: list[NormalizedTrack]
    failed: list[str]
    expires_at: float


class GlobalSearchService:
    def __init__(self) -> None:
        self._cache: dict[str, _SearchCacheItem] = {}
        self._ttl = 180.0
        self._total_searches = 0
        self._cache_hits = 0

    def detect_intent(self, query: str) -> str:
        lower = query.lower()
        if "artist:" in lower:
            return "artist_search"
        if "album:" in lower:
            return "album_search"
        if "genre:" in lower:
            return "genre_search"
        if "source:local" in lower or "flac" in lower:
            return "local_search"
        if re.search(r"\b(19|20)\d{2}\b", lower):
            return "year_search"
        return "general"

    def clean_query(self, raw: str) -> str:
        stripped = re.sub(r'\b(artist|album|genre|language|year|source|format):(?:"[^"]+"|\S+)', "", raw, flags=re.IGNORECASE)
        return re.sub(r"\s+", " ", stripped).strip()

    async def search(
        self, query: str, provider_id: str | None = None, limit: int = 15
    ) -> tuple[list[NormalizedTrack], list[str], str, bool]:
        self._total_searches += 1
        intent = self.detect_intent(query)
        cleaned = self.clean_query(query) or query.strip()
        cache_key = f"{provider_id or 'all'}:{cleaned.lower()}:{limit}"
        now = time.time()

        cached = self._cache.get(cache_key)
        if cached and cached.expires_at > now:
            self._cache_hits += 1
            return cached.tracks, cached.failed, intent, True

        tracks, failed = await provider_registry.search(cleaned, provider_id=provider_id, limit=limit)
        if tracks:
            self._cache[cache_key] = _SearchCacheItem(
                tracks=tracks, failed=failed, expires_at=now + self._ttl
            )
        return tracks, failed, intent, False

    async def enrich_recording_musicbrainz(
        self, title: str, artist: str | None = None
    ) -> MetadataEnrichmentResult | None:
        q = f'recording:"{title}"'
        if artist:
            q += f' AND artist:"{artist}"'
        try:
            async with httpx.AsyncClient(
                timeout=6.0,
                headers={"User-Agent": "RELAX/0.1.0 (music-metadata-enrichment)"},
            ) as client:
                resp = await client.get(
                    "https://musicbrainz.org/ws/2/recording/",
                    params={"query": q, "fmt": "json", "limit": 1},
                )
                if resp.status_code != 200:
                    return None
                recordings = resp.json().get("recordings", [])
                if not recordings:
                    return None
                rec = recordings[0]
                mbid = rec.get("id")
                credits = rec.get("artist-credit", [])
                artist_name = credits[0].get("name") if credits else artist
                releases = rec.get("releases", [])
                release_id = releases[0].get("id") if releases else None
                release_date = releases[0].get("date") if releases else None
                cover_url = (
                    f"https://coverartarchive.org/release/{release_id}/front-250"
                    if release_id
                    else None
                )
                score = float(rec.get("score", 0)) / 100.0
                return MetadataEnrichmentResult(
                    source="musicbrainz+coverartarchive",
                    title=str(rec.get("title") or title),
                    artist=artist_name,
                    releaseDate=release_date,
                    musicbrainzId=mbid,
                    coverArtUrl=cover_url,
                    confidence=min(max(score, 0.0), 1.0),
                )
        except httpx.HTTPError:
            return None

    def get_status(self) -> dict[str, int]:
        return {
            "totalSearches": self._total_searches,
            "cacheHits": self._cache_hits,
            "cachedEntries": len(self._cache),
        }


global_search_service = GlobalSearchService()
