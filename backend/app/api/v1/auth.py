import os
import uuid
from datetime import UTC, datetime, timedelta
from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, Request, Response, status
from google.auth.transport import requests as google_requests
from google.oauth2 import id_token as google_id_token
from pydantic import BaseModel, Field
from sqlalchemy import select, update
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.database.session import get_db
from app.modules.auth.dependencies import get_current_session
from app.modules.auth.models import (
    DeviceModel,
    EmailVerificationTokenModel,
    PasswordResetTokenModel,
    UserModel,
    UserPrivacySettingsModel,
    UserProfileModel,
    UserSessionModel,
)
from app.modules.security.service import (
    auth_rate_limiter,
    generate_secure_token,
    hash_password,
    hash_token,
    is_email_delivery_configured,
    log_security_event,
    verify_password,
)

auth_router = APIRouter(prefix="/auth", tags=["auth"])
DBSession = Annotated[Session, Depends(get_db)]
CurrentSession = Annotated[tuple[UserModel, UserSessionModel], Depends(get_current_session)]


class RegisterIn(BaseModel):
    displayName: str = Field(..., min_length=1, max_length=120)
    email: str = Field(..., min_length=5, max_length=255)
    password: str = Field(..., min_length=8, max_length=256)
    passwordConfirm: str = Field(..., min_length=8, max_length=256)
    acceptTerms: bool
    deviceName: str = Field(default="Web Browser", max_length=120)
    platform: str = Field(default="web", max_length=32)


class LoginIn(BaseModel):
    email: str = Field(..., min_length=3, max_length=255)
    password: str = Field(..., min_length=1, max_length=256)
    rememberMe: bool = True
    deviceName: str = Field(default="Web Browser", max_length=120)
    platform: str = Field(default="web", max_length=32)


class AuthResponseOut(BaseModel):
    userId: str
    displayName: str
    email: str
    isVerified: bool
    sessionId: str
    accessToken: str
    expiresAt: str
    emailDeliveryConfigured: bool


class VerifyEmailIn(BaseModel):
    token: str = Field(..., min_length=8, max_length=256)


class ForgotPasswordIn(BaseModel):
    email: str = Field(..., min_length=3, max_length=255)


class ResetPasswordIn(BaseModel):
    token: str = Field(..., min_length=8, max_length=256)
    newPassword: str = Field(..., min_length=8, max_length=256)


class ChangePasswordIn(BaseModel):
    currentPassword: str = Field(..., min_length=1, max_length=256)
    newPassword: str = Field(..., min_length=8, max_length=256)


class SessionOut(BaseModel):
    id: str
    deviceName: str
    platform: str
    revoked: bool
    lastActiveAt: str
    expiresAt: str
    isCurrent: bool


class RevokeSessionIn(BaseModel):
    sessionId: str | None = None
    revokeAll: bool = False


class GoogleIdTokenIn(BaseModel):
    idToken: str = Field(..., min_length=20, max_length=4096)
    nonce: str | None = Field(default=None, max_length=256)
    rememberMe: bool = True
    deviceName: str = Field(default="Web Browser", max_length=120)
    platform: str = Field(default="web", max_length=32)


@auth_router.get("/google/status")
def get_google_auth_status() -> dict[str, object]:
    settings = get_settings()
    configured = bool(settings.google_client_id.strip())
    return {
        "configured": configured,
        "clientId": settings.google_client_id.strip() if configured else None,
    }


