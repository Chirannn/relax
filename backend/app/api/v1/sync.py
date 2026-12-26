import json
import secrets
import uuid
from datetime import UTC, datetime, timedelta
from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, Query, WebSocket, WebSocketDisconnect
from pydantic import BaseModel, Field
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.database.session import SessionLocal, get_db
from app.modules.auth.dependencies import get_current_session
from app.modules.auth.models import DeviceModel, UserModel, UserSessionModel, utcnow
from app.modules.library.models import (
    FollowedArtistModel,
    LikedTrackModel,
    PlaylistModel,
    SavedAlbumModel,
)
from app.modules.security.service import hash_token
from app.modules.sync.models import (
    ConnectSessionModel,
    DeletionTombstoneModel,
    DeviceCapabilityModel,
    DevicePairingTokenModel,
    HandoffRecordModel,
    SyncCursorModel,
    SyncOperationModel,
    SyncPreferenceModel,
)
from app.modules.sync.realtime import connect_ws_manager

sync_router = APIRouter(prefix="/sync", tags=["sync"])
connect_router = APIRouter(prefix="/connect", tags=["connect"])

DBSession = Annotated[Session, Depends(get_db)]
CurrentSession = Annotated[tuple[UserModel, UserSessionModel], Depends(get_current_session)]

PAIRING_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"


def _get_or_create_cursor(db: Session, user_id: str) -> SyncCursorModel:
    cursor = db.get(SyncCursorModel, user_id)
    if not cursor:
        cursor = SyncCursorModel(user_id=user_id, revision=0)
        db.add(cursor)
        db.flush()
    return cursor


def _get_or_create_prefs(db: Session, user_id: str) -> SyncPreferenceModel:
    prefs = db.get(SyncPreferenceModel, user_id)
    if not prefs:
        prefs = SyncPreferenceModel(user_id=user_id)
        db.add(prefs)
        db.flush()
    return prefs


def _get_or_create_connect_session(db: Session, user_id: str) -> ConnectSessionModel:
    session_row = db.get(ConnectSessionModel, user_id)
    if not session_row:
        session_row = ConnectSessionModel(user_id=user_id)
        db.add(session_row)
        db.flush()
    return session_row


def _serialize_prefs(prefs: SyncPreferenceModel) -> dict[str, bool]:
    return {
        "syncLibrary": prefs.sync_library,
        "syncPlaylists": prefs.sync_playlists,
        "syncListeningHistory": prefs.sync_listening_history,
        "syncSpokenProgress": prefs.sync_spoken_progress,
        "syncPreferences": prefs.sync_preferences,
        "wifiOnlySync": prefs.wifi_only_sync,
        "allowRemoteControl": prefs.allow_remote_control,
        "localDiscoveryEnabled": prefs.local_discovery_enabled,
    }


def _serialize_device(
    device: DeviceModel,
    cap: DeviceCapabilityModel | None,
    active_device_id: str | None,
    current_session_id: str | None,
) -> dict[str, object]:
    formats = ["mp3", "flac", "aac", "ogg", "opus", "wav"]
    if cap and cap.supported_formats_json:
        try:
            parsed = json.loads(cap.supported_formats_json)
            if isinstance(parsed, list):
                formats = [str(f) for f in parsed]
        except json.JSONDecodeError:
            pass

    return {
        "id": device.id,
        "userId": device.user_id,
        "deviceName": device.name,
        "deviceType": cap.device_type if cap else device.platform,
        "operatingSystem": cap.operating_system if cap else device.platform,
        "appVersion": device.app_version,
        "presenceStatus": cap.presence_status if cap else "online",
        "isAuthorized": cap.is_authorized if cap else True,
        "isCurrentDevice": bool(current_session_id and device.session_id == current_session_id),
        "isActivePlaybackDevice": active_device_id == device.id,
        "capabilities": {
            "canPlayAudio": cap.can_play_audio if cap else True,
            "canReceiveRemoteCommands": cap.can_receive_remote_commands if cap else True,
            "canTransferPlayback": cap.can_transfer_playback if cap else True,
            "canSyncLibrary": cap.can_sync_library if cap else True,
            "canPlayLocalFiles": cap.can_play_local_files if cap else True,
            "supportedFormats": formats,
            "maxAudioQuality": cap.max_audio_quality if cap else "high",
        },
        "lastConnectedAt": device.last_active_at.isoformat(),
        "registeredAt": device.created_at.isoformat(),
    }


