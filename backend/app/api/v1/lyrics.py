from typing import Annotated

from fastapi import APIRouter, Depends, Query
from pydantic import BaseModel, Field
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.database.session import get_db
from app.modules.auth.dependencies import get_optional_session
from app.modules.auth.models import UserModel, UserSessionModel
from app.modules.lyrics.models import (
    LyricsFeedbackModel,
    LyricsPreferenceModel,
    LyricsTimingOffsetModel,
)
from app.modules.lyrics.providers import ProviderLyricsResult, lrclib_provider

lyrics_router = APIRouter(prefix="/lyrics", tags=["lyrics"])
DBSession = Annotated[Session, Depends(get_db)]
OptionalSession = Annotated[tuple[UserModel, UserSessionModel] | None, Depends(get_optional_session)]


def _actor_id(session_pair: tuple[UserModel, UserSessionModel] | None) -> str:
    return session_pair[0].id if session_pair else "local-user"


class LyricsResultOut(BaseModel):
    providerId: str
    providerLyricsId: str
    title: str
    artistName: str
    albumTitle: str | None = None
    durationMs: int | None = None
    syncedLyrics: str | None = None
    plainLyrics: str | None = None
    instrumental: bool = False
    attribution: str


class LyricsPreferencesInOut(BaseModel):
    preferredProvider: str = "lrclib"
    preferredLanguage: str = "en"
    preferredTranslationLanguage: str = "en"
    autoRetrieve: bool = True
    defaultDisplayMode: str = Field(
        default="standard", pattern="^(compact|standard|fullscreen|plain|karaoke)$"
    )
    fontSize: str = Field(default="md", pattern="^(sm|md|lg|xl)$")
    autoScroll: bool = True
    wordHighlight: bool = True
    showTranslation: bool = False


class TimingOffsetIn(BaseModel):
    trackId: str = Field(..., min_length=1, max_length=128)
    offsetMs: int = Field(..., ge=-10000, le=10000)


class LyricsFeedbackIn(BaseModel):
    trackId: str = Field(..., min_length=1, max_length=128)
    providerId: str = Field(..., min_length=1, max_length=64)
    reason: str = Field(..., min_length=1, max_length=64)
    notes: str | None = Field(default=None, max_length=500)


def _to_out(res: ProviderLyricsResult) -> LyricsResultOut:
    return LyricsResultOut(
        providerId=res.provider_id,
        providerLyricsId=res.provider_lyrics_id,
        title=res.title,
        artistName=res.artist_name,
        albumTitle=res.album_title,
        durationMs=res.duration_ms,
        syncedLyrics=res.synced_lyrics,
        plainLyrics=res.plain_lyrics,
        instrumental=res.instrumental,
        attribution=res.attribution,
    )


@lyrics_router.get("/providers")
def list_lyrics_providers() -> list[dict[str, object]]:
    return [
        {
            "id": "lrclib",
            "name": "LRCLIB",
            "status": "active",
            "supportsSynced": True,
            "supportsWordSync": False,
            "supportsTranslation": False,
            "requiresAuth": False,
            "attribution": "LRCLIB (lrclib.net)",
        },
        {
            "id": "musixmatch",
            "name": "Musixmatch",
            "status": "unconfigured",
            "supportsSynced": True,
            "supportsWordSync": True,
            "supportsTranslation": True,
            "requiresAuth": True,
            "limitations": "Commercial API key required; not configured on this instance.",
        },
    ]


@lyrics_router.get("/capabilities")
def get_lyrics_capabilities() -> dict[str, object]:
    return {
        "localLrc": True,
        "embeddedLyrics": True,
        "providerSynced": True,
        "wordLevelSync": True,
        "translation": False,
        "offlineLocalLyrics": True,
    }


@lyrics_router.get("/resolve", response_model=LyricsResultOut | None)
async def resolve_lyrics(
    title: str = Query(..., min_length=1, max_length=255),
    artist: str = Query(..., min_length=1, max_length=255),
    album: str | None = Query(default=None, max_length=255),
    duration_sec: int | None = Query(default=None, ge=0),
    track_id: str | None = Query(default=None, max_length=128),
) -> LyricsResultOut | None:
    res = await lrclib_provider.get_lyrics(title, artist, album, duration_sec, track_id=track_id)
    return _to_out(res) if res else None