@auth_router.post("/google/token", response_model=AuthResponseOut)
def login_with_google_token(
    body: GoogleIdTokenIn,
    request: Request,
    response: Response,
    db: DBSession,
) -> AuthResponseOut:
    settings = get_settings()
    client_id = settings.google_client_id.strip()
    if not client_id:
        raise HTTPException(
            status_code=503,
            detail="Google Sign-In is not configured on this server (missing GOOGLE_CLIENT_ID).",
        )

    client_ip = request.client.host if request.client else "unknown"
    if not auth_rate_limiter.check_and_record(f"google:{client_ip}"):
        raise HTTPException(status_code=429, detail="Too many authentication attempts. Try again later.")

    try:
        claims = google_id_token.verify_oauth2_token(
            body.idToken,
            google_requests.Request(),
            client_id,
        )
    except ValueError as exc:
        raise HTTPException(status_code=401, detail="Invalid or expired Google ID token.") from exc

    iss = str(claims.get("iss", ""))
    sub = str(claims.get("sub", "")).strip()
    email = str(claims.get("email", "")).strip().lower()
    email_verified = bool(claims.get("email_verified"))
    token_nonce = claims.get("nonce")

    if iss not in ("accounts.google.com", "https://accounts.google.com"):
        raise HTTPException(status_code=401, detail="Invalid Google token issuer.")
    if body.nonce and token_nonce != body.nonce:
        raise HTTPException(status_code=401, detail="Google token nonce mismatch.")
    if not sub or not email or not email_verified:
        raise HTTPException(status_code=401, detail="Verified Google account identity is required.")

    user = db.scalar(select(UserModel).where(UserModel.google_sub == sub))
    if not user:
        existing_email_user = db.scalar(select(UserModel).where(UserModel.email == email))
        if existing_email_user:
            raise HTTPException(
                status_code=409,
                detail="An existing account uses this email. Sign in with your password to link Google.",
            )
        user = UserModel(
            id=f"usr_{uuid.uuid4().hex[:16]}",
            email=email,
            password_hash=hash_password(generate_secure_token(32)),
            google_sub=sub,
            auth_provider="google",
            is_verified=True,
            is_active=True,
        )
        db.add(user)
        db.flush()
        display_name = str(claims.get("name") or email.split("@", 1)[0])[:120]
        db.add(
            UserProfileModel(
                user_id=user.id,
                display_name=display_name,
                artwork_url=str(claims.get("picture") or "") or None,
                visibility="private",
            )
        )
        db.add(UserPrivacySettingsModel(user_id=user.id))

    if not user.is_active:
        raise HTTPException(status_code=403, detail="Account is disabled.")

    sess, raw_token = _issue_session(db, response, user, body.deviceName, body.platform, body.rememberMe)
    log_security_event(db, "google_login_success", user_id=user.id, detail=f"ip:{client_ip}")
    db.commit()
    profile = db.scalar(select(UserProfileModel).where(UserProfileModel.user_id == user.id))
    return AuthResponseOut(
        userId=user.id,
        displayName=profile.display_name if profile else user.email,
        email=user.email,
        isVerified=user.is_verified,
        sessionId=sess.id,
        accessToken=raw_token,
        expiresAt=sess.expires_at.isoformat(),
        emailDeliveryConfigured=is_email_delivery_configured(),
    )


def _normalize_email(email: str) -> str:
    clean = email.strip().lower()
    if "@" not in clean or "." not in clean.split("@", 1)[1]:
        raise HTTPException(status_code=400, detail="Valid email address is required.")
    return clean


def _issue_session(
    db: Session,
    response: Response,
    user: UserModel,
    device_name: str,
    platform: str,
    remember_me: bool,
) -> tuple[UserSessionModel, str]:
    settings = get_settings()
    ttl_hours = settings.session_ttl_hours if remember_me else 24
    raw_token = generate_secure_token(32)
    now = datetime.now(UTC)
    exp = now + timedelta(hours=ttl_hours)

    sess = UserSessionModel(
        id=f"sess-{uuid.uuid4().hex[:16]}",
        user_id=user.id,
        token_hash=hash_token(raw_token),
        device_name=device_name,
        platform=platform,
        expires_at=exp,
    )
    db.add(sess)
    db.flush()
    db.add(
        DeviceModel(
            id=f"dev-{uuid.uuid4().hex[:12]}",
            user_id=user.id,
            name=device_name,
            platform=platform,
            session_id=sess.id,
        )
    )
    is_secure_cookie = (not settings.debug) or bool(os.environ.get("VERCEL"))
    response.set_cookie(
        key="relax_session",
        value=raw_token,
        httponly=True,
        samesite="lax",
        secure=is_secure_cookie,
        max_age=ttl_hours * 3600,
    )
    return sess, raw_token


