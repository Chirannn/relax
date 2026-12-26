import httpx

from app.integrations.music_providers.base import (
    BaseMusicProvider,
    NormalizedArtistSummary,
    NormalizedTrack,
    ProviderCapabilitiesSchema,
    ProviderHealthResult,
    StreamResolutionSchema,
)


class JamendoProvider(BaseMusicProvider):
    id = "jamendo"
    name = "Jamendo"
    provider_type = "open_catalog"
    limitations = "Requires JAMENDO_CLIENT_ID in backend configuration."
    capabilities = ProviderCapabilitiesSchema(
        supportsStreaming=True,
        supportsSearch=True,
        supportsArtistDetails=True,
        supportsAlbumDetails=True,
        supportsPlaylistDetails=True,
        supportsOfflineDownload=False,
        requiresAuth=True,
        supportedQualities=["auto", "normal", "high"],
    )

    def __init__(self, client_id: str = "") -> None:
        self.client_id = client_id.strip()

    async def search_tracks(self, query: str, limit: int = 15) -> list[NormalizedTrack]:
        if not self.client_id or not query.strip():
            return []
        async with httpx.AsyncClient(timeout=8.0) as client:
            resp = await client.get(
                "https://api.jamendo.com/v3.0/tracks/",
                params={
                    "client_id": self.client_id,
                    "format": "json",
                    "limit": limit,
                    "search": query,
                },
            )
            resp.raise_for_status()
            results = resp.json().get("results", [])
            return [
                NormalizedTrack(
                    id=f"jamendo:{item['id']}",
                    title=str(item.get("name") or "Untitled"),
                    artists=[
                        NormalizedArtistSummary(
                            id=f"jamendo:artist:{item.get('artist_id', 'unknown')}",
                            name=str(item.get("artist_name") or "Unknown Artist"),
                        )
                    ],
                    durationMs=int(item.get("duration") or 0) * 1000,
                    releaseDate=item.get("releasedate"),
                    providerId=self.id,
                    providerTrackId=str(item["id"]),
                    audioFormat="mp3",
                    streamType="full",
                    supportedQualities=["auto", "normal", "high"],
                    artworkUrl=item.get("album_image") or item.get("image"),
                    isPlayable=bool(item.get("audio")),
                )
                for item in results
                if item.get("id")
            ]

    async def resolve_stream(self, track_id: str, quality: str = "auto") -> StreamResolutionSchema:
        if not self.client_id:
            raise ValueError("JAMENDO_CLIENT_ID is not configured.")
        clean_id = track_id.replace("jamendo:", "", 1)
        async with httpx.AsyncClient(timeout=8.0) as client:
            resp = await client.get(
                "https://api.jamendo.com/v3.0/tracks/",
                params={"client_id": self.client_id, "format": "json", "id": clean_id},
            )
            resp.raise_for_status()
            results = resp.json().get("results", [])
            if not results or not results[0].get("audio"):
                raise ValueError(f"Jamendo track '{clean_id}' is unavailable.")
            return StreamResolutionSchema(
                url=str(results[0]["audio"]),
                quality=quality,
                streamType="full",
                providerId=self.id,
                providerTrackId=clean_id,
            )

    async def check_health(self) -> ProviderHealthResult:
        if not self.client_id:
            return ProviderHealthResult(
                providerId=self.id,
                status="configuration_required",
                message="JAMENDO_CLIENT_ID is not set.",
            )
        return ProviderHealthResult(providerId=self.id, status="connected")
