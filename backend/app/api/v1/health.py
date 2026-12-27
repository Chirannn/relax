import re
import time

import httpx
from fastapi import APIRouter
from pydantic import BaseModel

from app.core.config import get_settings
from app.database.session import check_database_health

router = APIRouter(tags=["health"])

_RELEASE_CACHE: dict[str, object] = {"expires_at": 0.0, "data": None}
_GITHUB_LATEST_RELEASE_URL = "https://api.github.com/repos/Chirannn/relax/releases/latest"


class HealthResponse(BaseModel):
    status: str
    app: str
    version: str
    environment: str
    database: str


class AppReleaseResponse(BaseModel):
    latestVersion: str
    versionCode: int
    releaseNotes: str
    apkDownloadUrl: str | None = None
    apkSizeBytes: int | None = None
    sha256: str | None = None
    releaseUrl: str | None = None
    publishedAt: str | None = None
    otaChannel: str = "vercel-live"


@router.get("/health", response_model=HealthResponse)
def get_health() -> HealthResponse:
    settings = get_settings()
    db_ok = check_database_health()
    return HealthResponse(
        status="ok" if db_ok else "degraded",
        app=settings.app_name,
        version=settings.app_version,
        environment=settings.app_env,
        database="connected" if db_ok else "disconnected",
    )


def _parse_version_code(tag: str) -> int:
    match = re.search(r"(\d+)$", tag.strip())
    if match:
        try:
            return max(1, int(match.group(1)))
        except ValueError:
            return 1
    return 1


@router.get("/health/app-release", response_model=AppReleaseResponse)
async def get_app_release() -> AppReleaseResponse:
    settings = get_settings()
    now = time.time()
    cached = _RELEASE_CACHE.get("data")
    if isinstance(cached, AppReleaseResponse) and now < float(_RELEASE_CACHE.get("expires_at", 0.0)):
        return cached

    fallback = AppReleaseResponse(
        latestVersion=settings.app_version,
        versionCode=1,
        releaseNotes="",
        releaseUrl="https://github.com/Chirannn/relax/releases",
    )

    try:
        async with httpx.AsyncClient(timeout=6.0, follow_redirects=True) as client:
            resp = await client.get(
                _GITHUB_LATEST_RELEASE_URL,
                headers={"Accept": "application/vnd.github+json", "User-Agent": "RELAX-App"},
            )
            if resp.status_code != 200:
                return fallback
            payload = resp.json()
    except (httpx.HTTPError, ValueError):
        return fallback

    tag_name = str(payload.get("tag_name") or settings.app_version)
    latest_version = tag_name.lstrip("v")
    body = str(payload.get("body") or "")
    apk_url: str | None = None
    apk_size: int | None = None
    sha256: str | None = None

    for asset in payload.get("assets") or []:
        if not isinstance(asset, dict):
            continue
        name = str(asset.get("name") or "").lower()
        if name.endswith(".apk"):
            apk_url = str(asset.get("browser_download_url") or "") or None
            raw_size = asset.get("size")
            apk_size = int(raw_size) if isinstance(raw_size, int) else None
            break

    sha_match = re.search(r"\b([a-fA-F0-9]{64})\b", body)
    if sha_match:
        sha256 = sha_match.group(1).lower()

    result = AppReleaseResponse(
        latestVersion=latest_version,
        versionCode=_parse_version_code(tag_name),
        releaseNotes=body,
        apkDownloadUrl=apk_url,
        apkSizeBytes=apk_size,
        sha256=sha256,
        releaseUrl=str(payload.get("html_url") or "https://github.com/Chirannn/relax/releases"),
        publishedAt=str(payload.get("published_at") or "") or None,
    )
    _RELEASE_CACHE["data"] = result
    _RELEASE_CACHE["expires_at"] = now + 300.0
    return result
