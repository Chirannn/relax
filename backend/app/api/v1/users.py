import json
from datetime import UTC, datetime
from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field
from sqlalchemy import delete, select
from sqlalchemy.orm import Session

from app.database.session import get_db
from app.modules.auth.dependencies import get_current_session
from app.modules.auth.models import (
    DeviceModel,
    SecurityEventModel,
    UserModel,
    UserPrivacySettingsModel,
    UserProfileModel,
    UserSessionModel,
)
from app.modules.library.models import LikedTrackModel, PlaylistModel
from app.modules.security.service import log_security_event, verify_password

users_router = APIRouter(prefix="/users", tags=["users"])
DBSession = Annotated[Session, Depends(get_db)]
CurrentSession = Annotated[tuple[UserModel, UserSessionModel], Depends(get_current_session)]


class UserMeOut(BaseModel):
    userId: str
    email: str
    isVerified: bool
    displayName: str
    username: str | None = None
    bio: str | None = None
    artworkUrl: str | None = None
    preferredLanguage: str | None = None
    preferredRegion: str | None = None
    visibility: str
    authProvider: str = "email"
    createdAt: str | None = None


class ProfileUpdateIn(BaseModel):
    displayName: str | None = Field(default=None, min_length=1, max_length=120)
    username: str | None = Field(default=None, min_length=2, max_length=64)
    bio: str | None = Field(default=None, max_length=500)
    preferredLanguage: str | None = None
    preferredRegion: str | None = None
    visibility: str | None = Field(default=None, pattern="^(private|public)$")


class PrivacyOut(BaseModel):
    profileVisibility: str
    playlistDefaultVisibility: str
    recordListeningHistory: bool
    recordSearchHistory: bool


class DeviceOut(BaseModel):
    id: str
    name: str
    platform: str
    appVersion: str
    lastActiveAt: str


class DeviceRenameIn(BaseModel):
    name: str = Field(..., min_length=1, max_length=120)


class DeleteAccountIn(BaseModel):
    password: str = Field(..., min_length=1, max_length=256)
    confirm: bool


class MusicPreferencesOut(BaseModel):
    onboardingCompleted: bool
    onboardingVersion: int
    onboardingCurrentStep: int
    onboardingCompletedAt: str | None = None
    preferredLanguages: list[str]
    primaryLanguage: str | None = None
    favoriteArtists: list[str]
    preferredGenres: list[str]
    strictLanguageFiltering: bool
    preferencesUpdatedAt: str | None = None


class MusicPreferencesIn(BaseModel):
    onboardingCompleted: bool | None = None
    onboardingVersion: int | None = Field(default=None, ge=1, le=20)
    onboardingCurrentStep: int | None = Field(default=None, ge=1, le=3)
    preferredLanguages: list[str] | None = None
    favoriteArtists: list[str] | None = None
    preferredGenres: list[str] | None = None
    strictLanguageFiltering: bool | None = None


def _safe_str_list(raw: str | None) -> list[str]:
    if not raw:
        return []
    try:
        parsed = json.loads(raw)
        if isinstance(parsed, list):
            return [str(x).strip() for x in parsed if str(x).strip()]
    except ValueError:
        return []
    return []


@users_router.get("/me/music-preferences", response_model=MusicPreferencesOut)
def get_music_preferences(current: CurrentSession, db: DBSession) -> MusicPreferencesOut:
    user, _ = current
    profile = db.get(UserProfileModel, user.id)
    if not profile:
        return MusicPreferencesOut(
            onboardingCompleted=False,
            onboardingVersion=1,
            onboardingCurrentStep=1,
            preferredLanguages=[],
            primaryLanguage=None,
            favoriteArtists=[],
            preferredGenres=[],
            strictLanguageFiltering=True,
        )
    langs = _safe_str_list(profile.preferred_languages_json)
    if not langs and profile.preferred_language:
        langs = [profile.preferred_language]
    return MusicPreferencesOut(
        onboardingCompleted=profile.onboarding_completed,
        onboardingVersion=profile.onboarding_version,
        onboardingCurrentStep=profile.onboarding_current_step,
        onboardingCompletedAt=(
            profile.onboarding_completed_at.isoformat() if profile.onboarding_completed_at else None
        ),
        preferredLanguages=langs,
        primaryLanguage=langs[0] if langs else profile.preferred_language,
        favoriteArtists=_safe_str_list(profile.favorite_artist_ids_json),
        preferredGenres=_safe_str_list(profile.preferred_genres_json),
        strictLanguageFiltering=profile.strict_language_filtering,
        preferencesUpdatedAt=(
            profile.preferences_updated_at.isoformat() if profile.preferences_updated_at else None
        ),
    )


