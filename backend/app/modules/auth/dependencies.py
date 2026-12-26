from datetime import UTC, datetime
from typing import Annotated

from fastapi import Cookie, Depends, Header, HTTPException, status
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.database.session import get_db
from app.modules.auth.models import UserModel, UserSessionModel
from app.modules.security.service import hash_token

DBSession = Annotated[Session, Depends(get_db)]


def _extract_token(
    authorization: str | None,
    relax_session: str | None,
) -> str | None:
    if authorization and authorization.lower().startswith("bearer "):
        return authorization.split(" ", 1)[1].strip()
    if relax_session:
        return relax_session.strip()
    return None


def _resolve_session_user(db: Session, raw_token: str | None) -> tuple[UserModel, UserSessionModel] | None:
    if not raw_token:
        return None
    th = hash_token(raw_token)
    session = db.scalar(select(UserSessionModel).where(UserSessionModel.token_hash == th))
    if not session or session.revoked:
        return None
    now = datetime.now(UTC)
    exp = session.expires_at
    if exp.tzinfo is None:
        exp = exp.replace(tzinfo=UTC)
    if exp <= now:
        return None
    user = db.get(UserModel, session.user_id)
    if not user or not user.is_active:
        return None
    session.last_active_at = now
    db.commit()
    return user, session


def get_current_session(
    db: DBSession,
    authorization: Annotated[str | None, Header()] = None,
    relax_session: Annotated[str | None, Cookie()] = None,
) -> tuple[UserModel, UserSessionModel]:
    raw = _extract_token(authorization, relax_session)
    resolved = _resolve_session_user(db, raw)
    if not resolved:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Authentication required",
        )
    return resolved


def get_optional_session(
    db: DBSession,
    authorization: Annotated[str | None, Header()] = None,
    relax_session: Annotated[str | None, Cookie()] = None,
) -> tuple[UserModel, UserSessionModel] | None:
    raw = _extract_token(authorization, relax_session)
    return _resolve_session_user(db, raw)
