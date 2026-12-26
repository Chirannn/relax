import json
from typing import Annotated

from fastapi import APIRouter, Depends, Query
from pydantic import BaseModel, Field
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.database.session import get_db
from app.modules.auth.dependencies import get_optional_session
from app.modules.auth.models import UserModel, UserSessionModel
from app.modules.recommendations.models import RecommendationFeedbackModel
from app.modules.recommendations.service import (
    collaborative_status,
    get_collaborative_cooccurrence,
    get_or_create_taste_profile,
    record_behavior_event,
)

recommendations_router = APIRouter(prefix="/recommendations", tags=["recommendations"])
DBSession = Annotated[Session, Depends(get_db)]
OptionalSession = Annotated[tuple[UserModel, UserSessionModel] | None, Depends(get_optional_session)]


def _actor_id(session_pair: tuple[UserModel, UserSessionModel] | None) -> str:
    return session_pair[0].id if session_pair else "local-user"


class BehaviorEventIn(BaseModel):
    eventId: str = Field(..., min_length=1, max_length=128)
    trackId: str = Field(..., min_length=1, max_length=128)
    artistNames: list[str] = Field(default_factory=list)
    genres: list[str] = Field(default_factory=list)
    language: str | None = None
    eventType: str = Field(..., min_length=1, max_length=64)
    listenedMs: int = Field(default=0, ge=0)
    durationMs: int = Field(default=0, ge=0)
    isErrorInterruption: bool = False


class TasteProfileOut(BaseModel):
    artistAffinities: dict[str, float]
    genreAffinities: dict[str, float]
    languageAffinities: dict[str, float]
    dislikedTrackIds: list[str]
    blockedArtistNames: list[str]
    personalizationEnabled: bool
    explorationMode: str
    totalEventsProcessed: int


class TasteProfilePrefsIn(BaseModel):
    personalizationEnabled: bool = True
    explorationMode: str = Field(
        default="balanced", pattern="^(familiar|balanced|explore_more|discover_new)$"
    )


class RecommendationFeedbackIn(BaseModel):
    trackId: str | None = None
    artistName: str | None = None
    feedbackType: str = Field(..., min_length=1, max_length=64)


def _serialize_profile(row) -> TasteProfileOut:  # type: ignore[no-untyped-def]
    return TasteProfileOut(
        artistAffinities=json.loads(row.artist_affinities_json),
        genreAffinities=json.loads(row.genre_affinities_json),
        languageAffinities=json.loads(row.language_affinities_json),
        dislikedTrackIds=json.loads(row.disliked_track_ids_json),
        blockedArtistNames=json.loads(row.blocked_artists_json),
        personalizationEnabled=row.personalization_enabled,
        explorationMode=row.exploration_mode,
        totalEventsProcessed=row.total_events_processed,
    )


@recommendations_router.post("/events")
def post_behavior_event(
    body: BehaviorEventIn, db: DBSession, session_pair: OptionalSession
) -> dict[str, object]:
    actor = _actor_id(session_pair)
    recorded, profile = record_behavior_event(
        db=db,
        actor_id=actor,
        event_id=body.eventId,
        track_id=body.trackId,
        artist_names=body.artistNames,
        genres=body.genres,
        language=body.language,
        event_type=body.eventType,
        listened_ms=body.listenedMs,
        duration_ms=body.durationMs,
        is_error_interruption=body.isErrorInterruption,
    )
    return {"recorded": recorded, "totalEventsProcessed": profile.total_events_processed}


@recommendations_router.get("/taste-profile", response_model=TasteProfileOut)
def get_taste_profile(db: DBSession, session_pair: OptionalSession) -> TasteProfileOut:
    row = get_or_create_taste_profile(db, _actor_id(session_pair))
    return _serialize_profile(row)


@recommendations_router.put("/preferences", response_model=TasteProfileOut)
def update_recommendation_preferences(
    body: TasteProfilePrefsIn, db: DBSession, session_pair: OptionalSession
) -> TasteProfileOut:
    row = get_or_create_taste_profile(db, _actor_id(session_pair))
    row.personalization_enabled = body.personalizationEnabled
    row.exploration_mode = body.explorationMode
    db.commit()
    db.refresh(row)
    return _serialize_profile(row)


@recommendations_router.post("/taste-profile/reset", response_model=TasteProfileOut)
def reset_taste_profile(db: DBSession, session_pair: OptionalSession) -> TasteProfileOut:
    row = get_or_create_taste_profile(db, _actor_id(session_pair))
    row.artist_affinities_json = "{}"
    row.genre_affinities_json = "{}"
    row.language_affinities_json = "{}"
    row.disliked_track_ids_json = "[]"
    row.blocked_artists_json = "[]"
    row.total_events_processed = 0
    db.commit()
    db.refresh(row)
    return _serialize_profile(row)


@recommendations_router.post("/feedback", response_model=TasteProfileOut)
def submit_recommendation_feedback(
    body: RecommendationFeedbackIn, db: DBSession, session_pair: OptionalSession
) -> TasteProfileOut:
    actor = _actor_id(session_pair)
    row = get_or_create_taste_profile(db, actor)

    if body.trackId and body.feedbackType in ("not_interested", "hide_track", "dislike"):
        disliked: list[str] = json.loads(row.disliked_track_ids_json)
        if body.trackId not in disliked:
            disliked.append(body.trackId)
            row.disliked_track_ids_json = json.dumps(disliked)

    if body.artistName and body.feedbackType == "hide_artist":
        blocked: list[str] = json.loads(row.blocked_artists_json)
        if body.artistName not in blocked:
            blocked.append(body.artistName)
            row.blocked_artists_json = json.dumps(blocked)

    existing_fb = db.scalar(
        select(RecommendationFeedbackModel).where(
            RecommendationFeedbackModel.actor_id == actor,
            RecommendationFeedbackModel.track_id == body.trackId,
            RecommendationFeedbackModel.feedback_type == body.feedbackType,
        )
    )
    if not existing_fb:
        db.add(
            RecommendationFeedbackModel(
                actor_id=actor,
                track_id=body.trackId,
                artist_name=body.artistName,
                feedback_type=body.feedbackType,
            )
        )
    db.commit()
    db.refresh(row)
    return _serialize_profile(row)


@recommendations_router.get("/similar/{track_id}")
def get_similar_signals(
    track_id: str, db: DBSession, limit: int = Query(default=10, ge=1, le=50)
) -> dict[str, object]:
    co = get_collaborative_cooccurrence(db, track_id, limit=limit)
    return {
        "trackId": track_id,
        "collaborativeScores": co,
        "status": collaborative_status(db),
    }


@recommendations_router.get("/status")
def get_recommendation_status(db: DBSession) -> dict[str, object]:
    collab = collaborative_status(db)
    return {
        "status": "ok",
        "modelVersion": "1.0.0-hybrid-baseline",
        **collab,
    }