def _serialize_session(row: ConnectSessionModel) -> dict[str, object]:
    return {
        "activeDeviceId": row.active_device_id,
        "activeDeviceName": row.active_device_name,
        "trackId": row.track_id,
        "trackTitle": row.track_title,
        "trackArtist": row.track_artist,
        "positionSeconds": row.position_seconds,
        "durationSeconds": row.duration_seconds,
        "isPlaying": row.is_playing,
        "shuffle": row.shuffle,
        "repeatMode": row.repeat_mode,
        "playbackSpeed": row.playback_speed,
        "revision": row.revision,
        "updatedAt": row.updated_at.isoformat(),
    }


class SyncOperationIn(BaseModel):
    operationId: str = Field(min_length=4, max_length=96)
    deviceId: str = Field(min_length=1, max_length=64)
    entityType: str = Field(min_length=2, max_length=40)
    entityId: str = Field(min_length=1, max_length=128)
    action: str = Field(pattern="^(upsert|delete|reorder|merge)$")
    payload: dict[str, object] = Field(default_factory=dict)
    baseRevision: int = Field(default=0, ge=0)
    clientTimestamp: int = Field(default=0, ge=0)


class SyncOperationsBatchIn(BaseModel):
    operations: list[SyncOperationIn] = Field(default_factory=list)


class SyncPreferencesUpdateIn(BaseModel):
    syncLibrary: bool | None = None
    syncPlaylists: bool | None = None
    syncListeningHistory: bool | None = None
    syncSpokenProgress: bool | None = None
    syncPreferences: bool | None = None
    wifiOnlySync: bool | None = None
    allowRemoteControl: bool | None = None
    localDiscoveryEnabled: bool | None = None


class DeviceRegisterIn(BaseModel):
    deviceId: str | None = Field(default=None, max_length=64)
    deviceName: str = Field(min_length=1, max_length=120)
    deviceType: str = Field(default="web", pattern="^(web|windows|linux|macos|android|ios)$")
    operatingSystem: str = Field(default="Web", min_length=1, max_length=64)
    appVersion: str = Field(default="0.1.0", min_length=1, max_length=32)
    canPlayAudio: bool = True
    canReceiveRemoteCommands: bool = True
    canTransferPlayback: bool = True
    canSyncLibrary: bool = True
    canPlayLocalFiles: bool = True
    supportedFormats: list[str] = Field(
        default_factory=lambda: ["mp3", "flac", "aac", "ogg", "opus", "wav"]
    )
    maxAudioQuality: str = "high"


class DevicePatchIn(BaseModel):
    deviceName: str | None = Field(default=None, min_length=1, max_length=120)
    presenceStatus: str | None = Field(default=None, pattern="^(online|away|offline)$")


class PairingCreateIn(BaseModel):
    issuerDeviceId: str | None = Field(default=None, max_length=64)


class PairingClaimIn(BaseModel):
    code: str = Field(min_length=4, max_length=16)
    deviceName: str = Field(min_length=1, max_length=120)
    deviceType: str = Field(default="web", pattern="^(web|windows|linux|macos|android|ios)$")
    operatingSystem: str = Field(default="Web", min_length=1, max_length=64)


class ConnectSessionUpdateIn(BaseModel):
    activeDeviceId: str | None = None
    trackId: str | None = None
    trackTitle: str | None = None
    trackArtist: str | None = None
    positionSeconds: float | None = Field(default=None, ge=0.0)
    durationSeconds: float | None = Field(default=None, ge=0.0)
    isPlaying: bool | None = None
    shuffle: bool | None = None
    repeatMode: str | None = Field(default=None, pattern="^(off|all|one)$")
    playbackSpeed: float | None = Field(default=None, ge=0.5, le=3.0)


class RemoteCommandIn(BaseModel):
    commandId: str = Field(min_length=4, max_length=96)
    targetDeviceId: str = Field(min_length=1, max_length=64)
    senderDeviceId: str = Field(min_length=1, max_length=64)
    command: str = Field(
        pattern="^(play|pause|toggle|seek|next|previous|set_shuffle|set_repeat|set_speed|set_queue|play_track)$"
    )
    positionSeconds: float | None = Field(default=None, ge=0.0)
    shuffle: bool | None = None
    repeatMode: str | None = Field(default=None, pattern="^(off|all|one)$")
    playbackSpeed: float | None = Field(default=None, ge=0.5, le=3.0)
    trackId: str | None = None
    trackTitle: str | None = None
    trackArtist: str | None = None


