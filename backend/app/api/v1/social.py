import json
import secrets
import uuid
from datetime import UTC, datetime
from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, Query, WebSocket, WebSocketDisconnect
from pydantic import BaseModel, Field
from sqlalchemy import func, or_, select
from sqlalchemy.orm import Session

from app.database.session import SessionLocal, get_db
from app.modules.auth.dependencies import get_current_session
from app.modules.auth.models import UserModel, UserProfileModel, UserSessionModel
from app.modules.security.service import hash_token
from app.modules.social.models import (
    FriendRequestModel,
    ListeningRoomModel,
    ListeningRoomParticipantModel,
    MusicShareModel,
    SocialNotificationModel,
    SocialPrivacyModel,
    UserBlockModel,
    UserFollowModel,
    UserReportModel,
)
from app.modules.social.realtime import room_ws_manager

social_router = APIRouter(prefix="/social", tags=["social"])
DBSession = Annotated[Session, Depends(get_db)]
CurrentSession = Annotated[tuple[UserModel, UserSessionModel], Depends(get_current_session)]


def _is_blocked(db: Session, user_a: str, user_b: str) -> bool:
    row = db.scalar(
        select(UserBlockModel).where(
            or_(
                (UserBlockModel.blocker_id == user_a) & (UserBlockModel.blocked_id == user_b),
                (UserBlockModel.blocker_id == user_b) & (UserBlockModel.blocked_id == user_a),
            )
        )
    )
    return row is not None


def _get_or_create_social_privacy(db: Session, user_id: str) -> SocialPrivacyModel:
    row = db.get(SocialPrivacyModel, user_id)
    if not row:
        row = SocialPrivacyModel(user_id=user_id)
        db.add(row)
        db.commit()
        db.refresh(row)
    return row


def _notify(db: Session, user_id: str, ntype: str, title: str, body: str) -> None:
    db.add(
        SocialNotificationModel(
            id=f"ntf-{uuid.uuid4().hex[:12]}",
            user_id=user_id,
            type=ntype,
            title=title,
            body=body,
        )
    )


class SocialProfileOut(BaseModel):
    userId: str
    displayName: str
    username: str | None = None
    bio: str | None = None
    artworkUrl: str | None = None
    followersCount: int
    followingCount: int
    isFollowing: bool
    isFriend: bool
    presence: str


class FriendRequestIn(BaseModel):
    targetUserId: str = Field(..., min_length=1, max_length=64)


class FriendRespondIn(BaseModel):
    action: str = Field(..., pattern="^(accept|decline)$")


class ShareMusicIn(BaseModel):
    resourceType: str = Field(..., pattern="^(track|album|artist|playlist|room)$")
    resourceId: str = Field(..., min_length=1, max_length=128)
    metadata: dict[str, object] = Field(default_factory=dict)
    note: str | None = Field(default=None, max_length=255)


class RoomCreateIn(BaseModel):
    name: str = Field(..., min_length=1, max_length=120)
    visibility: str = Field(default="invite_only", pattern="^(private|invite_only|friends)$")


class RoomPlaybackIn(BaseModel):
    isPlaying: bool
    currentTrackId: str | None = None
    currentTrackTitle: str | None = None
    positionMs: int = Field(default=0, ge=0)


class SocialPrivacyInOut(BaseModel):
    discoverable: bool = True
    activityVisibility: str = Field(default="nobody", pattern="^(everyone|followers|friends|nobody)$")
    showOnlineStatus: bool = True
    allowFriendRequests: bool = True
    allowRoomInvites: bool = True


class ReportIn(BaseModel):
    targetUserId: str | None = None
    category: str = Field(..., min_length=2, max_length=64)
    details: str = Field(..., min_length=5, max_length=1000)


