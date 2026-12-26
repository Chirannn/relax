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


class InternetArchiveProvider(BaseMusicProvider):
    id = "internet_archive"
    name = "Internet Archive"
    provider_type = "open_catalog"
    limitations = "Public domain & Creative Commons audio collections. Metadata completeness varies by upload."
    capabilities = ProviderCapabilitiesSchema(
        supportsStreaming=True,
        supportsSearch=True,
        supportsArtistDetails=False,
        supportsAlbumDetails=False,
        supportsPlaylistDetails=False,
        supportsOfflineDownload=False,
        requiresAuth=False,
        supportedQualities=["auto", "normal"],
    )

    SEARCH_URL = "https://archive.org/advancedsearch.php"

    async def search_tracks(self, query: str, limit: int = 15) -> list[NormalizedTrack]:
        if not query.strip():
            return []
        async with httpx.AsyncClient(timeout=10.0) as client:
            resp = await client.get(
                self.SEARCH_URL,
                params={
                    "q": f"mediatype:audio AND ({query})",
                    "fl[]": ["identifier", "title", "creator", "year", "format"],
                    "rows": limit,
                    "output": "json",
                },
            )
            resp.raise_for_status()
            docs = resp.json().get("response", {}).get("docs", [])
            tracks: list[NormalizedTrack] = []
            for doc in docs:
                identifier = str(doc.get("identifier", ""))
                if not identifier:
                    continue
                creator = doc.get("creator")
                if isinstance(creator, list):
                    creator = creator[0] if creator else None
                tracks.append(
                    NormalizedTrack(
                        id=f"internet_archive:{identifier}",
                        title=str(doc.get("title") or identifier),
                        artists=[
                            NormalizedArtistSummary(
                                id=f"internet_archive:artist:{creator or 'unknown'}",
                                name=str(creator or "Internet Archive Contributor"),
                            )
                        ],
                        durationMs=0,
                        releaseDate=str(doc.get("year")) if doc.get("year") else None,
                        providerId=self.id,
                        providerTrackId=identifier,
                        streamType="full",
                        supportedQualities=["auto", "normal"],
                        artworkUrl=f"https://archive.org/services/img/{identifier}",
                        isPlayable=True,
                    )
                )
            return tracks

    async def resolve_stream(self, track_id: str, quality: str = "auto") -> StreamResolutionSchema:
        identifier = track_id.replace("internet_archive:", "", 1)
        async with httpx.AsyncClient(timeout=10.0) as client:
            resp = await client.get(f"https://archive.org/metadata/{identifier}")
            resp.raise_for_status()
            files = resp.json().get("files", [])
            audio_exts = (".mp3", ".m4a", ".ogg", ".opus", ".aac", ".flac", ".wav")
            audio_files = [
                f for f in files if str(f.get("name", "")).lower().endswith(audio_exts)
            ]
            audio_files.sort(
                key=lambda f: next(
                    (
                        i
                        for i, ext in enumerate(audio_exts)
                        if str(f.get("name", "")).lower().endswith(ext)
                    ),
                    len(audio_exts),
                )
            )
            playable = audio_files[0] if audio_files else None
            if not playable:
                raise ValueError(f"No browser-playable audio file found for Archive item '{identifier}'.")
            file_name = str(playable["name"])
            return StreamResolutionSchema(
                url=f"https://archive.org/download/{identifier}/{file_name}",
                quality="normal",
                streamType="full",
                providerId=self.id,
                providerTrackId=identifier,
            )

    async def check_health(self) -> ProviderHealthResult:
        start = time.perf_counter()
        try:
            async with httpx.AsyncClient(timeout=5.0) as client:
                resp = await client.get(
                    self.SEARCH_URL,
                    params={"q": "mediatype:audio", "rows": 1, "output": "json"},
                )
                latency_ms = int((time.perf_counter() - start) * 1000)
                return ProviderHealthResult(
                    providerId=self.id,
                    status="connected" if resp.status_code == 200 else "temporarily_unavailable",
                    latencyMs=latency_ms,
                )
        except httpx.HTTPError as exc:
            return ProviderHealthResult(
                providerId=self.id,
                status="temporarily_unavailable",
                message=str(exc),
            )
