import json
import uuid
from typing import Annotated

import httpx
from fastapi import APIRouter, Depends, HTTPException, Query
from pydantic import BaseModel, Field
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.database.session import get_db
from app.modules.auth.dependencies import get_optional_session
from app.modules.auth.models import UserModel, UserSessionModel
from app.modules.podcasts.models import (
    AudiobookChapterModel,
    AudiobookModel,
    PodcastEpisodeModel,
    PodcastSubscriptionModel,
    SpokenAudioBookmarkModel,
    SpokenAudioProgressModel,
)
from app.modules.podcasts.rss import (
    export_opml,
    parse_opml,
    parse_rss_feed,
    validate_public_http_url,
)

podcasts_router = APIRouter(prefix="/podcasts", tags=["podcasts"])
audiobooks_router = APIRouter(prefix="/audiobooks", tags=["audiobooks"])
spoken_audio_router = APIRouter(prefix="/spoken-audio", tags=["spoken-audio"])

DBSession = Annotated[Session, Depends(get_db)]
OptionalSession = Annotated[tuple[UserModel, UserSessionModel] | None, Depends(get_optional_session)]


def _actor_id(session_pair: tuple[UserModel, UserSessionModel] | None) -> str:
    return session_pair[0].id if session_pair else "local-user"


class RssFeedIn(BaseModel):
    feedUrl: str = Field(..., min_length=8, max_length=1000)


class OpmlImportIn(BaseModel):
    opmlXml: str = Field(..., min_length=10, max_length=2000000)


class AudiobookChapterIn(BaseModel):
    title: str = Field(..., min_length=1, max_length=255)
    index: int = Field(..., ge=0)
    startMs: int = Field(default=0, ge=0)
    durationMs: int = Field(default=0, ge=0)
    sourceUri: str = Field(..., min_length=1)


class AudiobookCreateIn(BaseModel):
    title: str = Field(..., min_length=1, max_length=255)
    author: str | None = None
    narrator: str | None = None
    genre: str | None = None
    language: str | None = None
    sourceType: str = Field(default="local", pattern="^(local|librivox|archive)$")
    chapters: list[AudiobookChapterIn] = Field(default_factory=list)


class SpokenProgressIn(BaseModel):
    contentId: str = Field(..., min_length=1, max_length=128)
    contentType: str = Field(..., pattern="^(podcast_episode|audiobook)$")
    title: str = Field(..., min_length=1, max_length=255)
    chapterIndex: int | None = None
    positionMs: int = Field(..., ge=0)
    durationMs: int = Field(..., ge=0)
    completed: bool = False


class BookmarkCreateIn(BaseModel):
    contentId: str = Field(..., min_length=1, max_length=128)
    chapterIndex: int | None = None
    positionMs: int = Field(..., ge=0)
    title: str = Field(..., min_length=1, max_length=255)
    note: str | None = None


@podcasts_router.get("/discover")
async def discover_podcasts(q: str = Query(default="technology", max_length=120)) -> list[dict[str, object]]:
    try:
        async with httpx.AsyncClient(timeout=6.0) as client:
            resp = await client.get(
                "https://itunes.apple.com/search",
                params={"media": "podcast", "term": q, "limit": 12},
            )
            if resp.status_code != 200:
                return []
            items = resp.json().get("results", [])
            return [
                {
                    "id": f"itunes-{item.get('collectionId')}",
                    "title": item.get("collectionName", "Podcast"),
                    "author": item.get("artistName"),
                    "feedUrl": item.get("feedUrl"),
                    "artworkUrl": item.get("artworkUrl600") or item.get("artworkUrl100"),
                    "categories": item.get("genres", []),
                    "subscribed": False,
                    "episodes": [],
                }
                for item in items
                if item.get("feedUrl")
            ]
    except (httpx.HTTPError, ValueError):
        return []