def _build_profile_out(db: Session, viewer_id: str, target_id: str) -> SocialProfileOut:
    prof = db.get(UserProfileModel, target_id)
    priv = _get_or_create_social_privacy(db, target_id)
    followers = (
        db.scalar(select(func.count(UserFollowModel.id)).where(UserFollowModel.following_id == target_id))
        or 0
    )
    following = (
        db.scalar(select(func.count(UserFollowModel.id)).where(UserFollowModel.follower_id == target_id))
        or 0
    )
    is_following = (
        db.scalar(
            select(UserFollowModel).where(
                UserFollowModel.follower_id == viewer_id,
                UserFollowModel.following_id == target_id,
            )
        )
        is not None
    )
    is_friend = (
        db.scalar(
            select(FriendRequestModel).where(
                FriendRequestModel.status == "accepted",
                or_(
                    (FriendRequestModel.from_user_id == viewer_id)
                    & (FriendRequestModel.to_user_id == target_id),
                    (FriendRequestModel.from_user_id == target_id)
                    & (FriendRequestModel.to_user_id == viewer_id),
                ),
            )
        )
        is not None
    )
    return SocialProfileOut(
        userId=target_id,
        displayName=prof.display_name if prof else "RELAX User",
        username=prof.username if prof else None,
        bio=prof.bio if prof else None,
        artworkUrl=prof.artwork_url if prof else None,
        followersCount=followers,
        followingCount=following,
        isFollowing=is_following,
        isFriend=is_friend,
        presence=priv.presence_status if priv.show_online_status else "invisible",
    )


@social_router.get("/users/search", response_model=list[SocialProfileOut])
def search_users(
    current: CurrentSession,
    db: DBSession,
    q: str = Query(..., min_length=1, max_length=64),
) -> list[SocialProfileOut]:
    me, _ = current
    term = f"%{q.strip().lower()}%"
    profiles = list(
        db.scalars(
            select(UserProfileModel)
            .where(
                or_(
                    func.lower(UserProfileModel.display_name).like(term),
                    func.lower(func.coalesce(UserProfileModel.username, "")).like(term),
                )
            )
            .limit(20)
        ).all()
    )
    results: list[SocialProfileOut] = []
    for p in profiles:
        if p.user_id == me.id or _is_blocked(db, me.id, p.user_id):
            continue
        priv = _get_or_create_social_privacy(db, p.user_id)
        if not priv.discoverable:
            continue
        results.append(_build_profile_out(db, me.id, p.user_id))
    return results


@social_router.post("/follow/{target_user_id}")
def follow_user(target_user_id: str, current: CurrentSession, db: DBSession) -> dict[str, bool]:
    me, _ = current
    if target_user_id == me.id:
        raise HTTPException(status_code=400, detail="Cannot follow yourself")
    if not db.get(UserModel, target_user_id):
        raise HTTPException(status_code=404, detail="User not found")
    if _is_blocked(db, me.id, target_user_id):
        raise HTTPException(status_code=403, detail="Cannot follow blocked user")

    existing = db.scalar(
        select(UserFollowModel).where(
            UserFollowModel.follower_id == me.id,
            UserFollowModel.following_id == target_user_id,
        )
    )
    if not existing:
        db.add(UserFollowModel(follower_id=me.id, following_id=target_user_id))
        _notify(db, target_user_id, "new_follower", "New follower", f"{me.id} started following you.")
        db.commit()
    return {"following": True}


@social_router.delete("/follow/{target_user_id}")
def unfollow_user(target_user_id: str, current: CurrentSession, db: DBSession) -> dict[str, bool]:
    me, _ = current
    row = db.scalar(
        select(UserFollowModel).where(
            UserFollowModel.follower_id == me.id,
            UserFollowModel.following_id == target_user_id,
        )
    )
    if row:
        db.delete(row)
        db.commit()
    return {"following": False}


@social_router.post("/friend-requests")
def send_friend_request(
    body: FriendRequestIn, current: CurrentSession, db: DBSession
) -> dict[str, str]:
    me, _ = current
    if body.targetUserId == me.id:
        raise HTTPException(status_code=400, detail="Cannot send friend request to yourself")
    if not db.get(UserModel, body.targetUserId):
        raise HTTPException(status_code=404, detail="User not found")
    if _is_blocked(db, me.id, body.targetUserId):
        raise HTTPException(status_code=403, detail="Action not permitted")
    priv = _get_or_create_social_privacy(db, body.targetUserId)
    if not priv.allow_friend_requests:
        raise HTTPException(status_code=403, detail="User is not accepting friend requests")

    existing = db.scalar(
        select(FriendRequestModel).where(
            FriendRequestModel.status.in_(["pending", "accepted"]),
            or_(
                (FriendRequestModel.from_user_id == me.id)
                & (FriendRequestModel.to_user_id == body.targetUserId),
                (FriendRequestModel.from_user_id == body.targetUserId)
                & (FriendRequestModel.to_user_id == me.id),
            ),
        )
    )
    if existing:
        raise HTTPException(status_code=409, detail="Friend request or friendship already exists")

    req = FriendRequestModel(
        id=f"fr-{uuid.uuid4().hex[:12]}",
        from_user_id=me.id,
        to_user_id=body.targetUserId,
        status="pending",
    )
    db.add(req)
    _notify(db, body.targetUserId, "friend_request", "Friend Request", "You received a friend request.")
    db.commit()
    return {"id": req.id, "status": req.status}


