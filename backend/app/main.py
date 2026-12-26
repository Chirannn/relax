from collections.abc import Awaitable, Callable
from pathlib import Path

from fastapi import FastAPI, HTTPException, Request, Response
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles
from sqlalchemy import inspect, text

from app.database.session import engine

from app.api.v1.auth import auth_router
from app.api.v1.discovery import router as discovery_router
from app.api.v1.downloads import downloads_router
from app.api.v1.health import router as health_router
from app.api.v1.library import library_router, playlists_router
from app.api.v1.lyrics import lyrics_router
from app.api.v1.recommendations import recommendations_router
from app.api.v1.search import metadata_router, search_router
from app.api.v1.social import social_router
from app.api.v1.spoken_audio import (
    audiobooks_router,
    podcasts_router,
    spoken_audio_router,
)
from app.api.v1.spotify import spotify_router
from app.api.v1.streaming import router as streaming_router
from app.api.v1.sync import connect_router, sync_router
from app.api.v1.users import users_router
from app.api.v1.youtube import youtube_router
from app.core.config import get_settings


def _ensure_auth_columns() -> None:
    try:
        inspector = inspect(engine)
        if "users" not in inspector.get_table_names():
            return
        cols = {c["name"] for c in inspector.get_columns("users")}
        with engine.begin() as conn:
            if "google_sub" not in cols:
                conn.execute(text("ALTER TABLE users ADD COLUMN google_sub VARCHAR(128)"))
            if "auth_provider" not in cols:
                conn.execute(
                    text("ALTER TABLE users ADD COLUMN auth_provider VARCHAR(32) DEFAULT 'local' NOT NULL")
                )
    except Exception:
        pass


def create_app() -> FastAPI:
    settings = get_settings()
    settings.validate_production_security()
    _ensure_auth_columns()
    application = FastAPI(
        title=settings.app_name,
        version=settings.app_version,
        docs_url="/docs",
        redoc_url="/redoc",
    )

    @application.middleware("http")
    async def add_security_headers(
        request: Request, call_next: Callable[[Request], Awaitable[Response]]
    ) -> Response:
        response = await call_next(request)
        response.headers.setdefault("X-Content-Type-Options", "nosniff")
        response.headers.setdefault("X-Frame-Options", "DENY")
        response.headers.setdefault("Referrer-Policy", "strict-origin-when-cross-origin")
        return response

    application.add_middleware(
        CORSMiddleware,
        allow_origins=settings.cors_origin_list,
        allow_credentials=True,
        allow_methods=["*"],
        allow_headers=["*"],
    )

    application.include_router(health_router, prefix=settings.api_v1_prefix)
    application.include_router(streaming_router, prefix=settings.api_v1_prefix)
    application.include_router(spotify_router, prefix=settings.api_v1_prefix)
    application.include_router(youtube_router, prefix=settings.api_v1_prefix)
    application.include_router(discovery_router, prefix=settings.api_v1_prefix)
    application.include_router(library_router, prefix=settings.api_v1_prefix)
    application.include_router(playlists_router, prefix=settings.api_v1_prefix)
    application.include_router(search_router, prefix=settings.api_v1_prefix)
    application.include_router(metadata_router, prefix=settings.api_v1_prefix)
    application.include_router(auth_router, prefix=settings.api_v1_prefix)
    application.include_router(users_router, prefix=settings.api_v1_prefix)
    application.include_router(lyrics_router, prefix=settings.api_v1_prefix)
    application.include_router(recommendations_router, prefix=settings.api_v1_prefix)
    application.include_router(social_router, prefix=settings.api_v1_prefix)
    application.include_router(podcasts_router, prefix=settings.api_v1_prefix)
    application.include_router(audiobooks_router, prefix=settings.api_v1_prefix)
    application.include_router(spoken_audio_router, prefix=settings.api_v1_prefix)
    application.include_router(downloads_router, prefix=settings.api_v1_prefix)
    application.include_router(sync_router, prefix=settings.api_v1_prefix)
    application.include_router(connect_router, prefix=settings.api_v1_prefix)

    web_dist = (Path(__file__).resolve().parents[2] / "apps" / "web" / "dist").resolve()
    if web_dist.is_dir():
        assets_dir = web_dist / "assets"
        if assets_dir.is_dir():
            application.mount("/assets", StaticFiles(directory=assets_dir), name="web-assets")

        @application.get("/{full_path:path}", include_in_schema=False)
        async def serve_spa(full_path: str) -> FileResponse:
            if full_path.startswith("api/"):
                raise HTTPException(status_code=404, detail="Not Found")
            candidate = (web_dist / full_path).resolve()
            if full_path and candidate.is_file() and candidate.is_relative_to(web_dist):
                return FileResponse(candidate)
            return FileResponse(web_dist / "index.html")

    return application


app = create_app()