@users_router.put("/me/music-preferences", response_model=MusicPreferencesOut)
def update_music_preferences(
    body: MusicPreferencesIn, current: CurrentSession, db: DBSession
) -> MusicPreferencesOut:
    user, _ = current
    profile = db.get(UserProfileModel, user.id)
    if not profile:
        profile = UserProfileModel(user_id=user.id, display_name="RELAX User")
        db.add(profile)

    now = datetime.now(UTC)
    if body.preferredLanguages is not None:
        clean_langs = [x.strip() for x in body.preferredLanguages if x.strip()][:20]
        profile.preferred_languages_json = json.dumps(clean_langs)
        profile.preferred_language = clean_langs[0] if clean_langs else None
    if body.favoriteArtists is not None:
        clean_artists = [x.strip() for x in body.favoriteArtists if x.strip()][:40]
        profile.favorite_artist_ids_json = json.dumps(clean_artists)
    if body.preferredGenres is not None:
        clean_genres = [x.strip() for x in body.preferredGenres if x.strip()][:30]
        profile.preferred_genres_json = json.dumps(clean_genres)
    if body.strictLanguageFiltering is not None:
        profile.strict_language_filtering = body.strictLanguageFiltering
    if body.onboardingCurrentStep is not None:
        profile.onboarding_current_step = body.onboardingCurrentStep
    if body.onboardingVersion is not None:
        profile.onboarding_version = body.onboardingVersion
    if body.onboardingCompleted is not None:
        profile.onboarding_completed = body.onboardingCompleted
        if body.onboardingCompleted and profile.onboarding_completed_at is None:
            profile.onboarding_completed_at = now
        elif not body.onboardingCompleted:
            profile.onboarding_completed_at = None

    profile.preferences_updated_at = now
    db.commit()
    db.refresh(profile)
    return get_music_preferences(current, db)


@users_router.get("/me", response_model=UserMeOut)
def get_me(current: CurrentSession, db: DBSession) -> UserMeOut:
    user, _ = current
    profile = db.get(UserProfileModel, user.id)
    return UserMeOut(
        userId=user.id,
        email=user.email,
        isVerified=user.is_verified,
        displayName=profile.display_name if profile else "RELAX User",
        username=profile.username if profile else None,
        bio=profile.bio if profile else None,
        artworkUrl=profile.artwork_url if profile else None,
        preferredLanguage=profile.preferred_language if profile else None,
        preferredRegion=profile.preferred_region if profile else None,
        visibility=profile.visibility if profile else "private",
        authProvider=getattr(user, "auth_provider", "email") or "email",
        createdAt=user.created_at.isoformat() if getattr(user, "created_at", None) else None,
    )


@users_router.patch("/me/profile", response_model=UserMeOut)
def update_profile(body: ProfileUpdateIn, current: CurrentSession, db: DBSession) -> UserMeOut:
    user, _ = current
    profile = db.get(UserProfileModel, user.id)
    if not profile:
        profile = UserProfileModel(user_id=user.id, display_name="RELAX User")
        db.add(profile)
    if body.displayName is not None:
        profile.display_name = body.displayName.strip()
    if body.username is not None:
        profile.username = body.username.strip()
    if body.bio is not None:
        profile.bio = body.bio
    if body.preferredLanguage is not None:
        profile.preferred_language = body.preferredLanguage
    if body.preferredRegion is not None:
        profile.preferred_region = body.preferredRegion
    if body.visibility is not None:
        profile.visibility = body.visibility
    db.commit()
    db.refresh(profile)
    return get_me(current, db)


@users_router.get("/me/privacy", response_model=PrivacyOut)
def get_privacy(current: CurrentSession, db: DBSession) -> PrivacyOut:
    user, _ = current
    priv = db.get(UserPrivacySettingsModel, user.id)
    if not priv:
        priv = UserPrivacySettingsModel(user_id=user.id)
        db.add(priv)
        db.commit()
        db.refresh(priv)
    return PrivacyOut(
        profileVisibility=priv.profile_visibility,
        playlistDefaultVisibility=priv.playlist_default_visibility,
        recordListeningHistory=priv.record_listening_history,
        recordSearchHistory=priv.record_search_history,
    )