@social_router.post("/friend-requests/{request_id}/respond")
def respond_friend_request(
    request_id: str, body: FriendRespondIn, current: CurrentSession, db: DBSession
) -> dict[str, str]:
    me, _ = current
    req = db.get(FriendRequestModel, request_id)
    if not req or req.to_user_id != me.id:
        raise HTTPException(status_code=404, detail="Friend request not found")
    if req.status != "pending":
        raise HTTPException(status_code=400, detail="Friend request already resolved")

    req.status = "accepted" if body.action == "accept" else "declined"
    if req.status == "accepted":
        _notify(db, req.from_user_id, "friend_accepted", "Friend Request Accepted", "You are now friends.")
    db.commit()
    return {"id": req.id, "status": req.status}


@social_router.get("/friends", response_model=list[SocialProfileOut])
def list_friends(current: CurrentSession, db: DBSession) -> list[SocialProfileOut]:
    me, _ = current
    rows = list(
        db.scalars(
            select(FriendRequestModel).where(
                FriendRequestModel.status == "accepted",
                or_(
                    FriendRequestModel.from_user_id == me.id,
                    FriendRequestModel.to_user_id == me.id,
                ),
            )
        ).all()
    )
    out: list[SocialProfileOut] = []
    for r in rows:
        other = r.to_user_id if r.from_user_id == me.id else r.from_user_id
        if not _is_blocked(db, me.id, other):
            out.append(_build_profile_out(db, me.id, other))
    return out


@social_router.get("/friend-requests")
def list_pending_friend_requests(current: CurrentSession, db: DBSession) -> list[dict[str, str]]:
    me, _ = current
    rows = list(
        db.scalars(
            select(FriendRequestModel).where(
                FriendRequestModel.to_user_id == me.id,
                FriendRequestModel.status == "pending",
            )
        ).all()
    )
    result: list[dict[str, str]] = []
    for r in rows:
        prof = db.get(UserProfileModel, r.from_user_id)
        result.append(
            {
                "id": r.id,
                "fromUserId": r.from_user_id,
                "toUserId": r.to_user_id,
                "fromDisplayName": prof.display_name if prof else "RELAX User",
                "status": r.status,
                "createdAt": r.created_at.isoformat(),
            }
        )
    return result


@social_router.post("/block/{target_user_id}")
def block_user(target_user_id: str, current: CurrentSession, db: DBSession) -> dict[str, bool]:
    me, _ = current
    if target_user_id == me.id:
        raise HTTPException(status_code=400, detail="Cannot block yourself")
    existing = db.scalar(
        select(UserBlockModel).where(
            UserBlockModel.blocker_id == me.id,
            UserBlockModel.blocked_id == target_user_id,
        )
    )
    if not existing:
        db.add(UserBlockModel(blocker_id=me.id, blocked_id=target_user_id))
        # Remove follow relationships in both directions
        follows = list(
            db.scalars(
                select(UserFollowModel).where(
                    or_(
                        (UserFollowModel.follower_id == me.id)
                        & (UserFollowModel.following_id == target_user_id),
                        (UserFollowModel.follower_id == target_user_id)
                        & (UserFollowModel.following_id == me.id),
                    )
                )
            ).all()
        )
        for f in follows:
            db.delete(f)
        db.commit()
    return {"blocked": True}


@social_router.delete("/block/{target_user_id}")
def unblock_user(target_user_id: str, current: CurrentSession, db: DBSession) -> dict[str, bool]:
    me, _ = current
    row = db.scalar(
        select(UserBlockModel).where(
            UserBlockModel.blocker_id == me.id,
            UserBlockModel.blocked_id == target_user_id,
        )
    )
    if row:
        db.delete(row)
        db.commit()
    return {"blocked": False}


@social_router.post("/share")
def create_music_share(
    body: ShareMusicIn, current: CurrentSession, db: DBSession
) -> dict[str, str]:
    me, _ = current
    token = secrets.token_urlsafe(12)
    db.add(
        MusicShareModel(
            token=token,
            sender_id=me.id,
            resource_type=body.resourceType,
            resource_id=body.resourceId,
            metadata_json=json.dumps(body.metadata),
            note=body.note,
        )
    )
    db.commit()
    return {"shareToken": token}


