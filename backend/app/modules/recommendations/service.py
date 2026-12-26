import json
from collections import Counter

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.modules.auth.models import UserPrivacySettingsModel
from app.modules.recommendations.models import (
    ListeningBehaviorEventModel,
    UserTasteProfileModel,
)

COLLABORATIVE_MIN_ACTORS = 5


def get_or_create_taste_profile(db: Session, actor_id: str) -> UserTasteProfileModel:
    row = db.get(UserTasteProfileModel, actor_id)
    if not row:
        row = UserTasteProfileModel(actor_id=actor_id)
        db.add(row)
        db.commit()
        db.refresh(row)
    return row


def is_history_recording_allowed(db: Session, actor_id: str) -> bool:
    if actor_id == "local-user":
        return True
    priv = db.get(UserPrivacySettingsModel, actor_id)
    return True if priv is None else bool(priv.record_listening_history)


def record_behavior_event(
    db: Session,
    actor_id: str,
    event_id: str,
    track_id: str,
    artist_names: list[str],
    genres: list[str],
    language: str | None,
    event_type: str,
    listened_ms: int,
    duration_ms: int,
    is_error_interruption: bool,
) -> tuple[bool, UserTasteProfileModel]:
    profile = get_or_create_taste_profile(db, actor_id)
    if not profile.personalization_enabled or not is_history_recording_allowed(db, actor_id):
        return False, profile
    if is_error_interruption:
        return False, profile

    existing = db.scalar(
        select(ListeningBehaviorEventModel).where(ListeningBehaviorEventModel.event_id == event_id)
    )
    if existing:
        return False, profile

    db.add(
        ListeningBehaviorEventModel(
            event_id=event_id,
            actor_id=actor_id,
            track_id=track_id,
            artist_names_json=json.dumps(artist_names),
            genres_json=json.dumps(genres),
            language=language,
            event_type=event_type,
            listened_ms=listened_ms,
            duration_ms=duration_ms,
        )
    )

    delta = 0.0
    if event_type in ("TRACK_COMPLETED", "TRACK_REPLAYED"):
        delta = 0.3
    elif event_type in ("TRACK_LIKED", "ARTIST_FOLLOWED", "ALBUM_SAVED", "PLAYLIST_TRACK_ADDED"):
        delta = 0.45
    elif event_type == "RECOMMENDATION_DISMISSED":
        delta = -0.3
    elif event_type == "TRACK_SKIPPED" and listened_ms >= 5000:
        pct = listened_ms / duration_ms if duration_ms > 0 else 0
        if pct < 0.25:
            delta = -0.1

    if delta != 0.0:
        artists: dict[str, float] = json.loads(profile.artist_affinities_json)
        genres_map: dict[str, float] = json.loads(profile.genre_affinities_json)
        langs: dict[str, float] = json.loads(profile.language_affinities_json)

        for a in artist_names:
            if a.strip():
                artists[a] = max(0.0, min(10.0, artists.get(a, 0.0) + delta))
        for g in genres:
            if g.strip():
                genres_map[g] = max(0.0, min(10.0, genres_map.get(g, 0.0) + delta))
        if language and language.strip():
            langs[language] = max(0.0, min(10.0, langs.get(language, 0.0) + delta))

        profile.artist_affinities_json = json.dumps(artists)
        profile.genre_affinities_json = json.dumps(genres_map)
        profile.language_affinities_json = json.dumps(langs)

    profile.total_events_processed += 1
    db.commit()
    db.refresh(profile)
    return True, profile


def collaborative_status(db: Session) -> dict[str, object]:
    distinct_actors = (
        db.scalar(select(func.count(func.distinct(ListeningBehaviorEventModel.actor_id)))) or 0
    )
    active = distinct_actors >= COLLABORATIVE_MIN_ACTORS
    return {
        "collaborativeActive": active,
        "distinctActors": distinct_actors,
        "minimumRequiredActors": COLLABORATIVE_MIN_ACTORS,
        "mode": "hybrid_collaborative" if active else "content_and_behavioral_baseline",
    }


def get_collaborative_cooccurrence(db: Session, track_id: str, limit: int = 10) -> dict[str, float]:
    status = collaborative_status(db)
    if not status["collaborativeActive"]:
        return {}
    actors = list(
        db.scalars(
            select(ListeningBehaviorEventModel.actor_id)
            .where(ListeningBehaviorEventModel.track_id == track_id)
            .distinct()
        ).all()
    )
    if not actors:
        return {}
    co_tracks = list(
        db.scalars(
            select(ListeningBehaviorEventModel.track_id).where(
                ListeningBehaviorEventModel.actor_id.in_(actors),
                ListeningBehaviorEventModel.track_id != track_id,
            )
        ).all()
    )
    counts = Counter(co_tracks)
    if not counts:
        return {}
    max_c = max(counts.values())
    return {tid: round(cnt / max_c, 3) for tid, cnt in counts.most_common(limit)}
