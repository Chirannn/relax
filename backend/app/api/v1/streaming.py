from fastapi import APIRouter, HTTPException, Query
from pydantic import BaseModel

from app.integrations.music_providers.base import (
    NormalizedTrack,
    ProviderHealthResult,
    ProviderSummarySchema,
    StreamResolutionSchema,
)
from app.integrations.music_providers.registry import provider_registry
from app.modules.music_metadata.artist_classifier import (
    classify_entity_name,
    is_eligible_music_artist,
)
from app.modules.music_metadata.musicbrainz import discover_verified_artists

router = APIRouter(prefix="/streaming", tags=["streaming"])


class ProviderToggleRequest(BaseModel):
    enabled: bool


class StreamingSearchResponse(BaseModel):
    query: str
    tracks: list[NormalizedTrack]
    failedProviders: list[str]


class CacheClearResponse(BaseModel):
    clearedEntries: int


class DiscoveredArtistOut(BaseModel):
    id: str
    name: str
    entityType: str
    languages: list[str]
    imageUrl: str | None = None
    verified: bool = True
    source: str


class ArtistDiscoverResponse(BaseModel):
    artists: list[DiscoveredArtistOut]
    isLive: bool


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


@router.get("/artists/discover", response_model=ArtistDiscoverResponse)
async def discover_artists(
    languages: str = Query(default=""),
    q: str = Query(default="", max_length=120),
    limit: int = Query(default=24, ge=1, le=50),
) -> ArtistDiscoverResponse:
    lang_list = [x.strip() for x in languages.split(",") if x.strip()]
    verified, is_live = await discover_verified_artists(lang_list, query=q, limit=limit)

    seen_names = {a["name"].lower(): a for a in verified}

    # Supplement with real artist credits extracted from live YouTube search when searching
    # or when fewer than `limit` verified artists were returned
    if q.strip() or len(seen_names) < limit:
        search_q = (
            f"{q.strip()} {lang_list[0]} song".strip()
            if q.strip() and lang_list
            else q.strip() or f"{lang_list[0]} official song"
            if lang_list
            else "official music"
        )
        tracks, _ = await provider_registry.search(search_q, limit=15, offset=0)
        if tracks:
            is_live = True
        for track in tracks:
            for art in track.artists:
                cls = classify_entity_name(art.name)
                if not is_eligible_music_artist(cls):
                    continue
                key = art.name.strip().lower()
                if q.strip() and q.strip().lower() not in key:
                    continue
                if key not in seen_names:
                    seen_names[key] = {
                        "id": art.id,
                        "name": art.name,
                        "entityType": cls,
                        "languages": lang_list,
                        "imageUrl": art.imageUrl,
                        "verified": False,
                        "source": "live_catalogue",
                    }
                elif not seen_names[key]["imageUrl"] and art.imageUrl:
                    seen_names[key]["imageUrl"] = art.imageUrl

    items = [DiscoveredArtistOut(**a) for a in list(seen_names.values())[:limit]]
    return ArtistDiscoverResponse(artists=items, isLive=is_live)
