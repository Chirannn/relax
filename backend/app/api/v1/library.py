import csv
import io
import json
import secrets
import uuid
from datetime import UTC, datetime
from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, Query, status
from pydantic import BaseModel, Field
from sqlalchemy import delete, select
from sqlalchemy.orm import Session

from app.database.session import get_db
from app.modules.auth.dependencies import get_current_session, get_optional_session
from app.modules.auth.models import UserModel, UserSessionModel
from app.modules.library.models import (
    CollaborativePlaylistMemberModel,
    FollowedArtistModel,
    LibraryCollectionModel,
    LikedTrackModel,
    PlaylistModel,
    PlaylistTrackModel,
    SavedAlbumModel,
)

library_router = APIRouter(prefix="/library", tags=["library"])
playlists_router = APIRouter(prefix="/playlists", tags=["playlists"])
DBSession = Annotated[Session, Depends(get_db)]
OptionalSession = Annotated[tuple[UserModel, UserSessionModel] | None, Depends(get_optional_session)]
CurrentSession = Annotated[tuple[UserModel, UserSessionModel], Depends(get_current_session)]


def _actor_id(session_pair: tuple[UserModel, UserSessionModel] | None) -> str:
    return session_pair[0].id if session_pair else "local-user"


def _can_read_playlist(db: Session, pl: PlaylistModel, actor_id: str) -> bool:
    if pl.visibility == "public" or pl.owner_id == actor_id:
        return True
    member = db.scalar(
        select(CollaborativePlaylistMemberModel).where(
            CollaborativePlaylistMemberModel.playlist_id == pl.id,
            CollaborativePlaylistMemberModel.member_id == actor_id,
        )
    )
    return member is not None


def _can_edit_playlist(db: Session, pl: PlaylistModel, actor_id: str) -> bool:
    if pl.owner_id == actor_id:
        return True
    member = db.scalar(
        select(CollaborativePlaylistMemberModel).where(
            CollaborativePlaylistMemberModel.playlist_id == pl.id,
            CollaborativePlaylistMemberModel.member_id == actor_id,
        )
    )
    return member is not None and member.role in ("owner", "editor")


class TrackRefIn(BaseModel):
    trackId: str = Field(..., min_length=1, max_length=128)
    title: str = Field(..., min_length=1, max_length=255)
    artistName: str = Field(..., min_length=1, max_length=255)
    albumTitle: str | None = None
    durationMs: int = Field(default=0, ge=0)
    sourceType: str = Field(default="stream")
    providerId: str = Field(default="local")
    artworkUrl: str | None = None


class LikedTrackOut(TrackRefIn):
    likedAt: str


class SavedAlbumIn(BaseModel):
    albumId: str = Field(..., min_length=1, max_length=128)
    title: str = Field(..., min_length=1, max_length=255)
    artistName: str = Field(..., min_length=1, max_length=255)
    releaseDate: str | None = None
    artworkUrl: str | None = None
    providerId: str = Field(default="local")


class SavedAlbumOut(SavedAlbumIn):
    savedAt: str


class FollowedArtistIn(BaseModel):
    artistId: str = Field(..., min_length=1, max_length=128)
    name: str = Field(..., min_length=1, max_length=255)
    imageUrl: str | None = None
    providerId: str = Field(default="local")


class FollowedArtistOut(FollowedArtistIn):
    followedAt: str


class CollectionIn(BaseModel):
    name: str = Field(..., min_length=1, max_length=255)
    description: str | None = None
    playlistIds: list[str] = []
    pinned: bool = False


class CollectionOut(CollectionIn):
    id: str
    createdAt: str


class PlaylistCreateIn(BaseModel):
    title: str = Field(..., min_length=1, max_length=255)
    description: str | None = None
    visibility: str = Field(default="private", pattern="^(private|unlisted|public)$")
    artworkUrl: str | None = None