@auth_router.post("/register", response_model=AuthResponseOut, status_code=status.HTTP_201_CREATED)
def register(body: RegisterIn, request: Request, response: Response, db: DBSession) -> AuthResponseOut:
    client_ip = request.client.host if request.client else "unknown"
    if not auth_rate_limiter.check_and_record(f"reg:{client_ip}"):
        raise HTTPException(status_code=429, detail="Too many registration attempts. Try again shortly.")
    if not body.acceptTerms:
        raise HTTPException(status_code=400, detail="Terms and privacy policy acceptance is required.")
    if body.password != body.passwordConfirm:
        raise HTTPException(status_code=400, detail="Passwords do not match.")

    email = _normalize_email(body.email)
    existing = db.scalar(select(UserModel).where(UserModel.email == email))
    if existing:
        raise HTTPException(status_code=409, detail="An account with this email already exists.")

    user = UserModel(
        id=f"usr-{uuid.uuid4().hex[:12]}",
        email=email,
        password_hash=hash_password(body.password),
        is_verified=False,
    )
    profile = UserProfileModel(user_id=user.id, display_name=body.displayName.strip())
    privacy = UserPrivacySettingsModel(user_id=user.id)
    db.add(user)
    db.flush()
    db.add(profile)
    db.add(privacy)

    # Create verification token hash (live delivery requires SMTP configuration)
    raw_verify = generate_secure_token(24)
    db.add(
        EmailVerificationTokenModel(
            user_id=user.id,
            token_hash=hash_token(raw_verify),
            expires_at=datetime.now(UTC) + timedelta(hours=24),
        )
    )

    sess, raw_token = _issue_session(db, response, user, body.deviceName, body.platform, True)
    log_security_event(db, "USER_REGISTERED", user_id=user.id, detail=f"platform={body.platform}")
    db.commit()

    return AuthResponseOut(
        userId=user.id,
        displayName=profile.display_name,
        email=user.email,
        isVerified=user.is_verified,
        sessionId=sess.id,
        accessToken=raw_token,
        expiresAt=sess.expires_at.isoformat(),
        emailDeliveryConfigured=is_email_delivery_configured(),
    )


@auth_router.post("/login", response_model=AuthResponseOut)
def login(body: LoginIn, request: Request, response: Response, db: DBSession) -> AuthResponseOut:
    client_ip = request.client.host if request.client else "unknown"
    if not auth_rate_limiter.check_and_record(f"login:{client_ip}"):
        raise HTTPException(status_code=429, detail="Too many login attempts. Try again shortly.")

    email = _normalize_email(body.email)
    user = db.scalar(select(UserModel).where(UserModel.email == email))
    if not user or not user.is_active or not verify_password(body.password, user.password_hash):
        log_security_event(db, "LOGIN_FAILED", user_id=user.id if user else None)
        db.commit()
        raise HTTPException(status_code=401, detail="Invalid email or password.")

    profile = db.get(UserProfileModel, user.id)
    sess, raw_token = _issue_session(db, response, user, body.deviceName, body.platform, body.rememberMe)
    log_security_event(db, "LOGIN_SUCCEEDED", user_id=user.id, detail=f"session={sess.id}")
    db.commit()

    return AuthResponseOut(
        userId=user.id,
        displayName=profile.display_name if profile else "RELAX User",
        email=user.email,
        isVerified=user.is_verified,
        sessionId=sess.id,
        accessToken=raw_token,
        expiresAt=sess.expires_at.isoformat(),
        emailDeliveryConfigured=is_email_delivery_configured(),
    )


@auth_router.post("/logout")
def logout(current: CurrentSession, response: Response, db: DBSession) -> dict[str, bool]:
    user, session = current
    session.revoked = True
    log_security_event(db, "LOGOUT", user_id=user.id, detail=f"session={session.id}")
    db.commit()
    response.delete_cookie("relax_session")
    return {"loggedOut": True}


@auth_router.post("/refresh", response_model=AuthResponseOut)
def refresh_session(current: CurrentSession, response: Response, db: DBSession) -> AuthResponseOut:
    user, old_session = current
    old_session.revoked = True
    profile = db.get(UserProfileModel, user.id)
    new_sess, raw_token = _issue_session(
        db, response, user, old_session.device_name, old_session.platform, True
    )
    log_security_event(db, "SESSION_ROTATED", user_id=user.id, detail=f"new={new_sess.id}")
    db.commit()
    return AuthResponseOut(
        userId=user.id,
        displayName=profile.display_name if profile else "RELAX User",
        email=user.email,
        isVerified=user.is_verified,
        sessionId=new_sess.id,
        accessToken=raw_token,
        expiresAt=new_sess.expires_at.isoformat(),
        emailDeliveryConfigured=is_email_delivery_configured(),
    )


@auth_router.post("/verify-email")
def verify_email(body: VerifyEmailIn, db: DBSession) -> dict[str, bool]:
    th = hash_token(body.token)
    rec = db.scalar(select(EmailVerificationTokenModel).where(EmailVerificationTokenModel.token_hash == th))
    now = datetime.now(UTC)
    if not rec or rec.used:
        raise HTTPException(status_code=400, detail="Invalid or already used verification token.")
    exp = rec.expires_at if rec.expires_at.tzinfo else rec.expires_at.replace(tzinfo=UTC)
    if exp <= now:
        raise HTTPException(status_code=400, detail="Verification token expired.")

    user = db.get(UserModel, rec.user_id)
    if not user:
        raise HTTPException(status_code=404, detail="User not found.")
    rec.used = True
    user.is_verified = True
    log_security_event(db, "EMAIL_VERIFIED", user_id=user.id)
    db.commit()
    return {"verified": True}


