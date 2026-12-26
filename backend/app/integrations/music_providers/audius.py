import time

import httpx

from app.integrations.music_providers.base import (
    BaseMusicProvider,
    NormalizedArtistSummary,
    NormalizedTrack,
    ProviderCapabilitiesSchema,
    ProviderHealthResult,
    StreamResolutionSchema,
)


class AudiusProvider(BaseMusicProvider):
    id = "audius"
    name = "Audius"
    provider_type = "open_catalog"
    limitations = "Open independent music catalog. Stream availability depends on Audius discovery nodes."
    capabilities = ProviderCapabilitiesSchema(
        supportsStreaming=True,
        supportsSearch=True,
        supportsArtistDetails=True,
        supportsAlbumDetails=False,
        supportsPlaylistDetails=True,
        supportsOfflineDownload=False,
        requiresAuth=False,
        supportedQualities=["auto", "high"],
    )

    def __init__(self, discovery_url: str = "https://api.audius.co") -> None:
        self.discovery_url = discovery_url.rstrip("/")
        self._cached_host: str | None = None

    async def _get_host(self, client: httpx.AsyncClient) -> str:
        if self._cached_host:
            return self._cached_host
        try:
            resp = await client.get(self.discovery_url, timeout=6.0)
            if resp.status_code == 200:
                hosts = resp.json().get("data", [])
                if hosts:
                    self._cached_host = str(hosts[0]).rstrip("/")
                    return self._cached_host
        except httpx.HTTPError:
            pass
        return self.discovery_url

    def _normalize_track(self, item: dict) -> NormalizedTrack:
        track_id = str(item.get("id", ""))
        user = item.get("user") or {}
        artwork = item.get("artwork") or {}
        artwork_url = artwork.get("480x480") or artwork.get("150x150")
        duration_sec = item.get("duration") or 0
        is_streamable = item.get("is_streamable", True)

        return NormalizedTrack(
            id=f"audius:{track_id}",
            title=str(item.get("title") or "Untitled"),
            artists=[
                NormalizedArtistSummary(
                    id=f"audius:artist:{user.get('id', 'unknown')}",
                    name=str(user.get("name") or "Unknown Artist"),
                )
            ],
            durationMs=int(duration_sec) * 1000,
            genre=item.get("genre"),
            releaseDate=item.get("release_date"),
            providerId=self.id,
            providerTrackId=track_id,
            audioFormat="mp3",
            streamType="full" if is_streamable else "unavailable",
            supportedQualities=["auto", "high"],
            artworkUrl=artwork_url,
            isPlayable=bool(is_streamable and track_id),
            availabilityReason=None if is_streamable else "Track is not streamable on Audius.",
        )

    async def search_tracks(self, query: str, limit: int = 15) -> list[NormalizedTrack]:
        if not query.strip():
            return []
        async with httpx.AsyncClient(timeout=8.0) as client:
            host = await self._get_host(client)
            resp = await client.get(
                f"{host}/v1/tracks/search",
                params={"query": query, "app_name": "RELAX", "limit": limit},
            )
            resp.raise_for_status()
            items = resp.json().get("data", [])
            return [self._normalize_track(item) for item in items if item.get("id")]

    async def get_trending(
        self, genre: str | None = None, time_range: str = "week", limit: int = 15
    ) -> list[NormalizedTrack]:
        params: dict[str, str | int] = {
            "app_name": "RELAX",
            "limit": limit,
            "time": time_range,
        }
        if genre:
            params["genre"] = genre
        async with httpx.AsyncClient(timeout=8.0) as client:
            host = await self._get_host(client)
            resp = await client.get(f"{host}/v1/tracks/trending", params=params)
            resp.raise_for_status()
            items = resp.json().get("data", [])
            return [self._normalize_track(item) for item in items if item.get("id")]

    async def resolve_stream(self, track_id: str, quality: str = "auto") -> StreamResolutionSchema:
        clean_id = track_id.replace("audius:", "", 1)
        async with httpx.AsyncClient(timeout=8.0) as client:
            host = await self._get_host(client)
            stream_url = f"{host}/v1/tracks/{clean_id}/stream?app_name=RELAX"
            return StreamResolutionSchema(
                url=stream_url,
                quality=quality if quality in ("auto", "high") else "auto",
                streamType="full",
                providerId=self.id,
                providerTrackId=clean_id,
            )

    async def check_health(self) -> ProviderHealthResult:
        start = time.perf_counter()
        try:
            async with httpx.AsyncClient(timeout=5.0) as client:
                resp = await client.get(self.discovery_url)
                latency_ms = int((time.perf_counter() - start) * 1000)
                if resp.status_code == 200:
                    return ProviderHealthResult(
                        providerId=self.id,
                        status="connected",
                        latencyMs=latency_ms,
                    )
                return ProviderHealthResult(
                    providerId=self.id,
                    status="temporarily_unavailable",
                    latencyMs=latency_ms,
                    message=f"HTTP {resp.status_code}",
                )
        except httpx.HTTPError as exc:
            return ProviderHealthResult(
                providerId=self.id,
                status="temporarily_unavailable",
                message=str(exc),
            )
