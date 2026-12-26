import asyncio
import time
from dataclasses import dataclass

from app.core.config import get_settings
from app.integrations.music_providers.audius import AudiusProvider
from app.integrations.music_providers.base import (
    BaseMusicProvider,
    NormalizedTrack,
    ProviderHealthResult,
    ProviderSummarySchema,
    StreamResolutionSchema,
)
from app.integrations.music_providers.internet_archive import InternetArchiveProvider
from app.integrations.music_providers.jamendo import JamendoProvider
from app.integrations.music_providers.spotify import SpotifyProvider


@dataclass
class _CacheEntry:
    tracks: list[NormalizedTrack]
    expires_at: float


class ProviderRegistryService:
    """Authoritative audio-only music provider registry (no video providers)."""

    def __init__(self) -> None:
        settings = get_settings()
        self.audius = AudiusProvider()
        self.internet_archive = InternetArchiveProvider()
        self.jamendo = JamendoProvider()
        self.spotify = SpotifyProvider(
            client_id=settings.spotify_client_id,
            client_secret=settings.spotify_client_secret,
        )
        # Kept only for legacy /youtube endpoint compatibility; never registered in audio streaming.
        from app.integrations.music_providers.youtube import YouTubeProvider

        self.youtube = YouTubeProvider(api_key=settings.youtube_api_key)
        self._providers: dict[str, BaseMusicProvider] = {
            "audius": self.audius,
            "internet_archive": self.internet_archive,
            "jamendo": self.jamendo,
            "spotify": self.spotify,
        }
        self._enabled: dict[str, bool] = {
            "audius": True,
            "internet_archive": True,
            "jamendo": bool(self.jamendo.client_id),
            "spotify": self.spotify.is_configured or self.spotify.is_user_connected,
        }
        self._status: dict[str, str] = {
            "audius": "connected",
            "internet_archive": "connected",
            "jamendo": "connected" if self.jamendo.client_id else "configuration_required",
            "spotify": (
                "connected"
                if (self.spotify.is_configured or self.spotify.is_user_connected)
                else "configuration_required"
            ),
        }
        self._latencies: dict[str, int | None] = {}
        self._cache: dict[str, _CacheEntry] = {}
        self._cache_ttl_sec = 300.0

    def list_providers(self) -> list[ProviderSummarySchema]:
        items: list[ProviderSummarySchema] = []
        for pid, provider in self._providers.items():
            items.append(
                ProviderSummarySchema(
                    id=pid,
                    name=provider.name,
                    providerType=provider.provider_type,
                    enabled=self._enabled.get(pid, False),
                    status=self._status.get(pid, "configuration_required"),
                    capabilities=provider.capabilities,
                    latencyMs=self._latencies.get(pid),
                    limitations=provider.limitations,
                )
            )
        return items

    def refresh_spotify_registration(self) -> None:
        active = self.spotify.is_configured or self.spotify.is_user_connected
        self._enabled["spotify"] = active
        self._status["spotify"] = "connected" if active else "configuration_required"

    def refresh_youtube_registration(self) -> None:
        # YouTube video embeds are intentionally excluded from the audio-only streaming registry.
        return None

    def set_enabled(self, provider_id: str, enabled: bool) -> ProviderSummarySchema | None:
        if provider_id not in self._providers:
            return None
        self._enabled[provider_id] = enabled
        return next((p for p in self.list_providers() if p.id == provider_id), None)

    async def check_health(self, provider_id: str) -> ProviderHealthResult:
        provider = self._providers.get(provider_id)
        if not provider:
            return ProviderHealthResult(
                providerId=provider_id,
                status="unsupported",
                message=f"Provider '{provider_id}' is not supported.",
            )
        res = await provider.check_health()
        self._status[provider_id] = res.status
        self._latencies[provider_id] = res.latencyMs
        return res

    async def search(
        self,
        query: str,
        provider_id: str | None = None,
        limit: int = 20,
        offset: int = 0,
    ) -> tuple[list[NormalizedTrack], list[str]]:
        clean_q = query.strip()
        if not clean_q:
            return [], []

        cache_key = f"{provider_id or 'all'}:{clean_q.lower()}:{limit}:{offset}"
        cached = self._cache.get(cache_key)
        now = time.time()
        if cached and cached.expires_at > now:
            return cached.tracks, []

        if provider_id:
            targets = (
                [self._providers[provider_id]]
                if provider_id in self._providers and self._enabled.get(provider_id)
                else []
            )
        else:
            targets = [p for pid, p in self._providers.items() if self._enabled.get(pid, False)]

        if not targets:
            return [], []

        async def _run_provider_search(provider: BaseMusicProvider) -> list[NormalizedTrack]:
            if isinstance(provider, SpotifyProvider):
                return await provider.search_tracks(clean_q, limit=limit, offset=offset)
            if offset > 0:
                return []
            return await provider.search_tracks(clean_q, limit=limit)

        results = await asyncio.gather(
            *(_run_provider_search(p) for p in targets),
            return_exceptions=True,
        )

        tracks: list[NormalizedTrack] = []
        failed: list[str] = []
        for idx, res in enumerate(results):
            pid = targets[idx].id
            if isinstance(res, BaseException):
                failed.append(pid)
                self._status[pid] = "temporarily_unavailable"
            else:
                self._status[pid] = "connected"
                tracks.extend(res)

        if tracks:
            self._cache[cache_key] = _CacheEntry(tracks=tracks, expires_at=now + self._cache_ttl_sec)
        return tracks, failed

    async def resolve_stream(
        self, provider_id: str, track_id: str, quality: str = "auto"
    ) -> StreamResolutionSchema:
        provider = self._providers.get(provider_id)
        if not provider:
            raise ValueError(f"Provider '{provider_id}' is not supported.")
        if not self._enabled.get(provider_id, False):
            raise ValueError(f"Provider '{provider_id}' is disabled or unconfigured.")
        return await provider.resolve_stream(track_id, quality=quality)

    def clear_cache(self) -> int:
        count = len(self._cache)
        self._cache.clear()
        return count


provider_registry = ProviderRegistryService()