@podcasts_router.post("/feeds/preview")
async def preview_rss_feed(body: RssFeedIn) -> dict[str, object]:
    try:
        safe_url = validate_public_http_url(body.feedUrl)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc

    try:
        async with httpx.AsyncClient(timeout=8.0, follow_redirects=False) as client:
            resp = await client.get(safe_url)
            if resp.is_redirect and resp.headers.get("location"):
                next_url = validate_public_http_url(resp.headers["location"])
                resp = await client.get(next_url)
            resp.raise_for_status()
            parsed = parse_rss_feed(resp.text)
    except (httpx.HTTPError, ValueError) as exc:
        raise HTTPException(status_code=400, detail=f"Invalid RSS feed: {exc}") from exc

    return {
        "feedUrl": safe_url,
        "title": parsed.title,
        "author": parsed.author,
        "description": parsed.description,
        "artworkUrl": parsed.artwork_url,
        "language": parsed.language,
        "categories": parsed.categories,
        "explicit": parsed.explicit,
        "episodeCount": len(parsed.episodes),
    }


@podcasts_router.post("/subscriptions")
async def subscribe_rss_feed(
    body: RssFeedIn, db: DBSession, session_pair: OptionalSession
) -> dict[str, object]:
    actor = _actor_id(session_pair)
    try:
        safe_url = validate_public_http_url(body.feedUrl)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc

    existing = db.scalar(
        select(PodcastSubscriptionModel).where(
            PodcastSubscriptionModel.actor_id == actor,
            PodcastSubscriptionModel.feed_url == safe_url,
        )
    )
    if existing:
        raise HTTPException(status_code=409, detail="Already subscribed to this podcast feed.")

    try:
        async with httpx.AsyncClient(timeout=8.0, follow_redirects=False) as client:
            resp = await client.get(safe_url)
            resp.raise_for_status()
            parsed = parse_rss_feed(resp.text)
    except (httpx.HTTPError, ValueError) as exc:
        raise HTTPException(status_code=400, detail=f"Failed to parse RSS feed: {exc}") from exc

    sub = PodcastSubscriptionModel(
        id=f"pod-{uuid.uuid4().hex[:12]}",
        actor_id=actor,
        feed_url=safe_url,
        title=parsed.title,
        author=parsed.author,
        description=parsed.description,
        artwork_url=parsed.artwork_url,
        language=parsed.language,
        categories_json=json.dumps(parsed.categories),
        explicit=parsed.explicit,
        etag=resp.headers.get("etag"),
        last_modified=resp.headers.get("last-modified"),
    )
    db.add(sub)
    for ep in parsed.episodes[:50]:
        db.add(
            PodcastEpisodeModel(
                id=f"ep-{uuid.uuid4().hex[:12]}",
                subscription_id=sub.id,
                guid=ep.guid,
                title=ep.title,
                description=ep.description,
                published_at=ep.published_at,
                duration_ms=ep.duration_ms,
                audio_url=ep.audio_url,
                artwork_url=ep.artwork_url,
                explicit=ep.explicit,
            )
        )
    db.commit()
    return {"id": sub.id, "title": sub.title, "episodeCount": min(50, len(parsed.episodes))}


@podcasts_router.get("/subscriptions")
def list_subscriptions(db: DBSession, session_pair: OptionalSession) -> list[dict[str, object]]:
    actor = _actor_id(session_pair)
    subs = list(
        db.scalars(
            select(PodcastSubscriptionModel).where(PodcastSubscriptionModel.actor_id == actor)
        ).all()
    )
    result: list[dict[str, object]] = []
    for sub in subs:
        eps = list(
            db.scalars(
                select(PodcastEpisodeModel).where(PodcastEpisodeModel.subscription_id == sub.id)
            ).all()
        )
        result.append(
            {
                "id": sub.id,
                "title": sub.title,
                "author": sub.author,
                "description": sub.description,
                "feedUrl": sub.feed_url,
                "artworkUrl": sub.artwork_url,
                "language": sub.language,
                "categories": json.loads(sub.categories_json),
                "subscribed": True,
                "episodes": [
                    {
                        "id": e.id,
                        "podcastId": sub.id,
                        "guid": e.guid,
                        "title": e.title,
                        "description": e.description,
                        "publishedAt": e.published_at,
                        "durationMs": e.duration_ms,
                        "audioUrl": e.audio_url,
                        "artworkUrl": e.artwork_url,
                        "explicit": e.explicit,
                    }
                    for e in eps
                ],
            }
        )
    return result