class HandoffRequestIn(BaseModel):
    fromDeviceId: str = Field(min_length=1, max_length=64)
    toDeviceId: str = Field(min_length=1, max_length=64)
    trackId: str | None = None
    trackTitle: str | None = None
    trackArtist: str | None = None
    positionSeconds: float = Field(default=0.0, ge=0.0)
    wasPlaying: bool = True
    confirmImmediate: bool = True


@sync_router.get("/status")
def get_sync_status(
    current: CurrentSession,
    db: DBSession,
    deviceId: str = Query(default="web-local"),
) -> dict[str, object]:
    user, _ = current
    cursor = _get_or_create_cursor(db, user.id)
    db.commit()
    return {
        "accountId": user.id,
        "currentDeviceId": deviceId,
        "revision": cursor.revision,
        "pendingOperations": 0,
        "failedOperations": 0,
        "lastSyncedAt": cursor.last_synced_at.isoformat() if cursor.last_synced_at else None,
        "isOnline": True,
        "isSyncing": False,
        "conflictsResolved": 0,
    }


@sync_router.get("/preferences")
def get_sync_preferences(current: CurrentSession, db: DBSession) -> dict[str, bool]:
    user, _ = current
    prefs = _get_or_create_prefs(db, user.id)
    db.commit()
    return _serialize_prefs(prefs)


@sync_router.patch("/preferences")
def update_sync_preferences(
    body: SyncPreferencesUpdateIn,
    current: CurrentSession,
    db: DBSession,
) -> dict[str, bool]:
    user, _ = current
    prefs = _get_or_create_prefs(db, user.id)
    if body.syncLibrary is not None:
        prefs.sync_library = body.syncLibrary
    if body.syncPlaylists is not None:
        prefs.sync_playlists = body.syncPlaylists
    if body.syncListeningHistory is not None:
        prefs.sync_listening_history = body.syncListeningHistory
    if body.syncSpokenProgress is not None:
        prefs.sync_spoken_progress = body.syncSpokenProgress
    if body.syncPreferences is not None:
        prefs.sync_preferences = body.syncPreferences
    if body.wifiOnlySync is not None:
        prefs.wifi_only_sync = body.wifiOnlySync
    if body.allowRemoteControl is not None:
        prefs.allow_remote_control = body.allowRemoteControl
    if body.localDiscoveryEnabled is not None:
        prefs.local_discovery_enabled = body.localDiscoveryEnabled
    prefs.updated_at = utcnow()
    db.commit()
    return _serialize_prefs(prefs)


@sync_router.get("/tombstones")
def list_tombstones(
    current: CurrentSession,
    db: DBSession,
    sinceRevision: int = Query(default=0, ge=0),
) -> list[dict[str, object]]:
    user, _ = current
    rows = db.scalars(
        select(DeletionTombstoneModel)
        .where(
            DeletionTombstoneModel.user_id == user.id,
            DeletionTombstoneModel.revision > sinceRevision,
        )
        .order_by(DeletionTombstoneModel.revision.asc())
    ).all()
    return [
        {
            "entityType": r.entity_type,
            "entityId": r.entity_id,
            "deletedAt": r.deleted_at.isoformat(),
            "revision": r.revision,
            "deletedByDeviceId": r.deleted_by_device_id,
        }
        for r in rows
    ]


@sync_router.get("/snapshot")
def get_sync_snapshot(
    current: CurrentSession,
    db: DBSession,
    sinceRevision: int = Query(default=0, ge=0),
) -> dict[str, object]:
    user, _ = current
    cursor = _get_or_create_cursor(db, user.id)
    prefs = _get_or_create_prefs(db, user.id)
    liked_ids = [r.track_id for r in db.scalars(select(LikedTrackModel)).all()]
    album_ids = [r.album_id for r in db.scalars(select(SavedAlbumModel)).all()]
    artist_ids = [r.artist_id for r in db.scalars(select(FollowedArtistModel)).all()]
    playlists = [
        {
            "id": p.id,
            "title": p.title,
            "revision": p.revision,
            "visibility": p.visibility,
        }
        for p in db.scalars(select(PlaylistModel)).all()
    ]
    tombstones = list_tombstones(current=current, db=db, sinceRevision=sinceRevision)
    db.commit()
    return {
        "revision": cursor.revision,
        "lastSyncedAt": cursor.last_synced_at.isoformat() if cursor.last_synced_at else None,
        "preferences": _serialize_prefs(prefs),
        "likedTrackIds": liked_ids,
        "savedAlbumIds": album_ids,
        "followedArtistIds": artist_ids,
        "playlists": playlists,
        "tombstones": tombstones,
    }


