from datetime import datetime

from sqlalchemy import Boolean, DateTime, Float, ForeignKey, Integer, String, Text
from sqlalchemy.orm import Mapped, mapped_column

from app.database.base import Base
from app.modules.auth.models import utcnow


class DeviceCapabilityModel(Base):
    __tablename__ = "device_capabilities"

    device_id: Mapped[str] = mapped_column(
        String(64), ForeignKey("devices.id", ondelete="CASCADE"), primary_key=True
    )
    user_id: Mapped[str] = mapped_column(
        String(64), ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True
    )
    device_type: Mapped[str] = mapped_column(String(24), default="web", nullable=False)
    operating_system: Mapped[str] = mapped_column(String(64), default="Web", nullable=False)
    presence_status: Mapped[str] = mapped_column(String(16), default="online", nullable=False)
    is_authorized: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
    can_play_audio: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
    can_receive_remote_commands: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
    can_transfer_playback: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
    can_sync_library: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
    can_play_local_files: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
    supported_formats_json: Mapped[str] = mapped_column(
        Text, default='["mp3","flac","aac","ogg","opus","wav"]', nullable=False
    )
    max_audio_quality: Mapped[str] = mapped_column(String(24), default="high", nullable=False)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)


class DevicePairingTokenModel(Base):
    __tablename__ = "device_pairing_tokens"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    user_id: Mapped[str] = mapped_column(
        String(64), ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True
    )
    code_hash: Mapped[str] = mapped_column(String(128), unique=True, nullable=False, index=True)
    issuer_device_id: Mapped[str | None] = mapped_column(String(64), nullable=True)
    claimed_by_device_id: Mapped[str | None] = mapped_column(String(64), nullable=True)
    used: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    expires_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)


class SyncCursorModel(Base):
    __tablename__ = "sync_cursors"

    user_id: Mapped[str] = mapped_column(
        String(64), ForeignKey("users.id", ondelete="CASCADE"), primary_key=True
    )
    revision: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    last_synced_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)


class SyncOperationModel(Base):
    __tablename__ = "sync_operations"

    operation_id: Mapped[str] = mapped_column(String(96), primary_key=True)
    user_id: Mapped[str] = mapped_column(
        String(64), ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True
    )
    device_id: Mapped[str] = mapped_column(String(64), nullable=False, index=True)
    entity_type: Mapped[str] = mapped_column(String(40), nullable=False, index=True)
    entity_id: Mapped[str] = mapped_column(String(128), nullable=False)
    action: Mapped[str] = mapped_column(String(24), nullable=False)
    payload_json: Mapped[str] = mapped_column(Text, default="{}", nullable=False)
    base_revision: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    applied_revision: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    status: Mapped[str] = mapped_column(String(24), default="applied", nullable=False)
    client_timestamp: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)


class SyncPreferenceModel(Base):
    __tablename__ = "sync_preferences"

    user_id: Mapped[str] = mapped_column(
        String(64), ForeignKey("users.id", ondelete="CASCADE"), primary_key=True
    )
    sync_library: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
    sync_playlists: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
    sync_listening_history: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
    sync_spoken_progress: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
    sync_preferences: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
    wifi_only_sync: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    allow_remote_control: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
    local_discovery_enabled: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)


class DeletionTombstoneModel(Base):
    __tablename__ = "deletion_tombstones"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    user_id: Mapped[str] = mapped_column(
        String(64), ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True
    )
    entity_type: Mapped[str] = mapped_column(String(40), nullable=False, index=True)
    entity_id: Mapped[str] = mapped_column(String(128), nullable=False, index=True)
    revision: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    deleted_by_device_id: Mapped[str] = mapped_column(String(64), nullable=False)
    deleted_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)


class ConnectSessionModel(Base):
    __tablename__ = "connect_sessions"

    user_id: Mapped[str] = mapped_column(
        String(64), ForeignKey("users.id", ondelete="CASCADE"), primary_key=True
    )
    active_device_id: Mapped[str | None] = mapped_column(String(64), nullable=True)
    active_device_name: Mapped[str | None] = mapped_column(String(120), nullable=True)
    track_id: Mapped[str | None] = mapped_column(String(128), nullable=True)
    track_title: Mapped[str | None] = mapped_column(String(256), nullable=True)
    track_artist: Mapped[str | None] = mapped_column(String(256), nullable=True)
    position_seconds: Mapped[float] = mapped_column(Float, default=0.0, nullable=False)
    duration_seconds: Mapped[float] = mapped_column(Float, default=0.0, nullable=False)
    is_playing: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    shuffle: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    repeat_mode: Mapped[str] = mapped_column(String(16), default="off", nullable=False)
    playback_speed: Mapped[float] = mapped_column(Float, default=1.0, nullable=False)
    revision: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    last_command_id: Mapped[str | None] = mapped_column(String(96), nullable=True)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)


class HandoffRecordModel(Base):
    __tablename__ = "handoff_records"

    handoff_id: Mapped[str] = mapped_column(String(64), primary_key=True)
    user_id: Mapped[str] = mapped_column(
        String(64), ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True
    )
    from_device_id: Mapped[str] = mapped_column(String(64), nullable=False)
    to_device_id: Mapped[str] = mapped_column(String(64), nullable=False)
    status: Mapped[str] = mapped_column(String(24), default="preparing", nullable=False)
    track_id: Mapped[str | None] = mapped_column(String(128), nullable=True)
    track_title: Mapped[str | None] = mapped_column(String(256), nullable=True)
    track_artist: Mapped[str | None] = mapped_column(String(256), nullable=True)
    position_seconds: Mapped[float] = mapped_column(Float, default=0.0, nullable=False)
    was_playing: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    error_message: Mapped[str | None] = mapped_column(String(256), nullable=True)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)