@lyrics_router.get("/search", response_model=list[LyricsResultOut])
async def search_lyrics(q: str = Query(..., min_length=1, max_length=255)) -> list[LyricsResultOut]:
    results = await lrclib_provider.search_lyrics(q)
    return [_to_out(r) for r in results]


@lyrics_router.get("/preferences", response_model=LyricsPreferencesInOut)
def get_lyrics_preferences(db: DBSession, session_pair: OptionalSession) -> LyricsPreferencesInOut:
    actor = _actor_id(session_pair)
    row = db.get(LyricsPreferenceModel, actor)
    if not row:
        return LyricsPreferencesInOut()
    return LyricsPreferencesInOut(
        preferredProvider=row.preferred_provider,
        preferredLanguage=row.preferred_language,
        preferredTranslationLanguage=row.preferred_translation_language,
        autoRetrieve=row.auto_retrieve,
        defaultDisplayMode=row.default_display_mode,
        fontSize=row.font_size,
        autoScroll=row.auto_scroll,
        wordHighlight=row.word_highlight,
        showTranslation=row.show_translation,
    )


@lyrics_router.put("/preferences", response_model=LyricsPreferencesInOut)
def update_lyrics_preferences(
    body: LyricsPreferencesInOut, db: DBSession, session_pair: OptionalSession
) -> LyricsPreferencesInOut:
    actor = _actor_id(session_pair)
    row = db.get(LyricsPreferenceModel, actor)
    if not row:
        row = LyricsPreferenceModel(actor_id=actor)
        db.add(row)
    row.preferred_provider = body.preferredProvider
    row.preferred_language = body.preferredLanguage
    row.preferred_translation_language = body.preferredTranslationLanguage
    row.auto_retrieve = body.autoRetrieve
    row.default_display_mode = body.defaultDisplayMode
    row.font_size = body.fontSize
    row.auto_scroll = body.autoScroll
    row.word_highlight = body.wordHighlight
    row.show_translation = body.showTranslation
    db.commit()
    return body


@lyrics_router.get("/timing-offset/{track_id}")
def get_timing_offset(
    track_id: str, db: DBSession, session_pair: OptionalSession
) -> dict[str, int | str]:
    actor = _actor_id(session_pair)
    row = db.scalar(
        select(LyricsTimingOffsetModel).where(
            LyricsTimingOffsetModel.actor_id == actor,
            LyricsTimingOffsetModel.track_id == track_id,
        )
    )
    return {"trackId": track_id, "offsetMs": row.offset_ms if row else 0}


@lyrics_router.put("/timing-offset")
def set_timing_offset(
    body: TimingOffsetIn, db: DBSession, session_pair: OptionalSession
) -> dict[str, int | str]:
    actor = _actor_id(session_pair)
    row = db.scalar(
        select(LyricsTimingOffsetModel).where(
            LyricsTimingOffsetModel.actor_id == actor,
            LyricsTimingOffsetModel.track_id == body.trackId,
        )
    )
    if not row:
        row = LyricsTimingOffsetModel(
            actor_id=actor, track_id=body.trackId, offset_ms=body.offsetMs
        )
        db.add(row)
    else:
        row.offset_ms = body.offsetMs
    db.commit()
    return {"trackId": body.trackId, "offsetMs": row.offset_ms}


@lyrics_router.post("/feedback")
def submit_lyrics_feedback(
    body: LyricsFeedbackIn, db: DBSession, session_pair: OptionalSession
) -> dict[str, bool]:
    actor = _actor_id(session_pair)
    db.add(
        LyricsFeedbackModel(
            actor_id=actor,
            track_id=body.trackId,
            provider_id=body.providerId,
            reason=body.reason,
            notes=body.notes,
        )
    )
    db.commit()
    return {"recorded": True}


@lyrics_router.get("/status")
def get_lyrics_status() -> dict[str, object]:
    return {"status": "ok", "activeProvider": "lrclib"}
