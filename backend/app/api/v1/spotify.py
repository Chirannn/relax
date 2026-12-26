import time

from fastapi import APIRouter, HTTPException, Query
from pydantic import BaseModel, Field

from app.integrations.music_providers.registry import provider_registry

spotify_router = APIRouter(prefix="/spotify", tags=["spotify"])

# Rate-limit-aware in-memory new-releases cache (TTL configurable)
_new_releases_cache: dict[str, tuple[float, dict[str, object]]] = {}
DEFAULT_REFRESH_TTL_SECONDS = 300.0


class SpotifyPkceStartIn(BaseModel):
    redirectUri: str = Field(min_length=5, max_length=500)


class SpotifyPkceCallbackIn(BaseModel):
    code: str = Field(min_length=2)
    state: str = Field(min_length=4)


@spotify_router.get("/status")
def get_spotify_status() -> dict[str, object]:
    return provider_registry.spotify.get_status()


@spotify_router.post("/oauth/start")
def start_spotify_pkce(body: SpotifyPkceStartIn) -> dict[str, str]:
    try:
        return provider_registry.spotify.create_pkce_authorize_url(body.redirectUri)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc


@spotify_router.post("/oauth/callback")
async def complete_spotify_pkce(body: SpotifyPkceCallbackIn) -> dict[str, object]:
    try:
        status = await provider_registry.spotify.exchange_pkce_code(body.code, body.state)
        provider_registry.refresh_spotify_registration()
        return status
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc


@spotify_router.post("/oauth/refresh")
async def refresh_spotify_token() -> dict[str, object]:
    try:
        return await provider_registry.spotify.refresh_user_token()
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc


@spotify_router.post("/oauth/disconnect")
def disconnect_spotify() -> dict[str, object]:
    status = provider_registry.spotify.disconnect_user()
    provider_registry.refresh_spotify_registration()
    return status


@spotify_router.get("/search")
async def search_spotify_catalog(
    q: str = Query(..., min_length=1, max_length=200),
    types: str = Query(default="track,album,artist,playlist"),
    market: str = Query(default="IN", min_length=2, max_length=2),
    limit: int = Query(default=20, ge=1, le=50),
    offset: int = Query(default=0, ge=0),
) -> dict[str, object]:
    try:
        return await provider_registry.spotify.search_catalog(
            query=q, types=types, market=market.upper(), limit=limit, offset=offset
        )
    except ValueError as exc:
        raise HTTPException(status_code=502, detail=str(exc)) from exc


@spotify_router.get("/new-releases")
async def get_spotify_new_releases(
    market: str = Query(default="IN", min_length=2, max_length=2),
    limit: int = Query(default=20, ge=1, le=50),
    offset: int = Query(default=0, ge=0),
    refresh: bool = Query(default=False),
) -> dict[str, object]:
    key = f"{market.upper()}:{limit}:{offset}"
    now = time.time()
    cached = _new_releases_cache.get(key)
    if not refresh and cached and cached[0] > now:
        return {**cached[1], "cached": True}

    try:
        data = await provider_registry.spotify.get_new_releases(
            market=market.upper(), limit=limit, offset=offset
        )
        _new_releases_cache[key] = (now + DEFAULT_REFRESH_TTL_SECONDS, data)
        return {**data, "cached": False}
    except ValueError as exc:
        raise HTTPException(status_code=502, detail=str(exc)) from exc


@spotify_router.get("/followed-releases")
async def get_spotify_followed_releases(
    market: str = Query(default="IN", min_length=2, max_length=2),
) -> dict[str, object]:
    try:
        items = await provider_registry.spotify.get_followed_artists_new_releases(
            market=market.upper()
        )
        return {"market": market.upper(), "items": items}
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc


@spotify_router.get("/artists/{artist_id}/discography")
async def get_spotify_artist_discography(
    artist_id: str,
    market: str = Query(default="IN", min_length=2, max_length=2),
    limit: int = Query(default=20, ge=1, le=50),
    offset: int = Query(default=0, ge=0),
) -> dict[str, object]:
    try:
        return await provider_registry.spotify.get_artist_discography(
            artist_id=artist_id, market=market.upper(), limit=limit, offset=offset
        )
    except ValueError as exc:
        raise HTTPException(status_code=502, detail=str(exc)) from exc


@spotify_router.get("/albums/{album_id}/tracks")
async def get_spotify_album_tracks(
    album_id: str,
    market: str = Query(default="IN", min_length=2, max_length=2),
) -> list[dict[str, object]]:
    try:
        tracks = await provider_registry.spotify.get_album_tracks(
            album_id=album_id, market=market.upper()
        )
        return [t.model_dump() for t in tracks]
    except ValueError as exc:
        raise HTTPException(status_code=502, detail=str(exc)) from exc