@sync_router.post("/operations")
def apply_sync_operations(
    body: SyncOperationsBatchIn,
    current: CurrentSession,
    db: DBSession,
) -> dict[str, object]:
    user, _ = current
    cursor = _get_or_create_cursor(db, user.id)
    applied_ids: list[str] = []
    conflicts: list[dict[str, object]] = []

    for op in body.operations:
        existing = db.get(SyncOperationModel, op.operationId)
        if existing and existing.user_id == user.id:
            applied_ids.append(op.operationId)
            continue

        cursor.revision += 1
        row = SyncOperationModel(
            operation_id=op.operationId,
            user_id=user.id,
            device_id=op.deviceId,
            entity_type=op.entityType,
            entity_id=op.entityId,
            action=op.action,
            payload_json=json.dumps(op.payload),
            base_revision=op.baseRevision,
            applied_revision=cursor.revision,
            status="applied",
            client_timestamp=op.clientTimestamp,
        )
        db.add(row)

        if op.action == "delete":
            db.add(
                DeletionTombstoneModel(
                    user_id=user.id,
                    entity_type=op.entityType,
                    entity_id=op.entityId,
                    revision=cursor.revision,
                    deleted_by_device_id=op.deviceId,
                )
            )
        elif op.baseRevision < cursor.revision - 1 and op.entityType in (
            "podcast_progress",
            "audiobook_progress",
        ):
            conflicts.append(
                {
                    "conflictId": f"conf_{op.operationId}",
                    "entityType": op.entityType,
                    "entityId": op.entityId,
                    "strategy": "max_progress",
                    "resolutionSummary": "Resolved concurrent progress update",
                    "resolvedAt": int(datetime.now(UTC).timestamp() * 1000),
                }
            )

        applied_ids.append(op.operationId)

    cursor.last_synced_at = utcnow()
    cursor.updated_at = utcnow()
    db.commit()
    return {
        "revision": cursor.revision,
        "appliedOperationIds": applied_ids,
        "conflicts": conflicts,
        "lastSyncedAt": cursor.last_synced_at.isoformat(),
    }


@connect_router.get("/devices")
def list_connect_devices(current: CurrentSession, db: DBSession) -> list[dict[str, object]]:
    user, session = current
    connect_session = _get_or_create_connect_session(db, user.id)
    devices = db.scalars(
        select(DeviceModel)
        .where(DeviceModel.user_id == user.id)
        .order_by(DeviceModel.last_active_at.desc())
    ).all()
    caps = {
        c.device_id: c
        for c in db.scalars(
            select(DeviceCapabilityModel).where(DeviceCapabilityModel.user_id == user.id)
        ).all()
    }
    db.commit()
    return [
        _serialize_device(d, caps.get(d.id), connect_session.active_device_id, session.id)
        for d in devices
    ]


@connect_router.post("/devices/register")
async def register_connect_device(
    body: DeviceRegisterIn,
    current: CurrentSession,
    db: DBSession,
) -> dict[str, object]:
    user, session = current
    device_id = body.deviceId or f"dev_{uuid.uuid4().hex[:12]}"
    device = db.get(DeviceModel, device_id)
    if device and device.user_id != user.id:
        raise HTTPException(status_code=403, detail="Device belongs to another account")

    if not device:
        device = DeviceModel(
            id=device_id,
            user_id=user.id,
            name=body.deviceName,
            platform=body.deviceType,
            app_version=body.appVersion,
            session_id=session.id,
        )
        db.add(device)
    else:
        device.name = body.deviceName
        device.platform = body.deviceType
        device.app_version = body.appVersion
        device.session_id = session.id
        device.last_active_at = utcnow()

    cap = db.get(DeviceCapabilityModel, device_id)
    if not cap:
        cap = DeviceCapabilityModel(
            device_id=device_id,
            user_id=user.id,
        )
        db.add(cap)
    cap.device_type = body.deviceType
    cap.operating_system = body.operatingSystem
    cap.presence_status = "online"
    cap.is_authorized = True
    cap.can_play_audio = body.canPlayAudio
    cap.can_receive_remote_commands = body.canReceiveRemoteCommands
    cap.can_transfer_playback = body.canTransferPlayback
    cap.can_sync_library = body.canSyncLibrary
    cap.can_play_local_files = body.canPlayLocalFiles
    cap.supported_formats_json = json.dumps(body.supportedFormats)
    cap.max_audio_quality = body.maxAudioQuality
    cap.updated_at = utcnow()

    connect_session = _get_or_create_connect_session(db, user.id)
    if not connect_session.active_device_id:
        connect_session.active_device_id = device_id
        connect_session.active_device_name = body.deviceName
        connect_session.updated_at = utcnow()

    db.commit()
    payload = _serialize_device(device, cap, connect_session.active_device_id, session.id)
    await connect_ws_manager.broadcast_user(
        user.id, {"type": "device_registered", "device": payload}
    )
    return payload