class PlaylistUpdateIn(BaseModel):
    title: str | None = Field(default=None, min_length=1, max_length=255)
    description: str | None = None
    visibility: str | None = Field(default=None, pattern="^(private|unlisted|public)$")
    artworkUrl: str | None = None
    expectedRevision: int | None = None


class PlaylistEntryOut(BaseModel):
    entryId: str
    trackId: str
    title: str
    artistName: str
    albumTitle: str | None = None
    durationMs: int
    sourceType: str
    providerId: str
    artworkUrl: str | None = None
    position: int
    addedAt: str


class PlaylistOut(BaseModel):
    id: str
    title: str
    description: str | None = None
    ownerId: str
    visibility: str
    artworkUrl: str | None = None
    revision: int
    isCollaborative: bool
    shareToken: str | None = None
    entries: list[PlaylistEntryOut] = []
    createdAt: str
    updatedAt: str


class ReorderIn(BaseModel):
    fromIndex: int = Field(..., ge=0)
    toIndex: int = Field(..., ge=0)
    expectedRevision: int | None = None


class PlaylistImportIn(BaseModel):
    title: str = Field(..., min_length=1, max_length=255)
    tracks: list[TrackRefIn]


def _serialize_playlist(pl: PlaylistModel, entries: list[PlaylistTrackModel]) -> PlaylistOut:
    return PlaylistOut(
        id=pl.id,
        title=pl.title,
        description=pl.description,
        ownerId=pl.owner_id,
        visibility=pl.visibility,
        artworkUrl=pl.artwork_url,
        revision=pl.revision,
        isCollaborative=pl.is_collaborative,
        shareToken=pl.share_token,
        entries=[
            PlaylistEntryOut(
                entryId=e.entry_id,
                trackId=e.track_id,
                title=e.title,
                artistName=e.artist_name,
                albumTitle=e.album_title,
                durationMs=e.duration_ms,
                sourceType=e.source_type,
                providerId=e.provider_id,
                artworkUrl=e.artwork_url,
                position=e.position,
                addedAt=e.added_at.isoformat(),
            )
            for e in entries
        ],
        createdAt=pl.created_at.isoformat(),
        updatedAt=pl.updated_at.isoformat(),
    )


@library_router.get("/liked-tracks", response_model=list[LikedTrackOut])
def list_liked_tracks(db: DBSession) -> list[LikedTrackOut]:
    rows = db.scalars(select(LikedTrackModel).order_by(LikedTrackModel.liked_at.desc())).all()
    return [
        LikedTrackOut(
            trackId=r.track_id,
            title=r.title,
            artistName=r.artist_name,
            albumTitle=r.album_title,
            durationMs=r.duration_ms,
            sourceType=r.source_type,
            providerId=r.provider_id,
            artworkUrl=r.artwork_url,
            likedAt=r.liked_at.isoformat(),
        )
        for r in rows
    ]


@library_router.post("/liked-tracks", response_model=LikedTrackOut, status_code=status.HTTP_201_CREATED)
def like_track(body: TrackRefIn, db: DBSession) -> LikedTrackOut:
    existing = db.scalar(select(LikedTrackModel).where(LikedTrackModel.track_id == body.trackId))
    if existing:
        return LikedTrackOut(
            trackId=existing.track_id,
            title=existing.title,
            artistName=existing.artist_name,
            albumTitle=existing.album_title,
            durationMs=existing.duration_ms,
            sourceType=existing.source_type,
            providerId=existing.provider_id,
            artworkUrl=existing.artwork_url,
            likedAt=existing.liked_at.isoformat(),
        )
    row = LikedTrackModel(
        track_id=body.trackId,
        title=body.title,
        artist_name=body.artistName,
        album_title=body.albumTitle,
        duration_ms=body.durationMs,
        source_type=body.sourceType,
        provider_id=body.providerId,
        artwork_url=body.artworkUrl,
    )
    db.add(row)
    db.commit()
    db.refresh(row)
    return LikedTrackOut(
        trackId=row.track_id,
        title=row.title,
        artistName=row.artist_name,
        albumTitle=row.album_title,
        durationMs=row.duration_ms,
        sourceType=row.source_type,
        providerId=row.provider_id,
        artworkUrl=row.artwork_url,
        likedAt=row.liked_at.isoformat(),
    )


