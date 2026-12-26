from datetime import UTC, datetime

from sqlalchemy import Boolean, DateTime, Integer, String, Text, UniqueConstraint
from sqlalchemy.orm import Mapped, mapped_column

from app.database.base import Base


def utcnow() -> datetime:
    return datetime.now(UTC)


class UserTasteProfileModel(Base):
    __tablename__ = "user_taste_profiles"

    actor_id: Mapped[str] = mapped_column(String(64), primary_key=True)
    artist_affinities_json: Mapped[str] = mapped_column(Text, default="{}", nullable=False)
    genre_affinities_json: Mapped[str] = mapped_column(Text, default="{}", nullable=False)
    language_affinities_json: Mapped[str] = mapped_column(Text, default="{}", nullable=False)
    disliked_track_ids_json: Mapped[str] = mapped_column(Text, default="[]", nullable=False)
    blocked_artists_json: Mapped[str] = mapped_column(Text, default="[]", nullable=False)
    personalization_enabled: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
    exploration_mode: Mapped[str] = mapped_column(String(32), default="balanced", nullable=False)
    total_events_processed: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=utcnow, onupdate=utcnow
    )


class ListeningBehaviorEventModel(Base):
    __tablename__ = "listening_behavior_events"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    event_id: Mapped[str] = mapped_column(String(128), unique=True, nullable=False, index=True)
    actor_id: Mapped[str] = mapped_column(String(64), nullable=False, index=True)
    track_id: Mapped[str] = mapped_column(String(128), nullable=False, index=True)
    artist_names_json: Mapped[str] = mapped_column(Text, default="[]", nullable=False)
    genres_json: Mapped[str] = mapped_column(Text, default="[]", nullable=False)
    language: Mapped[str | None] = mapped_column(String(32), nullable=True)
    event_type: Mapped[str] = mapped_column(String(64), nullable=False)
    listened_ms: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    duration_ms: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)


class RecommendationFeedbackModel(Base):
    __tablename__ = "recommendation_feedback"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    actor_id: Mapped[str] = mapped_column(String(64), nullable=False, index=True)
    track_id: Mapped[str | None] = mapped_column(String(128), nullable=True)
    artist_name: Mapped[str | None] = mapped_column(String(255), nullable=True)
    feedback_type: Mapped[str] = mapped_column(String(64), nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)

    __table_args__ = (
        UniqueConstraint("actor_id", "track_id", "feedback_type", name="uq_rec_feedback_actor_track"),
    )


class RecommendationModelVersionModel(Base):
    __tablename__ = "recommendation_model_versions"

    version: Mapped[str] = mapped_column(String(32), primary_key=True)
    stage: Mapped[str] = mapped_column(String(32), default="stage_a_hybrid_baseline", nullable=False)
    is_active: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
    notes: Mapped[str | None] = mapped_column(Text, nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)