@users_router.put("/me/privacy", response_model=PrivacyOut)
def update_privacy(body: PrivacyOut, current: CurrentSession, db: DBSession) -> PrivacyOut:
    user, _ = current
    priv = db.get(UserPrivacySettingsModel, user.id)
    if not priv:
        priv = UserPrivacySettingsModel(user_id=user.id)
        db.add(priv)
    priv.profile_visibility = body.profileVisibility
    priv.playlist_default_visibility = body.playlistDefaultVisibility
    priv.record_listening_history = body.recordListeningHistory
    priv.record_search_history = body.recordSearchHistory
    db.commit()
    return body


@users_router.get("/me/devices", response_model=list[DeviceOut])
def list_devices(current: CurrentSession, db: DBSession) -> list[DeviceOut]:
    user, _ = current
    rows = db.scalars(
        select(DeviceModel)
        .where(DeviceModel.user_id == user.id)
        .order_by(DeviceModel.last_active_at.desc())
    ).all()
    return [
        DeviceOut(
            id=d.id,
            name=d.name,
            platform=d.platform,
            appVersion=d.app_version,
            lastActiveAt=d.last_active_at.isoformat(),
        )
        for d in rows
    ]


@users_router.patch("/me/devices/{device_id}", response_model=DeviceOut)
def rename_device(
    device_id: str, body: DeviceRenameIn, current: CurrentSession, db: DBSession
) -> DeviceOut:
    user, _ = current
    dev = db.get(DeviceModel, device_id)
    if not dev or dev.user_id != user.id:
        raise HTTPException(status_code=404, detail="Device not found")
    dev.name = body.name.strip()
    db.commit()
    return DeviceOut(
        id=dev.id,
        name=dev.name,
        platform=dev.platform,
        appVersion=dev.app_version,
        lastActiveAt=dev.last_active_at.isoformat(),
    )


@users_router.delete("/me/devices/{device_id}")
def remove_device(device_id: str, current: CurrentSession, db: DBSession) -> dict[str, bool]:
    user, _ = current
    dev = db.get(DeviceModel, device_id)
    if not dev or dev.user_id != user.id:
        raise HTTPException(status_code=404, detail="Device not found")
    if dev.session_id:
        sess = db.get(UserSessionModel, dev.session_id)
        if sess and sess.user_id == user.id:
            sess.revoked = True
    db.delete(dev)
    db.commit()
    return {"removed": True}


@users_router.get("/me/export")
def export_user_data(current: CurrentSession, db: DBSession) -> dict:
    user, _ = current
    profile = db.get(UserProfileModel, user.id)
    privacy = db.get(UserPrivacySettingsModel, user.id)
    devices = db.scalars(select(DeviceModel).where(DeviceModel.user_id == user.id)).all()
    playlists = db.scalars(select(PlaylistModel).where(PlaylistModel.owner_id == user.id)).all()
    liked = db.scalars(select(LikedTrackModel)).all()

    return {
        "user": {
            "id": user.id,
            "email": user.email,
            "isVerified": user.is_verified,
            "createdAt": user.created_at.isoformat(),
        },
        "profile": {
            "displayName": profile.display_name if profile else None,
            "username": profile.username if profile else None,
            "bio": profile.bio if profile else None,
        },
        "privacy": {
            "profileVisibility": privacy.profile_visibility if privacy else "private",
            "recordListeningHistory": privacy.record_listening_history if privacy else True,
            "recordSearchHistory": privacy.record_search_history if privacy else True,
        },
        "devices": [{"id": d.id, "name": d.name, "platform": d.platform} for d in devices],
        "playlists": [{"id": p.id, "title": p.title, "visibility": p.visibility} for p in playlists],
        "likedTracksCount": len(liked),
    }


@users_router.get("/me/security-events")
def list_security_events(current: CurrentSession, db: DBSession) -> list[dict]:
    user, _ = current
    rows = db.scalars(
        select(SecurityEventModel)
        .where(SecurityEventModel.user_id == user.id)
        .order_by(SecurityEventModel.created_at.desc())
        .limit(30)
    ).all()
    return [
        {
            "id": e.id,
            "eventType": e.event_type,
            "detail": e.detail,
            "createdAt": e.created_at.isoformat(),
        }
        for e in rows
    ]


@users_router.post("/me/delete")
def delete_account(body: DeleteAccountIn, current: CurrentSession, db: DBSession) -> dict[str, bool]:
    user, _ = current
    if not body.confirm:
        raise HTTPException(status_code=400, detail="Explicit deletion confirmation is required.")
    if not verify_password(body.password, user.password_hash):
        raise HTTPException(status_code=401, detail="Password verification failed.")

    log_security_event(db, "ACCOUNT_DELETED", user_id=user.id)
    db.execute(delete(PlaylistModel).where(PlaylistModel.owner_id == user.id))
    db.delete(user)
    db.commit()
    return {"deleted": True}