@library_router.delete("/liked-tracks/{track_id}")
def unlike_track(track_id: str, db: DBSession) -> dict[str, bool]:
    db.execute(delete(LikedTrackModel).where(LikedTrackModel.track_id == track_id))
    db.commit()
    return {"removed": True}


@library_router.get("/albums", response_model=list[SavedAlbumOut])
def list_saved_albums(db: DBSession) -> list[SavedAlbumOut]:
    rows = db.scalars(select(SavedAlbumModel).order_by(SavedAlbumModel.saved_at.desc())).all()
    return [
        SavedAlbumOut(
            albumId=r.album_id,
            title=r.title,
            artistName=r.artist_name,
            releaseDate=r.release_date,
            artworkUrl=r.artwork_url,
            providerId=r.provider_id,
            savedAt=r.saved_at.isoformat(),
        )
        for r in rows
    ]


@library_router.post("/albums", response_model=SavedAlbumOut, status_code=status.HTTP_201_CREATED)
def save_album(body: SavedAlbumIn, db: DBSession) -> SavedAlbumOut:
    existing = db.scalar(select(SavedAlbumModel).where(SavedAlbumModel.album_id == body.albumId))
    if existing:
        return SavedAlbumOut(
            albumId=existing.album_id,
            title=existing.title,
            artistName=existing.artist_name,
            releaseDate=existing.release_date,
            artworkUrl=existing.artwork_url,
            providerId=existing.provider_id,
            savedAt=existing.saved_at.isoformat(),
        )
    row = SavedAlbumModel(
        album_id=body.albumId,
        title=body.title,
        artist_name=body.artistName,
        release_date=body.releaseDate,
        artwork_url=body.artworkUrl,
        provider_id=body.providerId,
    )
    db.add(row)
    db.commit()
    db.refresh(row)
    return SavedAlbumOut(
        albumId=row.album_id,
        title=row.title,
        artistName=row.artist_name,
        releaseDate=row.release_date,
        artworkUrl=row.artwork_url,
        providerId=row.provider_id,
        savedAt=row.saved_at.isoformat(),
    )


@library_router.delete("/albums/{album_id}")
def remove_saved_album(album_id: str, db: DBSession) -> dict[str, bool]:
    db.execute(delete(SavedAlbumModel).where(SavedAlbumModel.album_id == album_id))
    db.commit()
    return {"removed": True}


@library_router.get("/artists", response_model=list[FollowedArtistOut])
def list_followed_artists(db: DBSession) -> list[FollowedArtistOut]:
    rows = db.scalars(select(FollowedArtistModel).order_by(FollowedArtistModel.followed_at.desc())).all()
    return [
        FollowedArtistOut(
            artistId=r.artist_id,
            name=r.name,
            imageUrl=r.image_url,
            providerId=r.provider_id,
            followedAt=r.followed_at.isoformat(),
        )
        for r in rows
    ]


@library_router.post("/artists", response_model=FollowedArtistOut, status_code=status.HTTP_201_CREATED)
def follow_artist(body: FollowedArtistIn, db: DBSession) -> FollowedArtistOut:
    existing = db.scalar(select(FollowedArtistModel).where(FollowedArtistModel.artist_id == body.artistId))
    if existing:
        return FollowedArtistOut(
            artistId=existing.artist_id,
            name=existing.name,
            imageUrl=existing.image_url,
            providerId=existing.provider_id,
            followedAt=existing.followed_at.isoformat(),
        )
    row = FollowedArtistModel(
        artist_id=body.artistId,
        name=body.name,
        image_url=body.imageUrl,
        provider_id=body.providerId,
    )
    db.add(row)
    db.commit()
    db.refresh(row)
    return FollowedArtistOut(
        artistId=row.artist_id,
        name=row.name,
        imageUrl=row.image_url,
        providerId=row.provider_id,
        followedAt=row.followed_at.isoformat(),
    )


