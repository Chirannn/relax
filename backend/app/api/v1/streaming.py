from fastapi import APIRouter, HTTPException, Query
from pydantic import BaseModel

from app.integrations.music_providers.base import (
    NormalizedTrack,
    ProviderHealthResult,
    ProviderSummarySchema,
    StreamResolutionSchema,
)
from app.integrations.music_providers.registry import provider_registry

router = APIRouter(prefix="/streaming", tags=["streaming"])


class ProviderToggleRequest(BaseModel):
    enabled: bool


class StreamingSearchResponse(BaseModel):
    query: str
    tracks: list[NormalizedTrack]
    failedProviders: list[str]


class CacheClearResponse(BaseModel):
    clearedEntries: int


@router.get("/providers", response_model=list[ProviderSummarySchema])
def list_providers() -> list[ProviderSummarySchema]:
    return provider_registry.list_providers()


@router.post("/providers/{provider_id}/toggle", response_model=ProviderSummarySchema)
def toggle_provider(provider_id: str, body: ProviderToggleRequest) -> ProviderSummarySchema:
    updated = provider_registry.set_enabled(provider_id, body.enabled)
    if not updated:
        raise HTTPException(status_code=404, detail=f"Provider '{provider_id}' cannot be toggled.")
    return updated


@router.get("/providers/{provider_id}/health", response_model=ProviderHealthResult)
async def check_provider_health(provider_id: str) -> ProviderHealthResult:
    return await provider_registry.check_health(provider_id)


@router.get("/search", response_model=StreamingSearchResponse)
async def search_streaming_catalog(
    q: str = Query(..., min_length=1, max_length=200),
    provider_id: str | None = Query(default=None),
    limit: int = Query(default=20, ge=1, le=50),
    offset: int = Query(default=0, ge=0),
) -> StreamingSearchResponse:
    tracks, failed = await provider_registry.search(
        q, provider_id=provider_id, limit=limit, offset=offset
    )
    return StreamingSearchResponse(query=q, tracks=tracks, failedProviders=failed)


@router.get("/tracks/{provider_id}/{track_id}/stream", response_model=StreamResolutionSchema)
async def resolve_track_stream(
    provider_id: str,
    track_id: str,
    quality: str = Query(default="auto"),
) -> StreamResolutionSchema:
    try:
        return await provider_registry.resolve_stream(provider_id, track_id, quality=quality)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    except Exception as exc:
        raise HTTPException(status_code=502, detail=f"Stream resolution failed: {exc}") from exc


@router.delete("/cache", response_model=CacheClearResponse)
def clear_catalog_cache() -> CacheClearResponse:
    return CacheClearResponse(clearedEntries=provider_registry.clear_cache())
