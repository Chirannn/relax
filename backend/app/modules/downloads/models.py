from datetime import UTC, datetime

from sqlalchemy import Boolean, DateTime, Integer, String, UniqueConstraint
from sqlalchemy.orm import Mapped, mapped_column

from app.database.base import Base


def utcnow() -> datetime:
    return datetime.now(UTC)


class DownloadManifestModel(Base):
    __tablename__ = "download_manifests"

    id: Mapped[str] = mapped_column(String(64), primary_key=True)
    actor_id: Mapped[str] = mapped_column(String(64), nullable=False, index=True)
    content_id: Mapped[str] = mapped_column(String(128), nullable=False, index=True)
    category: Mapped[str] = mapped_column(String(32), nullable=False)
    title: Mapped[str] = mapped_column(String(255), nullable=False)
    provider_id: Mapped[str] = mapped_column(String(64), nullable=False)
    quality: Mapped[str] = mapped_column(String(32), default="high", nullable=False)
    byte_size: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    sha256: Mapped[str | None] = mapped_column(String(128), nullable=True)
    status: Mapped[str] = mapped_column(String(32), default="completed", nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)

    __table_args__ = (
        UniqueConstraint("actor_id", "content_id", "quality", name="uq_download_actor_content_q"),
    )


class DownloadPreferenceModel(Base):
    __tablename__ = "download_preferences"

    actor_id: Mapped[str] = mapped_column(String(64), primary_key=True)
    offline_mode: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    wifi_only: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
    max_concurrent: Mapped[int] = mapped_column(Integer, default=2, nullable=False)
    storage_budget_mb: Mapped[int] = mapped_column(Integer, default=2048, nullable=False)
    music_quality: Mapped[str] = mapped_column(String(32), default="high", nullable=False)
    podcast_quality: Mapped[str] = mapped_column(String(32), default="normal", nullable=False)
    audiobook_quality: Mapped[str] = mapped_column(String(32), default="normal", nullable=False)
    smart_downloads_enabled: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=utcnow, onupdate=utcnow
    )