@library_router.delete("/artists/{artist_id}")
def unfollow_artist(artist_id: str, db: DBSession) -> dict[str, bool]:
    db.execute(delete(FollowedArtistModel).where(FollowedArtistModel.artist_id == artist_id))
    db.commit()
    return {"removed": True}


@library_router.get("/collections", response_model=list[CollectionOut])
def list_collections(db: DBSession) -> list[CollectionOut]:
    rows = db.scalars(select(LibraryCollectionModel).order_by(LibraryCollectionModel.created_at.desc())).all()
    return [
        CollectionOut(
            id=r.id,
            name=r.name,
            description=r.description,
            playlistIds=json.loads(r.playlist_ids_json),
            pinned=r.pinned,
            createdAt=r.created_at.isoformat(),
        )
        for r in rows
    ]


@library_router.post("/collections", response_model=CollectionOut, status_code=status.HTTP_201_CREATED)
def create_collection(body: CollectionIn, db: DBSession) -> CollectionOut:
    row = LibraryCollectionModel(
        id=f"col-{uuid.uuid4().hex[:12]}",
        name=body.name,
        description=body.description,
        playlist_ids_json=json.dumps(body.playlistIds),
        pinned=body.pinned,
    )
    db.add(row)
    db.commit()
    db.refresh(row)
    return CollectionOut(
        id=row.id,
        name=row.name,
        description=row.description,
        playlistIds=json.loads(row.playlist_ids_json),
        pinned=row.pinned,
        createdAt=row.created_at.isoformat(),
    )


@library_router.delete("/collections/{collection_id}")
def delete_collection(collection_id: str, db: DBSession) -> dict[str, bool]:
    db.execute(delete(LibraryCollectionModel).where(LibraryCollectionModel.id == collection_id))
    db.commit()
    return {"removed": True}


@playlists_router.get("", response_model=list[PlaylistOut])
def list_playlists(db: DBSession, session: OptionalSession) -> list[PlaylistOut]:
    actor = _actor_id(session)
    pls = db.scalars(
        select(PlaylistModel)
        .where(PlaylistModel.owner_id == actor)
        .order_by(PlaylistModel.updated_at.desc())
    ).all()
    result: list[PlaylistOut] = []
    for pl in pls:
        entries = db.scalars(
            select(PlaylistTrackModel)
            .where(PlaylistTrackModel.playlist_id == pl.id)
            .order_by(PlaylistTrackModel.position.asc())
        ).all()
        result.append(_serialize_playlist(pl, list(entries)))
    return result


@playlists_router.post("", response_model=PlaylistOut, status_code=status.HTTP_201_CREATED)
def create_playlist(body: PlaylistCreateIn, db: DBSession, session: OptionalSession) -> PlaylistOut:
    pl = PlaylistModel(
        id=f"pl-{uuid.uuid4().hex[:12]}",
        title=body.title,
        description=body.description,
        owner_id=_actor_id(session),
        visibility=body.visibility,
        artwork_url=body.artworkUrl,
    )
    db.add(pl)
    db.commit()
    db.refresh(pl)
    return _serialize_playlist(pl, [])


@playlists_router.get("/{playlist_id}", response_model=PlaylistOut)
def get_playlist(playlist_id: str, db: DBSession, session: OptionalSession) -> PlaylistOut:
    pl = db.get(PlaylistModel, playlist_id)
    if not pl:
        raise HTTPException(status_code=404, detail="Playlist not found")
    if not _can_read_playlist(db, pl, _actor_id(session)):
        raise HTTPException(status_code=403, detail="Not authorized to view this playlist")
    entries = db.scalars(
        select(PlaylistTrackModel)
        .where(PlaylistTrackModel.playlist_id == pl.id)
        .order_by(PlaylistTrackModel.position.asc())
    ).all()
    return _serialize_playlist(pl, list(entries))


