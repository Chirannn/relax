from datetime import UTC, datetime

from sqlalchemy import Boolean, DateTime, Integer, String, Text, UniqueConstraint
from sqlalchemy.orm import Mapped, mapped_column

from app.database.base import Base


def utcnow() -> datetime:
    return datetime.now(UTC)


class LyricsPreferenceModel(Base):
    __tablename__ = "lyrics_preferences"

    actor_id: Mapped[str] = mapped_column(String(64), primary_key=True)
    preferred_provider: Mapped[str] = mapped_column(String(64), default="lrclib", nullable=False)
    preferred_language: Mapped[str] = mapped_column(String(32), default="en", nullable=False)
    preferred_translation_language: Mapped[str] = mapped_column(
        String(32), default="en", nullable=False
    )
    auto_retrieve: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
    default_display_mode: Mapped[str] = mapped_column(String(32), default="standard", nullable=False)
    font_size: Mapped[str] = mapped_column(String(16), default="md", nullable=False)
    auto_scroll: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
    word_highlight: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
    show_translation: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=utcnow, onupdate=utcnow
    )


class LyricsTimingOffsetModel(Base):
    __tablename__ = "lyrics_timing_offsets"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    actor_id: Mapped[str] = mapped_column(String(64), nullable=False, index=True)
    track_id: Mapped[str] = mapped_column(String(128), nullable=False, index=True)
    offset_ms: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=utcnow, onupdate=utcnow
    )

    __table_args__ = (UniqueConstraint("actor_id", "track_id", name="uq_lyrics_offset_actor_track"),)


class LyricsFeedbackModel(Base):
    __tablename__ = "lyrics_feedback"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    actor_id: Mapped[str] = mapped_column(String(64), nullable=False, index=True)
    track_id: Mapped[str] = mapped_column(String(128), nullable=False, index=True)
    provider_id: Mapped[str] = mapped_column(String(64), nullable=False)
    reason: Mapped[str] = mapped_column(String(64), nullable=False)
    notes: Mapped[str | None] = mapped_column(Text, nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)