@connect_router.patch("/devices/{device_id}")
def update_connect_device(
    device_id: str,
    body: DevicePatchIn,
    current: CurrentSession,
    db: DBSession,
) -> dict[str, object]:
    user, session = current
    device = db.get(DeviceModel, device_id)
    if not device or device.user_id != user.id:
        raise HTTPException(status_code=404, detail="Device not found")
    cap = db.get(DeviceCapabilityModel, device_id)
    if body.deviceName is not None:
        device.name = body.deviceName
    if body.presenceStatus is not None and cap:
        cap.presence_status = body.presenceStatus
        cap.updated_at = utcnow()
    device.last_active_at = utcnow()
    connect_session = _get_or_create_connect_session(db, user.id)
    if connect_session.active_device_id == device_id and body.deviceName is not None:
        connect_session.active_device_name = body.deviceName
    db.commit()
    return _serialize_device(device, cap, connect_session.active_device_id, session.id)


@connect_router.post("/devices/{device_id}/revoke")
async def revoke_connect_device(
    device_id: str,
    current: CurrentSession,
    db: DBSession,
) -> dict[str, object]:
    user, _ = current
    device = db.get(DeviceModel, device_id)
    if not device or device.user_id != user.id:
        raise HTTPException(status_code=404, detail="Device not found")
    cap = db.get(DeviceCapabilityModel, device_id)
    if not cap:
        cap = DeviceCapabilityModel(device_id=device_id, user_id=user.id)
        db.add(cap)
    cap.is_authorized = False
    cap.presence_status = "revoked"
    cap.can_receive_remote_commands = False
    cap.updated_at = utcnow()

    connect_session = _get_or_create_connect_session(db, user.id)
    if connect_session.active_device_id == device_id:
        connect_session.active_device_id = None
        connect_session.active_device_name = None
        connect_session.is_playing = False
        connect_session.updated_at = utcnow()

    db.commit()
    await connect_ws_manager.broadcast_user(
        user.id, {"type": "device_revoked", "deviceId": device_id}
    )
    return {"revoked": True, "deviceId": device_id}


@connect_router.post("/pairing/create")
def create_pairing_code(
    body: PairingCreateIn,
    current: CurrentSession,
    db: DBSession,
) -> dict[str, object]:
    user, _ = current
    code = "".join(secrets.choice(PAIRING_ALPHABET) for _ in range(6))
    expires_at = datetime.now(UTC) + timedelta(minutes=5)
    token_row = DevicePairingTokenModel(
        user_id=user.id,
        code_hash=hash_token(code),
        issuer_device_id=body.issuerDeviceId,
        used=False,
        expires_at=expires_at,
    )
    db.add(token_row)
    db.commit()
    return {
        "code": code,
        "expiresAt": expires_at.isoformat(),
        "issuerDeviceId": body.issuerDeviceId,
        "claimedByDeviceId": None,
        "used": False,
    }


