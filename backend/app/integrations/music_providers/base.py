from abc import ABC, abstractmethod
from typing import Literal

from pydantic import BaseModel


class NormalizedArtistSummary(BaseModel):
    id: str
    name: str
    imageUrl: str | None = None


class NormalizedAlbumSummary(BaseModel):
    id: str
    title: str
    artworkUrl: str | None = None
    releaseDate: str | None = None


class NormalizedTrack(BaseModel):
    id: str
    title: str
    artists: list[NormalizedArtistSummary]
    album: NormalizedAlbumSummary | None = None
    durationMs: int
    genre: str | None = None
    releaseDate: str | None = None
    isrc: str | None = None
    explicit: bool | None = None
    sourceType: Literal["stream"] = "stream"
    providerId: str
    providerTrackId: str
    audioFormat: str | None = None
    streamType: Literal["full", "preview", "unavailable"] = "full"
    supportedQualities: list[str] = ["auto"]
    sourceUri: str = ""
    artworkUrl: str | None = None
    isPlayable: bool = True
    availabilityReason: str | None = None


class ProviderCapabilitiesSchema(BaseModel):
    supportsStreaming: bool
    supportsSearch: bool
    supportsArtistDetails: bool
    supportsAlbumDetails: bool
    supportsPlaylistDetails: bool
    supportsOfflineDownload: bool = False
    requiresAuth: bool = False
    supportedQualities: list[str] = ["auto"]


class ProviderSummarySchema(BaseModel):
    id: str
    name: str
    providerType: Literal["open_catalog", "licensed_oauth", "metadata_only"]
    enabled: bool
    status: str
    capabilities: ProviderCapabilitiesSchema
    latencyMs: int | None = None
    limitations: str | None = None


class StreamResolutionSchema(BaseModel):
    url: str
    quality: str
    streamType: Literal["full", "preview"]
    providerId: str
    providerTrackId: str


class ProviderHealthResult(BaseModel):
    providerId: str
    status: str
    latencyMs: int | None = None
    message: str | None = None


class BaseMusicProvider(ABC):
    id: str
    name: str
    provider_type: Literal["open_catalog", "licensed_oauth", "metadata_only"] = "open_catalog"
    limitations: str | None = None
    capabilities: ProviderCapabilitiesSchema

    @abstractmethod
    async def search_tracks(self, query: str, limit: int = 15) -> list[NormalizedTrack]:
        raise NotImplementedError

    @abstractmethod
    async def resolve_stream(self, track_id: str, quality: str = "auto") -> StreamResolutionSchema:
        raise NotImplementedError

    @abstractmethod
    async def check_health(self) -> ProviderHealthResult:
        raise NotImplementedError