@playlists_router.patch("/{playlist_id}", response_model=PlaylistOut)
def update_playlist(
    playlist_id: str, body: PlaylistUpdateIn, db: DBSession, session: OptionalSession
) -> PlaylistOut:
    pl = db.get(PlaylistModel, playlist_id)
    if not pl:
        raise HTTPException(status_code=404, detail="Playlist not found")
    if not _can_edit_playlist(db, pl, _actor_id(session)):
        raise HTTPException(status_code=403, detail="Not authorized to edit this playlist")
    if body.expectedRevision is not None and body.expectedRevision != pl.revision:
        raise HTTPException(status_code=409, detail="Playlist revision conflict")
    if body.title is not None:
        pl.title = body.title
    if body.description is not None:
        pl.description = body.description
    if body.visibility is not None:
        pl.visibility = body.visibility
    if body.artworkUrl is not None:
        pl.artwork_url = body.artworkUrl
    pl.revision += 1
    pl.updated_at = datetime.now(UTC)
    db.commit()
    db.refresh(pl)
    entries = db.scalars(
        select(PlaylistTrackModel)
        .where(PlaylistTrackModel.playlist_id == pl.id)
        .order_by(PlaylistTrackModel.position.asc())
    ).all()
    return _serialize_playlist(pl, list(entries))


@playlists_router.delete("/{playlist_id}")
def delete_playlist(
    playlist_id: str, db: DBSession, session_pair: OptionalSession
) -> dict[str, bool]:
    pl = db.get(PlaylistModel, playlist_id)
    if not pl:
        raise HTTPException(status_code=404, detail="Playlist not found")
    if pl.owner_id != _actor_id(session_pair):
        raise HTTPException(status_code=403, detail="Only the playlist owner can delete it")
    db.delete(pl)
    db.commit()
    return {"deleted": True}


@playlists_router.post("/{playlist_id}/tracks", response_model=PlaylistOut)
def add_track_to_playlist(
    playlist_id: str, body: TrackRefIn, db: DBSession, session_pair: OptionalSession
) -> PlaylistOut:
    pl = db.get(PlaylistModel, playlist_id)
    if not pl:
        raise HTTPException(status_code=404, detail="Playlist not found")
    if not _can_edit_playlist(db, pl, _actor_id(session_pair)):
        raise HTTPException(status_code=403, detail="Forbidden to modify this playlist")
    existing = db.scalars(
        select(PlaylistTrackModel)
        .where(PlaylistTrackModel.playlist_id == pl.id)
        .order_by(PlaylistTrackModel.position.asc())
    ).all()
    next_pos = len(existing)
    entry = PlaylistTrackModel(
        entry_id=f"pe-{uuid.uuid4().hex[:12]}",
        playlist_id=pl.id,
        track_id=body.trackId,
        title=body.title,
        artist_name=body.artistName,
        album_title=body.albumTitle,
        duration_ms=body.durationMs,
        source_type=body.sourceType,
        provider_id=body.providerId,
        artwork_url=body.artworkUrl,
        position=next_pos,
    )
    db.add(entry)
    pl.revision += 1
    pl.updated_at = datetime.now(UTC)
    db.commit()
    db.refresh(pl)
    entries = db.scalars(
        select(PlaylistTrackModel)
        .where(PlaylistTrackModel.playlist_id == pl.id)
        .order_by(PlaylistTrackModel.position.asc())
    ).all()
    return _serialize_playlist(pl, list(entries))