@podcasts_router.post("/opml/import")
def import_opml_subscriptions(body: OpmlImportIn) -> dict[str, object]:
    try:
        feeds = parse_opml(body.opmlXml)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    return {"feeds": feeds, "count": len(feeds)}


@podcasts_router.get("/opml/export")
def export_opml_subscriptions(db: DBSession, session_pair: OptionalSession) -> dict[str, str]:
    actor = _actor_id(session_pair)
    subs = list(
        db.scalars(
            select(PodcastSubscriptionModel).where(PodcastSubscriptionModel.actor_id == actor)
        ).all()
    )
    xml_out = export_opml([(s.title, s.feed_url) for s in subs])
    return {"opmlXml": xml_out}


@audiobooks_router.get("/discover")
async def discover_public_domain_audiobooks(
    q: str = Query(default="", max_length=120),
) -> list[dict[str, object]]:
    try:
        params: dict[str, str | int] = {"format": "json", "limit": 10}
        if q.strip():
            params["title"] = f"^{q.strip()}"
        async with httpx.AsyncClient(timeout=6.0) as client:
            resp = await client.get("https://librivox.org/api/feed/audiobooks", params=params)
            if resp.status_code != 200:
                return []
            books = resp.json().get("books", [])
            return [
                {
                    "id": f"librivox-{b.get('id')}",
                    "title": b.get("title", "Audiobook"),
                    "author": ", ".join(
                        f"{a.get('first_name', '')} {a.get('last_name', '')}".strip()
                        for a in b.get("authors", [])
                    )
                    or None,
                    "description": b.get("description"),
                    "language": b.get("language"),
                    "totalDurationMs": int(b.get("totaltimesecs", 0)) * 1000,
                    "chapters": [],
                    "sourceType": "librivox",
                    "attribution": "Public Domain recording via LibriVox (librivox.org)",
                }
                for b in books
            ]
    except (httpx.HTTPError, ValueError):
        return []


@audiobooks_router.post("/library")
def create_audiobook_entry(
    body: AudiobookCreateIn, db: DBSession, session_pair: OptionalSession
) -> dict[str, object]:
    actor = _actor_id(session_pair)
    total_dur = sum(c.durationMs for c in body.chapters)
    book = AudiobookModel(
        id=f"bk-{uuid.uuid4().hex[:12]}",
        actor_id=actor,
        title=body.title,
        author=body.author,
        narrator=body.narrator,
        genre=body.genre,
        language=body.language,
        total_duration_ms=total_dur,
        source_type=body.sourceType,
    )
    db.add(book)
    for c in body.chapters:
        db.add(
            AudiobookChapterModel(
                id=f"ch-{uuid.uuid4().hex[:12]}",
                book_id=book.id,
                title=c.title,
                chapter_index=c.index,
                start_ms=c.startMs,
                duration_ms=c.durationMs,
                source_uri=c.sourceUri,
            )
        )
    db.commit()
    return {"id": book.id, "title": book.title, "chapterCount": len(body.chapters)}