@connect_router.post("/pairing/claim")
def claim_pairing_code(
    body: PairingClaimIn,
    current: CurrentSession,
    db: DBSession,
) -> dict[str, object]:
    user, session = current
    normalized = body.code.strip().upper()
    row = db.scalar(
        select(DevicePairingTokenModel).where(
            DevicePairingTokenModel.user_id == user.id,
            DevicePairingTokenModel.code_hash == hash_token(normalized),
        )
    )
    if not row:
        raise HTTPException(status_code=404, detail="Invalid pairing code")
    if row.used:
        raise HTTPException(status_code=409, detail="Pairing code already used")
    expires_at = row.expires_at
    if expires_at.tzinfo is None:
        expires_at = expires_at.replace(tzinfo=UTC)
    if expires_at < datetime.now(UTC):
        raise HTTPException(status_code=410, detail="Pairing code expired")

    device_id = f"dev_{uuid.uuid4().hex[:12]}"
    device = DeviceModel(
        id=device_id,
        user_id=user.id,
        name=body.deviceName,
        platform=body.deviceType,
        app_version="0.1.0",
        session_id=session.id,
    )
    db.add(device)
    cap = DeviceCapabilityModel(
        device_id=device_id,
        user_id=user.id,
        device_type=body.deviceType,
        operating_system=body.operatingSystem,
        presence_status="online",
        is_authorized=True,
    )
    db.add(cap)
    row.used = True
    row.claimed_by_device_id = device_id
    connect_session = _get_or_create_connect_session(db, user.id)
    db.commit()
    return {
        "paired": True,
        "device": _serialize_device(
            device, cap, connect_session.active_device_id, session.id
        ),
    }


@connect_router.get("/session")
def get_connect_session(current: CurrentSession, db: DBSession) -> dict[str, object]:
    user, _ = current
    row = _get_or_create_connect_session(db, user.id)
    db.commit()
    return _serialize_session(row)


@connect_router.put("/session")
async def update_connect_session(
    body: ConnectSessionUpdateIn,
    current: CurrentSession,
    db: DBSession,
) -> dict[str, object]:
    user, _ = current
    row = _get_or_create_connect_session(db, user.id)
    if body.activeDeviceId is not None:
        dev = db.get(DeviceModel, body.activeDeviceId)
        cap = db.get(DeviceCapabilityModel, body.activeDeviceId)
        if not dev or dev.user_id != user.id:
            raise HTTPException(status_code=404, detail="Target device not found")
        if cap and not cap.is_authorized:
            raise HTTPException(status_code=403, detail="Target device is revoked")
        row.active_device_id = dev.id
        row.active_device_name = dev.name
    if body.trackId is not None:
        row.track_id = body.trackId
    if body.trackTitle is not None:
        row.track_title = body.trackTitle
    if body.trackArtist is not None:
        row.track_artist = body.trackArtist
    if body.positionSeconds is not None:
        row.position_seconds = body.positionSeconds
    if body.durationSeconds is not None:
        row.duration_seconds = body.durationSeconds
    if body.isPlaying is not None:
        row.is_playing = body.isPlaying
    if body.shuffle is not None:
        row.shuffle = body.shuffle
    if body.repeatMode is not None:
        row.repeat_mode = body.repeatMode
    if body.playbackSpeed is not None:
        row.playback_speed = body.playbackSpeed
    row.revision += 1
    row.updated_at = utcnow()
    db.commit()
    payload = _serialize_session(row)
    await connect_ws_manager.broadcast_user(
        user.id, {"type": "session_updated", "session": payload}
    )
    return payload


@connect_router.post("/commands")
async def send_remote_command(
    body: RemoteCommandIn,
    current: CurrentSession,
    db: DBSession,
) -> dict[str, object]:
    user, _ = current
    prefs = _get_or_create_prefs(db, user.id)
    if not prefs.allow_remote_control:
        raise HTTPException(status_code=403, detail="Remote control disabled by preferences")

    target = db.get(DeviceModel, body.targetDeviceId)
    if not target or target.user_id != user.id:
        raise HTTPException(status_code=404, detail="Target device not found")
    cap = db.get(DeviceCapabilityModel, body.targetDeviceId)
    if cap and not cap.is_authorized:
        raise HTTPException(status_code=403, detail="Target device authorization revoked")
    if cap and not cap.can_receive_remote_commands:
        raise HTTPException(status_code=400, detail="Target device cannot receive remote commands")

    row = _get_or_create_connect_session(db, user.id)
    if row.last_command_id == body.commandId:
        raise HTTPException(status_code=409, detail="Duplicate remote command rejected")

    row.last_command_id = body.commandId
    if body.command == "play":
        row.is_playing = True
    elif body.command == "pause":
        row.is_playing = False
    elif body.command == "toggle":
        row.is_playing = not row.is_playing
    elif body.command == "seek" and body.positionSeconds is not None:
        row.position_seconds = body.positionSeconds
    elif body.command == "set_shuffle" and body.shuffle is not None:
        row.shuffle = body.shuffle
    elif body.command == "set_repeat" and body.repeatMode is not None:
        row.repeat_mode = body.repeatMode
    elif body.command == "set_speed" and body.playbackSpeed is not None:
        row.playback_speed = body.playbackSpeed
    elif body.command == "play_track":
        row.track_id = body.trackId
        row.track_title = body.trackTitle
        row.track_artist = body.trackArtist
        row.position_seconds = body.positionSeconds or 0.0
        row.is_playing = True

    row.revision += 1
    row.updated_at = utcnow()
    db.commit()

    session_payload = _serialize_session(row)
    await connect_ws_manager.broadcast_user(
        user.id,
        {
            "type": "remote_command",
            "command": body.model_dump(),
            "session": session_payload,
        },
    )
    return {"accepted": True, "session": session_payload}