@auth_router.post("/forgot-password")
def forgot_password(body: ForgotPasswordIn, request: Request, db: DBSession) -> dict[str, str | bool]:
    client_ip = request.client.host if request.client else "unknown"
    if not auth_rate_limiter.check_and_record(f"forgot:{client_ip}"):
        raise HTTPException(status_code=429, detail="Too many requests. Try again shortly.")

    email = _normalize_email(body.email)
    user = db.scalar(select(UserModel).where(UserModel.email == email))
    if user:
        raw_reset = generate_secure_token(24)
        db.add(
            PasswordResetTokenModel(
                user_id=user.id,
                token_hash=hash_token(raw_reset),
                expires_at=datetime.now(UTC) + timedelta(hours=1),
            )
        )
        log_security_event(db, "PASSWORD_RECOVERY_REQUESTED", user_id=user.id)
        db.commit()

    return {
        "message": "If that email is registered, recovery instructions have been queued.",
        "emailDeliveryConfigured": is_email_delivery_configured(),
    }


@auth_router.post("/reset-password")
def reset_password(body: ResetPasswordIn, db: DBSession) -> dict[str, bool]:
    th = hash_token(body.token)
    rec = db.scalar(select(PasswordResetTokenModel).where(PasswordResetTokenModel.token_hash == th))
    now = datetime.now(UTC)
    if not rec or rec.used:
        raise HTTPException(status_code=400, detail="Invalid or used reset token.")
    exp = rec.expires_at if rec.expires_at.tzinfo else rec.expires_at.replace(tzinfo=UTC)
    if exp <= now:
        raise HTTPException(status_code=400, detail="Reset token expired.")

    user = db.get(UserModel, rec.user_id)
    if not user:
        raise HTTPException(status_code=404, detail="User not found.")

    rec.used = True
    user.password_hash = hash_password(body.newPassword)
    db.execute(
        update(UserSessionModel).where(UserSessionModel.user_id == user.id).values(revoked=True)
    )
    log_security_event(db, "PASSWORD_RESET_COMPLETED", user_id=user.id)
    db.commit()
    return {"reset": True}


@auth_router.post("/change-password")
def change_password(body: ChangePasswordIn, current: CurrentSession, db: DBSession) -> dict[str, bool]:
    user, session = current
    if not verify_password(body.currentPassword, user.password_hash):
        raise HTTPException(status_code=401, detail="Current password is incorrect.")
    user.password_hash = hash_password(body.newPassword)
    db.execute(
        update(UserSessionModel)
        .where(UserSessionModel.user_id == user.id, UserSessionModel.id != session.id)
        .values(revoked=True)
    )
    log_security_event(db, "PASSWORD_CHANGED", user_id=user.id)
    db.commit()
    return {"changed": True}


@auth_router.get("/sessions", response_model=list[SessionOut])
def list_sessions(current: CurrentSession, db: DBSession) -> list[SessionOut]:
    user, active_session = current
    rows = db.scalars(
        select(UserSessionModel)
        .where(UserSessionModel.user_id == user.id, UserSessionModel.revoked.is_(False))
        .order_by(UserSessionModel.last_active_at.desc())
    ).all()
    return [
        SessionOut(
            id=s.id,
            deviceName=s.device_name,
            platform=s.platform,
            revoked=s.revoked,
            lastActiveAt=s.last_active_at.isoformat(),
            expiresAt=s.expires_at.isoformat(),
            isCurrent=s.id == active_session.id,
        )
        for s in rows
    ]


@auth_router.post("/sessions/revoke")
def revoke_sessions(body: RevokeSessionIn, current: CurrentSession, db: DBSession) -> dict[str, int]:
    user, active_session = current
    if body.revokeAll:
        res = db.execute(
            update(UserSessionModel)
            .where(UserSessionModel.user_id == user.id, UserSessionModel.revoked.is_(False))
            .values(revoked=True)
        )
        log_security_event(db, "ALL_SESSIONS_REVOKED", user_id=user.id)
        db.commit()
        return {"revokedCount": res.rowcount or 0}

    target_id = body.sessionId or active_session.id
    target = db.get(UserSessionModel, target_id)
    if not target or target.user_id != user.id:
        raise HTTPException(status_code=404, detail="Session not found")
    target.revoked = True
    log_security_event(db, "SESSION_REVOKED", user_id=user.id, detail=f"session={target.id}")
    db.commit()
    return {"revokedCount": 1}