@audiobooks_router.get("/library")
def list_audiobooks(db: DBSession, session_pair: OptionalSession) -> list[dict[str, object]]:
    actor = _actor_id(session_pair)
    books = list(
        db.scalars(select(AudiobookModel).where(AudiobookModel.actor_id == actor)).all()
    )
    out: list[dict[str, object]] = []
    for b in books:
        chapters = list(
            db.scalars(
                select(AudiobookChapterModel)
                .where(AudiobookChapterModel.book_id == b.id)
                .order_by(AudiobookChapterModel.chapter_index.asc())
            ).all()
        )
        out.append(
            {
                "id": b.id,
                "title": b.title,
                "author": b.author,
                "narrator": b.narrator,
                "genre": b.genre,
                "language": b.language,
                "totalDurationMs": b.total_duration_ms,
                "sourceType": b.source_type,
                "chapters": [
                    {
                        "id": ch.id,
                        "bookId": b.id,
                        "title": ch.title,
                        "index": ch.chapter_index,
                        "startMs": ch.start_ms,
                        "durationMs": ch.duration_ms,
                        "sourceUri": ch.source_uri,
                    }
                    for ch in chapters
                ],
            }
        )
    return out


@spoken_audio_router.put("/progress")
def upsert_spoken_progress(
    body: SpokenProgressIn, db: DBSession, session_pair: OptionalSession
) -> dict[str, object]:
    actor = _actor_id(session_pair)
    row = db.scalar(
        select(SpokenAudioProgressModel).where(
            SpokenAudioProgressModel.actor_id == actor,
            SpokenAudioProgressModel.content_id == body.contentId,
        )
    )
    if not row:
        row = SpokenAudioProgressModel(
            actor_id=actor,
            content_id=body.contentId,
            content_type=body.contentType,
            title=body.title,
            chapter_index=body.chapterIndex,
            position_ms=body.positionMs,
            duration_ms=body.durationMs,
            completed=body.completed,
        )
        db.add(row)
    else:
        row.position_ms = body.positionMs
        row.chapter_index = body.chapterIndex
        row.duration_ms = body.durationMs
        row.completed = body.completed
    db.commit()
    return {"contentId": row.content_id, "positionMs": row.position_ms, "completed": row.completed}


@spoken_audio_router.get("/continue-listening")
def get_continue_listening(db: DBSession, session_pair: OptionalSession) -> list[dict[str, object]]:
    actor = _actor_id(session_pair)
    rows = list(
        db.scalars(
            select(SpokenAudioProgressModel)
            .where(
                SpokenAudioProgressModel.actor_id == actor,
                SpokenAudioProgressModel.completed.is_(False),
            )
            .order_by(SpokenAudioProgressModel.updated_at.desc())
            .limit(20)
        ).all()
    )
    return [
        {
            "contentId": r.content_id,
            "contentType": r.content_type,
            "title": r.title,
            "chapterIndex": r.chapter_index,
            "positionMs": r.position_ms,
            "durationMs": r.duration_ms,
            "completed": r.completed,
        }
        for r in rows
    ]


@spoken_audio_router.post("/bookmarks")
def create_bookmark(
    body: BookmarkCreateIn, db: DBSession, session_pair: OptionalSession
) -> dict[str, object]:
    actor = _actor_id(session_pair)
    bm = SpokenAudioBookmarkModel(
        id=f"bm-{uuid.uuid4().hex[:12]}",
        actor_id=actor,
        content_id=body.contentId,
        chapter_index=body.chapterIndex,
        position_ms=body.positionMs,
        title=body.title,
        note=body.note,
    )
    db.add(bm)
    db.commit()
    return {
        "id": bm.id,
        "contentId": bm.content_id,
        "chapterIndex": bm.chapter_index,
        "positionMs": bm.position_ms,
        "title": bm.title,
        "note": bm.note,
    }


@spoken_audio_router.get("/bookmarks/{content_id}")
def list_bookmarks(
    content_id: str, db: DBSession, session_pair: OptionalSession
) -> list[dict[str, object]]:
    actor = _actor_id(session_pair)
    rows = list(
        db.scalars(
            select(SpokenAudioBookmarkModel).where(
                SpokenAudioBookmarkModel.actor_id == actor,
                SpokenAudioBookmarkModel.content_id == content_id,
            )
        ).all()
    )
    return [
        {
            "id": r.id,
            "contentId": r.content_id,
            "chapterIndex": r.chapter_index,
            "positionMs": r.position_ms,
            "title": r.title,
            "note": r.note,
        }
        for r in rows
    ]