@playlists_router.delete("/{playlist_id}/tracks/{entry_id}", response_model=PlaylistOut)
def remove_track_from_playlist(
    playlist_id: str, entry_id: str, db: DBSession, session_pair: OptionalSession
) -> PlaylistOut:
    pl = db.get(PlaylistModel, playlist_id)
    if not pl:
        raise HTTPException(status_code=404, detail="Playlist not found")
    if not _can_edit_playlist(db, pl, _actor_id(session_pair)):
        raise HTTPException(status_code=403, detail="Forbidden to modify this playlist")
    entry = db.get(PlaylistTrackModel, entry_id)
    if not entry or entry.playlist_id != playlist_id:
        raise HTTPException(status_code=404, detail="Playlist entry not found")
    db.delete(entry)
    db.flush()
    remaining = list(
        db.scalars(
            select(PlaylistTrackModel)
            .where(PlaylistTrackModel.playlist_id == pl.id)
            .order_by(PlaylistTrackModel.position.asc())
        ).all()
    )
    for idx, item in enumerate(remaining):
        item.position = idx
    pl.revision += 1
    pl.updated_at = datetime.now(UTC)
    db.commit()
    db.refresh(pl)
    return _serialize_playlist(pl, remaining)


@playlists_router.post("/{playlist_id}/reorder", response_model=PlaylistOut)
def reorder_playlist(
    playlist_id: str, body: ReorderIn, db: DBSession, session_pair: OptionalSession
) -> PlaylistOut:
    pl = db.get(PlaylistModel, playlist_id)
    if not pl:
        raise HTTPException(status_code=404, detail="Playlist not found")
    if not _can_edit_playlist(db, pl, _actor_id(session_pair)):
        raise HTTPException(status_code=403, detail="Forbidden to modify this playlist")
    if body.expectedRevision is not None and body.expectedRevision != pl.revision:
        raise HTTPException(status_code=409, detail="Playlist revision conflict")
    entries = list(
        db.scalars(
            select(PlaylistTrackModel)
            .where(PlaylistTrackModel.playlist_id == pl.id)
            .order_by(PlaylistTrackModel.position.asc())
        ).all()
    )
    if body.fromIndex >= len(entries) or body.toIndex >= len(entries):
        raise HTTPException(status_code=400, detail="Invalid reorder index")
    moved = entries.pop(body.fromIndex)
    entries.insert(body.toIndex, moved)
    for idx, item in enumerate(entries):
        item.position = idx
    pl.revision += 1
    pl.updated_at = datetime.now(UTC)
    db.commit()
    db.refresh(pl)
    return _serialize_playlist(pl, entries)


@playlists_router.post("/{playlist_id}/duplicate", response_model=PlaylistOut)
def duplicate_playlist(
    playlist_id: str, db: DBSession, session_pair: OptionalSession
) -> PlaylistOut:
    pl = db.get(PlaylistModel, playlist_id)
    if not pl:
        raise HTTPException(status_code=404, detail="Playlist not found")
    actor = _actor_id(session_pair)
    if not _can_read_playlist(db, pl, actor):
        raise HTTPException(status_code=403, detail="Forbidden to access this playlist")
    entries = list(
        db.scalars(
            select(PlaylistTrackModel)
            .where(PlaylistTrackModel.playlist_id == pl.id)
            .order_by(PlaylistTrackModel.position.asc())
        ).all()
    )
    copy_pl = PlaylistModel(
        id=f"pl-{uuid.uuid4().hex[:12]}",
        owner_id=actor,
        title=f"{pl.title} (Copy)",
        description=pl.description,
        visibility="private",
        artwork_url=pl.artwork_url,
    )
    db.add(copy_pl)
    new_entries: list[PlaylistTrackModel] = []
    for idx, item in enumerate(entries):
        ne = PlaylistTrackModel(
            entry_id=f"pe-{uuid.uuid4().hex[:12]}",
            playlist_id=copy_pl.id,
            track_id=item.track_id,
            title=item.title,
            artist_name=item.artist_name,
            album_title=item.album_title,
            duration_ms=item.duration_ms,
            source_type=item.source_type,
            provider_id=item.provider_id,
            artwork_url=item.artwork_url,
            position=idx,
        )
        db.add(ne)
        new_entries.append(ne)
    db.commit()
    db.refresh(copy_pl)
    return _serialize_playlist(copy_pl, new_entries)


