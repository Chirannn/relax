import uuid
from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.database.session import get_db
from app.modules.auth.dependencies import get_optional_session
from app.modules.auth.models import UserModel, UserSessionModel
from app.modules.downloads.models import DownloadManifestModel, DownloadPreferenceModel
from app.modules.podcasts.rss import validate_public_http_url

downloads_router = APIRouter(prefix="/downloads", tags=["downloads"])
DBSession = Annotated[Session, Depends(get_db)]
OptionalSession = Annotated[tuple[UserModel, UserSessionModel] | None, Depends(get_optional_session)]

PERMITTED_DOWNLOAD_PROVIDERS = {
    "internet_archive": {
        "supportsPermanentDownload": True,
        "supportsTemporaryOffline": False,
        "supportsResume": True,
        "requiresLicense": False,
    },
    "librivox": {
        "supportsPermanentDownload": True,
        "supportsTemporaryOffline": False,
        "supportsResume": True,
        "requiresLicense": False,
    },
    "rss": {
        "supportsPermanentDownload": True,
        "supportsTemporaryOffline": False,
        "supportsResume": True,
        "requiresLicense": False,
    },
    "audius": {
        "supportsPermanentDownload": False,
        "supportsTemporaryOffline": False,
        "supportsResume": False,
        "requiresLicense": False,
        "reason": "Streaming-only catalog; offline downloads are disabled by provider policy.",
    },
}


def _actor_id(session_pair: tuple[UserModel, UserSessionModel] | None) -> str:
    return session_pair[0].id if session_pair else "local-user"


class AuthorizeDownloadIn(BaseModel):
    contentId: str = Field(..., min_length=1, max_length=128)
    providerId: str = Field(..., min_length=1, max_length=64)
    sourceUrl: str = Field(..., min_length=8, max_length=1500)


class ManifestCreateIn(BaseModel):
    contentId: str = Field(..., min_length=1, max_length=128)
    category: str = Field(..., pattern="^(music|podcast|audiobook)$")
    title: str = Field(..., min_length=1, max_length=255)
    providerId: str = Field(..., min_length=1, max_length=64)
    quality: str = Field(default="high", max_length=32)
    byteSize: int = Field(default=0, ge=0)
    sha256: str | None = None


class DownloadPrefsInOut(BaseModel):
    offlineMode: bool = False
    wifiOnly: bool = True
    maxConcurrentDownloads: int = Field(default=2, ge=1, le=4)
    storageBudgetMb: int = Field(default=2048, ge=0, le=1048576)
    musicQuality: str = "high"
    podcastQuality: str = "normal"
    audiobookQuality: str = "normal"
    smartDownloadsEnabled: bool = False


@downloads_router.get("/capabilities")
def list_download_capabilities() -> list[dict[str, object]]:
    return [{"providerId": pid, **caps} for pid, caps in PERMITTED_DOWNLOAD_PROVIDERS.items()]


@downloads_router.post("/authorize")
def authorize_download(body: AuthorizeDownloadIn) -> dict[str, object]:
    caps = PERMITTED_DOWNLOAD_PROVIDERS.get(body.providerId)
    if not caps or not caps.get("supportsPermanentDownload"):
        raise HTTPException(
            status_code=403,
            detail=str(caps.get("reason") if caps else "Provider does not permit offline downloads."),
        )
    try:
        safe_url = validate_public_http_url(body.sourceUrl)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc

    return {"authorized": True, "contentId": body.contentId, "sourceUrl": safe_url}


@downloads_router.get("/manifests")
def list_download_manifests(db: DBSession, session_pair: OptionalSession) -> list[dict[str, object]]:
    actor = _actor_id(session_pair)
    rows = list(
        db.scalars(
            select(DownloadManifestModel).where(DownloadManifestModel.actor_id == actor)
        ).all()
    )
    return [
        {
            "id": r.id,
            "contentId": r.content_id,
            "category": r.category,
            "title": r.title,
            "providerId": r.provider_id,
            "quality": r.quality,
            "byteSize": r.byte_size,
            "sha256": r.sha256,
            "status": r.status,
            "createdAt": r.created_at.isoformat(),
        }
        for r in rows
    ]


@downloads_router.post("/manifests")
def create_download_manifest(
    body: ManifestCreateIn, db: DBSession, session_pair: OptionalSession
) -> dict[str, object]:
    actor = _actor_id(session_pair)
    existing = db.scalar(
        select(DownloadManifestModel).where(
            DownloadManifestModel.actor_id == actor,
            DownloadManifestModel.content_id == body.contentId,
            DownloadManifestModel.quality == body.quality,
        )
    )
    if existing:
        existing.byte_size = body.byteSize
        existing.sha256 = body.sha256
        existing.status = "completed"
        db.commit()
        return {"id": existing.id, "deduplicated": True}

    row = DownloadManifestModel(
        id=f"dl-{uuid.uuid4().hex[:12]}",
        actor_id=actor,
        content_id=body.contentId,
        category=body.category,
        title=body.title,
        provider_id=body.providerId,
        quality=body.quality,
        byte_size=body.byteSize,
        sha256=body.sha256,
    )
    db.add(row)
    db.commit()
    return {"id": row.id, "deduplicated": False}


@downloads_router.delete("/manifests/{manifest_id}")
def delete_download_manifest(
    manifest_id: str, db: DBSession, session_pair: OptionalSession
) -> dict[str, bool]:
    actor = _actor_id(session_pair)
    row = db.get(DownloadManifestModel, manifest_id)
    if not row:
        raise HTTPException(status_code=404, detail="Manifest not found")
    if row.actor_id != actor:
        raise HTTPException(status_code=403, detail="Forbidden")
    db.delete(row)
    db.commit()
    return {"deleted": True}


@downloads_router.get("/preferences", response_model=DownloadPrefsInOut)
def get_download_preferences(db: DBSession, session_pair: OptionalSession) -> DownloadPrefsInOut:
    actor = _actor_id(session_pair)
    row = db.get(DownloadPreferenceModel, actor)
    if not row:
        return DownloadPrefsInOut()
    return DownloadPrefsInOut(
        offlineMode=row.offline_mode,
        wifiOnly=row.wifi_only,
        maxConcurrentDownloads=row.max_concurrent,
        storageBudgetMb=row.storage_budget_mb,
        musicQuality=row.music_quality,
        podcastQuality=row.podcast_quality,
        audiobookQuality=row.audiobook_quality,
        smartDownloadsEnabled=row.smart_downloads_enabled,
    )


@downloads_router.put("/preferences", response_model=DownloadPrefsInOut)
def update_download_preferences(
    body: DownloadPrefsInOut, db: DBSession, session_pair: OptionalSession
) -> DownloadPrefsInOut:
    actor = _actor_id(session_pair)
    row = db.get(DownloadPreferenceModel, actor)
    if not row:
        row = DownloadPreferenceModel(actor_id=actor)
        db.add(row)
    row.offline_mode = body.offlineMode
    row.wifi_only = body.wifiOnly
    row.max_concurrent = body.maxConcurrentDownloads
    row.storage_budget_mb = body.storageBudgetMb
    row.music_quality = body.musicQuality
    row.podcast_quality = body.podcastQuality
    row.audiobook_quality = body.audiobookQuality
    row.smart_downloads_enabled = body.smartDownloadsEnabled
    db.commit()
    return body


@downloads_router.get("/status")
def get_download_status() -> dict[str, object]:
    return {"status": "ok", "maxConcurrentDefault": 2}
