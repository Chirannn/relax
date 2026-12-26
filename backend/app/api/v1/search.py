from typing import Annotated

from fastapi import APIRouter, Depends, Query
from pydantic import BaseModel, Field
from sqlalchemy import delete, select
from sqlalchemy.orm import Session

from app.database.session import get_db
from app.integrations.music_providers.base import NormalizedTrack
from app.modules.search.models import SearchHistoryModel
from app.modules.search.service import MetadataEnrichmentResult, global_search_service

search_router = APIRouter(prefix="/search", tags=["search"])
metadata_router = APIRouter(prefix="/metadata", tags=["metadata"])
DBSession = Annotated[Session, Depends(get_db)]


class GlobalSearchResponse(BaseModel):
    query: str
    intent: str
    cached: bool
    tracks: list[NormalizedTrack]
    failedProviders: list[str]


class SearchHistoryIn(BaseModel):
    query: str = Field(..., min_length=1, max_length=200)
    scope: str = Field(default="global", max_length=32)


class SearchHistoryOut(BaseModel):
    id: int
    query: str
    scope: str
    createdAt: str


@search_router.get("", response_model=GlobalSearchResponse)
async def global_search(
    q: str = Query(..., min_length=1, max_length=200),
    provider_id: str | None = Query(default=None),
    limit: int = Query(default=15, ge=1, le=50),
) -> GlobalSearchResponse:
    tracks, failed, intent, cached = await global_search_service.search(
        q, provider_id=provider_id, limit=limit
    )
    return GlobalSearchResponse(
        query=q,
        intent=intent,
        cached=cached,
        tracks=tracks,
        failedProviders=failed,
    )


@search_router.get("/history", response_model=list[SearchHistoryOut])
def list_search_history(db: DBSession) -> list[SearchHistoryOut]:
    rows = db.scalars(
        select(SearchHistoryModel).order_by(SearchHistoryModel.created_at.desc()).limit(20)
    ).all()
    return [
        SearchHistoryOut(
            id=r.id,
            query=r.query,
            scope=r.scope,
            createdAt=r.created_at.isoformat(),
        )
        for r in rows
    ]


@search_router.post("/history", response_model=SearchHistoryOut)
def add_search_history(body: SearchHistoryIn, db: DBSession) -> SearchHistoryOut:
    row = SearchHistoryModel(query=body.query.strip(), scope=body.scope)
    db.add(row)
    db.commit()
    db.refresh(row)
    return SearchHistoryOut(
        id=row.id,
        query=row.query,
        scope=row.scope,
        createdAt=row.created_at.isoformat(),
    )


@search_router.delete("/history")
def clear_search_history(db: DBSession) -> dict[str, bool]:
    db.execute(delete(SearchHistoryModel))
    db.commit()
    return {"cleared": True}


@search_router.get("/status")
def get_search_status() -> dict[str, int]:
    return global_search_service.get_status()


@metadata_router.get("/enrich", response_model=MetadataEnrichmentResult | None)
async def enrich_metadata(
    title: str = Query(..., min_length=1, max_length=200),
    artist: str | None = Query(default=None, max_length=200),
) -> MetadataEnrichmentResult | None:
    return await global_search_service.enrich_recording_musicbrainz(title, artist)