class CollaboratorIn(BaseModel):
    memberId: str = Field(..., min_length=1, max_length=64)
    role: str = Field(default="editor", pattern="^(editor|viewer)$")


class CollaboratorOut(BaseModel):
    playlistId: str
    memberId: str
    role: str
    addedAt: str


@playlists_router.get("/shared/{share_token}", response_model=PlaylistOut)
def get_shared_playlist(share_token: str, db: DBSession) -> PlaylistOut:
    pl = db.scalar(select(PlaylistModel).where(PlaylistModel.share_token == share_token))
    if not pl:
        raise HTTPException(status_code=404, detail="Shared playlist not found")
    entries = list(
        db.scalars(
            select(PlaylistTrackModel)
            .where(PlaylistTrackModel.playlist_id == pl.id)
            .order_by(PlaylistTrackModel.position.asc())
        ).all()
    )
    return _serialize_playlist(pl, entries)


@playlists_router.post("/{playlist_id}/collaborators", response_model=CollaboratorOut)
def add_collaborator(
    playlist_id: str, body: CollaboratorIn, db: DBSession, current: CurrentSession
) -> CollaboratorOut:
    user, _ = current
    pl = db.get(PlaylistModel, playlist_id)
    if not pl:
        raise HTTPException(status_code=404, detail="Playlist not found")
    if pl.owner_id != user.id:
        raise HTTPException(status_code=403, detail="Only the playlist owner can add collaborators")
    if body.memberId == user.id:
        raise HTTPException(status_code=400, detail="Owner is already a member")
    target_user = db.get(UserModel, body.memberId)
    if not target_user:
        raise HTTPException(status_code=404, detail="Target user not found")

    existing = db.scalar(
        select(CollaborativePlaylistMemberModel).where(
            CollaborativePlaylistMemberModel.playlist_id == pl.id,
            CollaborativePlaylistMemberModel.member_id == body.memberId,
        )
    )
    if existing:
        existing.role = body.role
        db.commit()
        db.refresh(existing)
        return CollaboratorOut(
            playlistId=existing.playlist_id,
            memberId=existing.member_id,
            role=existing.role,
            addedAt=existing.added_at.isoformat(),
        )

    member = CollaborativePlaylistMemberModel(
        playlist_id=pl.id,
        member_id=body.memberId,
        role=body.role,
    )
    pl.is_collaborative = True
    db.add(member)
    db.commit()
    db.refresh(member)
    return CollaboratorOut(
        playlistId=member.playlist_id,
        memberId=member.member_id,
        role=member.role,
        addedAt=member.added_at.isoformat(),
    )


@playlists_router.delete("/{playlist_id}/collaborators/{member_id}")
def remove_collaborator(
    playlist_id: str, member_id: str, db: DBSession, current: CurrentSession
) -> dict[str, bool]:
    user, _ = current
    pl = db.get(PlaylistModel, playlist_id)
    if not pl:
        raise HTTPException(status_code=404, detail="Playlist not found")
    if pl.owner_id != user.id:
        raise HTTPException(status_code=403, detail="Only the playlist owner can remove collaborators")
    member = db.scalar(
        select(CollaborativePlaylistMemberModel).where(
            CollaborativePlaylistMemberModel.playlist_id == pl.id,
            CollaborativePlaylistMemberModel.member_id == member_id,
        )
    )
    if not member:
        raise HTTPException(status_code=404, detail="Collaborator not found")
    db.delete(member)
    db.commit()
    return {"removed": True}