@social_router.get("/share/{share_token}")
def resolve_music_share(share_token: str, db: DBSession) -> dict[str, object]:
    row = db.get(MusicShareModel, share_token)
    if not row or row.revoked:
        raise HTTPException(status_code=404, detail="Shared item not found or revoked")
    return {
        "resourceType": row.resource_type,
        "resourceId": row.resource_id,
        "metadata": json.loads(row.metadata_json),
        "note": row.note,
    }


@social_router.get("/notifications")
def list_notifications(current: CurrentSession, db: DBSession) -> list[dict[str, object]]:
    me, _ = current
    rows = list(
        db.scalars(
            select(SocialNotificationModel)
            .where(SocialNotificationModel.user_id == me.id)
            .order_by(SocialNotificationModel.created_at.desc())
            .limit(50)
        ).all()
    )
    return [
        {
            "id": n.id,
            "type": n.type,
            "title": n.title,
            "body": n.body,
            "read": n.read,
            "createdAt": n.created_at.isoformat(),
        }
        for n in rows
    ]


@social_router.post("/notifications/read-all")
def mark_notifications_read(current: CurrentSession, db: DBSession) -> dict[str, bool]:
    me, _ = current
    rows = list(
        db.scalars(
            select(SocialNotificationModel).where(
                SocialNotificationModel.user_id == me.id,
                SocialNotificationModel.read.is_(False),
            )
        ).all()
    )
    for n in rows:
        n.read = True
    db.commit()
    return {"ok": True}


@social_router.get("/privacy", response_model=SocialPrivacyInOut)
def get_social_privacy(current: CurrentSession, db: DBSession) -> SocialPrivacyInOut:
    me, _ = current
    priv = _get_or_create_social_privacy(db, me.id)
    return SocialPrivacyInOut(
        discoverable=priv.discoverable,
        activityVisibility=priv.activity_visibility,
        showOnlineStatus=priv.show_online_status,
        allowFriendRequests=priv.allow_friend_requests,
        allowRoomInvites=priv.allow_room_invites,
    )


@social_router.put("/privacy", response_model=SocialPrivacyInOut)
def update_social_privacy(
    body: SocialPrivacyInOut, current: CurrentSession, db: DBSession
) -> SocialPrivacyInOut:
    me, _ = current
    priv = _get_or_create_social_privacy(db, me.id)
    priv.discoverable = body.discoverable
    priv.activity_visibility = body.activityVisibility
    priv.show_online_status = body.showOnlineStatus
    priv.allow_friend_requests = body.allowFriendRequests
    priv.allow_room_invites = body.allowRoomInvites
    db.commit()
    return body


@social_router.post("/reports")
def submit_moderation_report(
    body: ReportIn, current: CurrentSession, db: DBSession
) -> dict[str, str]:
    me, _ = current
    rep = UserReportModel(
        id=f"rep-{uuid.uuid4().hex[:12]}",
        reporter_id=me.id,
        target_user_id=body.targetUserId,
        category=body.category,
        details=body.details,
    )
    db.add(rep)
    db.commit()
    return {"id": rep.id, "status": rep.status}


@social_router.post("/rooms")
def create_listening_room(
    body: RoomCreateIn, current: CurrentSession, db: DBSession
) -> dict[str, object]:
    me, _ = current
    room = ListeningRoomModel(
        id=f"room-{uuid.uuid4().hex[:10]}",
        name=body.name.strip(),
        host_user_id=me.id,
        visibility=body.visibility,
    )
    db.add(room)
    db.add(ListeningRoomParticipantModel(room_id=room.id, user_id=me.id, role="host"))
    db.commit()
    return {
        "id": room.id,
        "name": room.name,
        "hostUserId": room.host_user_id,
        "visibility": room.visibility,
        "isPlaying": room.is_playing,
        "currentTrackId": room.current_track_id,
        "currentTrackTitle": room.current_track_title,
        "positionMs": room.position_ms,
        "revision": room.revision,
        "participantCount": 1,
    }


