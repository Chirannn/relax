from datetime import UTC, datetime

from sqlalchemy import Boolean, DateTime, Integer, String, Text
from sqlalchemy.orm import Mapped, mapped_column

from app.database.base import Base


def utcnow() -> datetime:
    return datetime.now(UTC)


class DiscoveryPreferencesModel(Base):
    __tablename__ = "discovery_preferences"

    id: Mapped[str] = mapped_column(String(64), primary_key=True, default="default")
    preferred_languages_json: Mapped[str] = mapped_column(Text, default="[]", nullable=False)
    preferred_regions_json: Mapped[str] = mapped_column(Text, default="[]", nullable=False)
    preferred_genres_json: Mapped[str] = mapped_column(Text, default="[]", nullable=False)
    allow_explicit: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
    indie_discovery: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
    local_discovery: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)


class DiscoveryFeedbackModel(Base):
    __tablename__ = "discovery_feedback"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    track_id: Mapped[str | None] = mapped_column(String(128), nullable=True, index=True)
    artist_id: Mapped[str | None] = mapped_column(String(128), nullable=True, index=True)
    feedback_type: Mapped[str] = mapped_column(String(32), nullable=False, index=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)


class RadioSessionModel(Base):
    __tablename__ = "radio_sessions"

    id: Mapped[str] = mapped_column(String(64), primary_key=True)
    seed_type: Mapped[str] = mapped_column(String(32), nullable=False)
    seed_value: Mapped[str] = mapped_column(String(128), nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)