@playlists_router.post("/{playlist_id}/share")
def generate_share_link(
    playlist_id: str, db: DBSession, current: CurrentSession
) -> dict[str, str]:
    user, _ = current
    pl = db.get(PlaylistModel, playlist_id)
    if not pl:
        raise HTTPException(status_code=404, detail="Playlist not found")
    if pl.owner_id != user.id:
        raise HTTPException(status_code=403, detail="Only the playlist owner can share it")
    if not pl.share_token:
        pl.share_token = secrets.token_urlsafe(16)
        pl.revision += 1
        db.commit()
    return {
        "shareToken": pl.share_token,
        "status": "active",
    }


@playlists_router.delete("/{playlist_id}/share")
def revoke_share_link(
    playlist_id: str, db: DBSession, current: CurrentSession
) -> dict[str, bool]:
    user, _ = current
    pl = db.get(PlaylistModel, playlist_id)
    if not pl:
        raise HTTPException(status_code=404, detail="Playlist not found")
    if pl.owner_id != user.id:
        raise HTTPException(status_code=403, detail="Only the playlist owner can revoke share links")
    pl.share_token = None
    pl.revision += 1
    db.commit()
    return {"revoked": True}


@playlists_router.get("/{playlist_id}/export")
def export_playlist(
    playlist_id: str,
    db: DBSession,
    session_pair: OptionalSession,
    fmt: str = Query(default="json", pattern="^(json|m3u|csv)$"),
) -> dict[str, str]:
    pl = db.get(PlaylistModel, playlist_id)
    if not pl:
        raise HTTPException(status_code=404, detail="Playlist not found")
    if not _can_read_playlist(db, pl, _actor_id(session_pair)):
        raise HTTPException(status_code=403, detail="Forbidden to access this playlist")
        raise HTTPException(status_code=404, detail="Playlist not found")
    entries = list(
        db.scalars(
            select(PlaylistTrackModel)
            .where(PlaylistTrackModel.playlist_id == pl.id)
            .order_by(PlaylistTrackModel.position.asc())
        ).all()
    )
    if fmt == "m3u":
        lines = ["#EXTM3U", f"#PLAYLIST:{pl.title}"]
        for e in entries:
            lines.append(f"#EXTINF:{round(e.duration_ms / 1000)},{e.artist_name} - {e.title}")
            lines.append(f"relax://{e.provider_id}/{e.track_id}")
        return {"format": "m3u", "content": "\n".join(lines)}
    if fmt == "csv":
        buf = io.StringIO()
        writer = csv.writer(buf)
        writer.writerow(["title", "artist", "album", "durationMs", "providerId", "trackId"])
        for e in entries:
            writer.writerow([e.title, e.artist_name, e.album_title or "", e.duration_ms, e.provider_id, e.track_id])
        return {"format": "csv", "content": buf.getvalue()}
    payload = _serialize_playlist(pl, entries).model_dump()
    return {"format": "json", "content": json.dumps(payload, indent=2)}


@playlists_router.post("/import", response_model=PlaylistOut, status_code=status.HTTP_201_CREATED)
def import_playlist(
    body: PlaylistImportIn, db: DBSession, session_pair: OptionalSession
) -> PlaylistOut:
    pl = PlaylistModel(
        id=f"pl-{uuid.uuid4().hex[:12]}",
        owner_id=_actor_id(session_pair),
        title=body.title,
    )
    db.add(pl)
    entries: list[PlaylistTrackModel] = []
    for idx, t in enumerate(body.tracks):
        ne = PlaylistTrackModel(
            entry_id=f"pe-{uuid.uuid4().hex[:12]}",
            playlist_id=pl.id,
            track_id=t.trackId,
            title=t.title,
            artist_name=t.artistName,
            album_title=t.albumTitle,
            duration_ms=t.durationMs,
            source_type=t.sourceType,
            provider_id=t.providerId,
            artwork_url=t.artworkUrl,
            position=idx,
        )
        db.add(ne)
        entries.append(ne)
    db.commit()
    db.refresh(pl)
    return _serialize_playlist(pl, entries)
