from datetime import UTC, datetime, timedelta

from fastapi import APIRouter, HTTPException, Query
from pydantic import BaseModel, Field

from app.integrations.music_providers.registry import provider_registry

youtube_router = APIRouter(prefix="/youtube", tags=["youtube"])


class YouTubeImportRequest(BaseModel):
    url: str = Field(min_length=5, max_length=500)


@youtube_router.get("/status")
def get_youtube_status() -> dict[str, object]:
    status = provider_registry.youtube.get_status()
    return {
        **status,
        "zeroCredentialMode": True,
        "supportsUrlImport": True,
        "supportsChannelFeeds": True,
    }


@youtube_router.post("/import")
async def import_youtube_url(body: YouTubeImportRequest) -> dict[str, object]:
    try:
        return await provider_registry.youtube.import_url(body.url)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc


@youtube_router.get("/channel-feed")
async def get_youtube_channel_feed(
    channel_id: str = Query(..., min_length=10, max_length=64),
    limit: int = Query(default=10, ge=1, le=15),
) -> dict[str, object]:
    try:
        tracks = await provider_registry.youtube.fetch_channel_atom_feed(
            channel_id=channel_id, limit=limit
        )
        return {"channelId": channel_id, "tracks": tracks}
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc


@youtube_router.get("/search")
async def search_youtube_music(
    q: str = Query(..., min_length=1, max_length=200),
    region_code: str = Query(default="IN", min_length=2, max_length=2),
    limit: int = Query(default=20, ge=1, le=50),
    page_token: str | None = Query(default=None),
) -> dict[str, object]:
    try:
        return await provider_registry.youtube.search_music(
            query=q,
            region_code=region_code.upper(),
            limit=limit,
            page_token=page_token,
        )
    except ValueError as exc:
        raise HTTPException(status_code=502, detail=str(exc)) from exc


@youtube_router.get("/new-releases")
async def get_youtube_new_releases(
    region_code: str = Query(default="IN", min_length=2, max_length=2),
    language: str = Query(default="Tamil"),
    limit: int = Query(default=15, ge=1, le=50),
) -> dict[str, object]:
    since = (datetime.now(UTC) - timedelta(days=30)).strftime("%Y-%m-%dT%H:%M:%SZ")
    try:
        return await provider_registry.youtube.search_music(
            query=f"{language} official music video new release",
            region_code=region_code.upper(),
            limit=limit,
            published_after=since,
        )
    except ValueError as exc:
        raise HTTPException(status_code=502, detail=str(exc)) from exc
