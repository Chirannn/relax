from fastapi import APIRouter, Query
from pydantic import BaseModel

from app.integrations.music_providers.base import NormalizedTrack
from app.modules.discovery.service import (
    GENRES,
    INDIAN_LANGUAGES,
    INTERNATIONAL_LANGUAGES,
    MOODS,
    REGIONS,
    DiscoveryFeedbackRequest,
    DiscoveryFeedSection,
    DiscoveryPreferencesSchema,
    discovery_service,
)

router = APIRouter(prefix="/discovery", tags=["discovery"])


class ExploreTaxonomyResponse(BaseModel):
    genres: list[str]
    moods: list[str]
    indianLanguages: list[str]
    internationalLanguages: list[str]
    regions: list[str]


class RadioResponse(BaseModel):
    seedType: str
    seedValue: str
    tracks: list[NormalizedTrack]


@router.get("/home", response_model=list[DiscoveryFeedSection])
async def get_home_discovery(refresh: bool = Query(default=False)) -> list[DiscoveryFeedSection]:
    return await discovery_service.get_home_feed(refresh=refresh)


@router.get("/explore", response_model=ExploreTaxonomyResponse)
def get_explore_taxonomy() -> ExploreTaxonomyResponse:
    return ExploreTaxonomyResponse(
        genres=GENRES,
        moods=MOODS,
        indianLanguages=INDIAN_LANGUAGES,
        internationalLanguages=INTERNATIONAL_LANGUAGES,
        regions=REGIONS,
    )


@router.get("/trending", response_model=DiscoveryFeedSection)
async def get_trending(
    time_range: str = Query(default="week"),
    genre: str | None = Query(default=None),
    limit: int = Query(default=15, ge=1, le=50),
    refresh: bool = Query(default=False),
) -> DiscoveryFeedSection:
    return await discovery_service.get_trending_section(
        time_range=time_range, genre=genre, limit=limit, refresh=refresh
    )


@router.get("/genres/{genre}", response_model=DiscoveryFeedSection)
async def get_genre_discovery(
    genre: str,
    limit: int = Query(default=12, ge=1, le=50),
    refresh: bool = Query(default=False),
) -> DiscoveryFeedSection:
    return await discovery_service.get_category_section("genre", genre, limit=limit, refresh=refresh)


@router.get("/moods/{mood}", response_model=DiscoveryFeedSection)
async def get_mood_discovery(
    mood: str,
    limit: int = Query(default=12, ge=1, le=50),
    refresh: bool = Query(default=False),
) -> DiscoveryFeedSection:
    return await discovery_service.get_category_section("mood", mood, limit=limit, refresh=refresh)


@router.get("/languages/{language}", response_model=DiscoveryFeedSection)
async def get_language_discovery(
    language: str,
    limit: int = Query(default=12, ge=1, le=50),
    refresh: bool = Query(default=False),
) -> DiscoveryFeedSection:
    return await discovery_service.get_category_section(
        "language", language, limit=limit, refresh=refresh
    )


@router.get("/radio", response_model=RadioResponse)
async def get_radio(
    seed_type: str = Query(..., min_length=1),
    seed_value: str = Query(..., min_length=1),
    limit: int = Query(default=15, ge=1, le=30),
) -> RadioResponse:
    tracks = await discovery_service.get_radio_tracks(seed_type, seed_value, limit=limit)
    return RadioResponse(seedType=seed_type, seedValue=seed_value, tracks=tracks)


@router.get("/preferences", response_model=DiscoveryPreferencesSchema)
def get_discovery_preferences() -> DiscoveryPreferencesSchema:
    return discovery_service.get_preferences()


@router.put("/preferences", response_model=DiscoveryPreferencesSchema)
def update_discovery_preferences(prefs: DiscoveryPreferencesSchema) -> DiscoveryPreferencesSchema:
    return discovery_service.update_preferences(prefs)


@router.post("/preferences/reset", response_model=DiscoveryPreferencesSchema)
def reset_discovery_preferences() -> DiscoveryPreferencesSchema:
    return discovery_service.reset_preferences()


@router.post("/feedback", response_model=DiscoveryPreferencesSchema)
def submit_discovery_feedback(feedback: DiscoveryFeedbackRequest) -> DiscoveryPreferencesSchema:
    return discovery_service.submit_feedback(feedback)