@connect_router.post("/handoff")
async def transfer_playback_handoff(
    body: HandoffRequestIn,
    current: CurrentSession,
    db: DBSession,
) -> dict[str, object]:
    user, _ = current
    if body.fromDeviceId == body.toDeviceId:
        raise HTTPException(status_code=400, detail="Source and target devices must differ")

    target = db.get(DeviceModel, body.toDeviceId)
    if not target or target.user_id != user.id:
        raise HTTPException(status_code=404, detail="Target device not found")
    cap = db.get(DeviceCapabilityModel, body.toDeviceId)
    if cap and not cap.is_authorized:
        raise HTTPException(status_code=403, detail="Target device authorization revoked")
    if cap and not cap.can_transfer_playback:
        raise HTTPException(status_code=400, detail="Target device does not support handoff")

    handoff_id = f"ho_{uuid.uuid4().hex[:12]}"
    status = "confirmed" if body.confirmImmediate else "transferring"
    record = HandoffRecordModel(
        handoff_id=handoff_id,
        user_id=user.id,
        from_device_id=body.fromDeviceId,
        to_device_id=body.toDeviceId,
        status=status,
        track_id=body.trackId,
        track_title=body.trackTitle,
        track_artist=body.trackArtist,
        position_seconds=body.positionSeconds,
        was_playing=body.wasPlaying,
    )
    db.add(record)

    session_row = _get_or_create_connect_session(db, user.id)
    session_row.active_device_id = target.id
    session_row.active_device_name = target.name
    if body.trackId is not None:
        session_row.track_id = body.trackId
    if body.trackTitle is not None:
        session_row.track_title = body.trackTitle
    if body.trackArtist is not None:
        session_row.track_artist = body.trackArtist
    session_row.position_seconds = body.positionSeconds
    session_row.is_playing = body.wasPlaying
    session_row.revision += 1
    session_row.updated_at = utcnow()
    db.commit()

    handoff_payload = {
        "handoffId": record.handoff_id,
        "fromDeviceId": record.from_device_id,
        "toDeviceId": record.to_device_id,
        "status": record.status,
        "trackId": record.track_id,
        "trackTitle": record.track_title,
        "trackArtist": record.track_artist,
        "positionSeconds": record.position_seconds,
        "wasPlaying": record.was_playing,
        "updatedAt": int(datetime.now(UTC).timestamp() * 1000),
    }
    session_payload = _serialize_session(session_row)
    await connect_ws_manager.broadcast_user(
        user.id,
        {
            "type": "playback_handoff",
            "handoff": handoff_payload,
            "session": session_payload,
        },
    )
    return {"handoff": handoff_payload, "session": session_payload}


@connect_router.websocket("/ws")
async def connect_websocket(websocket: WebSocket, token: str = Query(default="")) -> None:
    if not token:
        await websocket.close(code=4401)
        return

    with SessionLocal() as db:
        session = db.scalar(
            select(UserSessionModel).where(UserSessionModel.token_hash == hash_token(token))
        )
        if not session or session.revoked:
            await websocket.close(code=4401)
            return
        user_id = session.user_id

    await connect_ws_manager.connect(user_id, websocket)
    try:
        while True:
            raw = await websocket.receive_text()
            if raw.strip() == "ping":
                await websocket.send_json({"type": "pong"})
    except WebSocketDisconnect:
        connect_ws_manager.disconnect(user_id, websocket)