@social_router.get("/rooms")
def list_my_rooms(current: CurrentSession, db: DBSession) -> list[dict[str, object]]:
    me, _ = current
    room_ids = list(
        db.scalars(
            select(ListeningRoomParticipantModel.room_id).where(
                ListeningRoomParticipantModel.user_id == me.id
            )
        ).all()
    )
    if not room_ids:
        return []
    rooms = list(db.scalars(select(ListeningRoomModel).where(ListeningRoomModel.id.in_(room_ids))).all())
    out: list[dict[str, object]] = []
    for r in rooms:
        count = (
            db.scalar(
                select(func.count(ListeningRoomParticipantModel.id)).where(
                    ListeningRoomParticipantModel.room_id == r.id
                )
            )
            or 1
        )
        out.append(
            {
                "id": r.id,
                "name": r.name,
                "hostUserId": r.host_user_id,
                "visibility": r.visibility,
                "isPlaying": r.is_playing,
                "currentTrackId": r.current_track_id,
                "currentTrackTitle": r.current_track_title,
                "positionMs": r.position_ms,
                "revision": r.revision,
                "participantCount": count,
            }
        )
    return out


@social_router.post("/rooms/{room_id}/join")
def join_listening_room(
    room_id: str, current: CurrentSession, db: DBSession
) -> dict[str, object]:
    me, _ = current
    room = db.get(ListeningRoomModel, room_id)
    if not room:
        raise HTTPException(status_code=404, detail="Listening room not found")
    if room.is_locked:
        raise HTTPException(status_code=403, detail="Listening room is locked")
    if _is_blocked(db, me.id, room.host_user_id):
        raise HTTPException(status_code=403, detail="Access denied")

    existing = db.scalar(
        select(ListeningRoomParticipantModel).where(
            ListeningRoomParticipantModel.room_id == room_id,
            ListeningRoomParticipantModel.user_id == me.id,
        )
    )
    if not existing:
        db.add(ListeningRoomParticipantModel(room_id=room_id, user_id=me.id, role="participant"))
        db.commit()
    return {"joined": True, "roomId": room.id, "revision": room.revision}


@social_router.post("/rooms/{room_id}/leave")
def leave_listening_room(
    room_id: str, current: CurrentSession, db: DBSession
) -> dict[str, bool]:
    me, _ = current
    part = db.scalar(
        select(ListeningRoomParticipantModel).where(
            ListeningRoomParticipantModel.room_id == room_id,
            ListeningRoomParticipantModel.user_id == me.id,
        )
    )
    if part:
        db.delete(part)
        db.commit()
    return {"left": True}


@social_router.post("/rooms/{room_id}/playback")
async def update_room_playback(
    room_id: str, body: RoomPlaybackIn, current: CurrentSession, db: DBSession
) -> dict[str, object]:
    me, _ = current
    room = db.get(ListeningRoomModel, room_id)
    if not room:
        raise HTTPException(status_code=404, detail="Listening room not found")
    part = db.scalar(
        select(ListeningRoomParticipantModel).where(
            ListeningRoomParticipantModel.room_id == room_id,
            ListeningRoomParticipantModel.user_id == me.id,
        )
    )
    if not part or part.role not in ("host", "co_host"):
        raise HTTPException(status_code=403, detail="Only room host or co-host can control playback")

    room.is_playing = body.isPlaying
    room.current_track_id = body.currentTrackId
    room.current_track_title = body.currentTrackTitle
    room.position_ms = body.positionMs
    room.revision += 1
    db.commit()

    payload: dict[str, object] = {
        "type": "SESSION_PLAYBACK_UPDATED",
        "roomId": room.id,
        "isPlaying": room.is_playing,
        "currentTrackId": room.current_track_id,
        "currentTrackTitle": room.current_track_title,
        "positionMs": room.position_ms,
        "revision": room.revision,
        "serverTimestampMs": int(datetime.now(UTC).timestamp() * 1000),
    }
    await room_ws_manager.broadcast_room(room.id, payload)
    return payload


@social_router.websocket("/ws/rooms/{room_id}")
async def room_websocket(websocket: WebSocket, room_id: str, token: str = Query(default="")) -> None:
    if not token:
        await websocket.close(code=4401)
        return

    with SessionLocal() as db:
        sess = db.scalar(
            select(UserSessionModel).where(
                UserSessionModel.token_hash == hash_token(token),
                UserSessionModel.revoked.is_(False),
            )
        )
        if not sess:
            await websocket.close(code=4401)
            return
        part = db.scalar(
            select(ListeningRoomParticipantModel).where(
                ListeningRoomParticipantModel.room_id == room_id,
                ListeningRoomParticipantModel.user_id == sess.user_id,
            )
        )
        if not part:
            await websocket.close(code=4403)
            return

    await room_ws_manager.connect(room_id, websocket)
    try:
        while True:
            msg = await websocket.receive_text()
            if msg == "ping":
                await websocket.send_json({"type": "pong"})
    except WebSocketDisconnect:
        room_ws_manager.disconnect(room_id, websocket)
