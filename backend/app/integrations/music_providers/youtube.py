import json
import re
import time
import xml.etree.ElementTree as ET
from urllib.parse import parse_qs, urlparse

import httpx

from app.integrations.music_providers.base import (
    BaseMusicProvider,
    NormalizedArtistSummary,
    NormalizedTrack,
    ProviderCapabilitiesSchema,
    ProviderHealthResult,
    StreamResolutionSchema,
)
from app.modules.music_metadata.artist_classifier import (
    extract_youtube_artists,
    is_compilation_or_non_song,
    normalize_song_display_title,
)

YOUTUBE_API_BASE = "https://www.googleapis.com/youtube/v3"

OFFICIAL_CHANNEL_HINTS = (
    " - topic",
    "vevo",
    "official",
    "records",
    "music",
    "sony",
    "t-series",
    "think music",
    "aditya music",
    "lahari",
    "saregama",
    "zee music",
)

ISO_DURATION_RE = re.compile(r"PT(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?")
VIDEO_ID_RE = re.compile(r"^[A-Za-z0-9_-]{11}$")
PLAYLIST_ID_RE = re.compile(r"^[A-Za-z0-9_-]{10,64}$")
CHANNEL_ID_RE = re.compile(r"^UC[A-Za-z0-9_-]{20,30}$")


def parse_youtube_url(raw: str) -> dict[str, str | None]:
    text = raw.strip()
    if VIDEO_ID_RE.match(text):
        return {"kind": "video", "videoId": text, "playlistId": None}

    parsed = urlparse(text)
    host = (parsed.hostname or "").lower()
    if host not in (
        "youtube.com",
        "www.youtube.com",
        "m.youtube.com",
        "music.youtube.com",
        "youtu.be",
    ):
        raise ValueError("URL must be a valid youtube.com, music.youtube.com, or youtu.be link.")

    qs = parse_qs(parsed.query)
    playlist_id = qs.get("list", [None])[0]
    video_id = qs.get("v", [None])[0]

    if not video_id:
        parts = [p for p in parsed.path.split("/") if p]
        if host == "youtu.be" and parts:
            video_id = parts[0]
        elif len(parts) >= 2 and parts[0] in ("embed", "shorts", "live"):
            video_id = parts[1]

    if video_id and VIDEO_ID_RE.match(video_id):
        return {
            "kind": "video",
            "videoId": video_id,
            "playlistId": playlist_id if playlist_id and PLAYLIST_ID_RE.match(playlist_id) else None,
        }
    if playlist_id and PLAYLIST_ID_RE.match(playlist_id):
        return {"kind": "playlist", "videoId": None, "playlistId": playlist_id}

    raise ValueError("Could not extract a valid YouTube video or playlist ID.")


def parse_iso8601_duration_ms(iso: str) -> int:
    match = ISO_DURATION_RE.match(iso or "")
    if not match:
        return 0
    hours = int(match.group(1) or 0)
    minutes = int(match.group(2) or 0)
    seconds = int(match.group(3) or 0)
    return ((hours * 3600) + (minutes * 60) + seconds) * 1000


def parse_duration_text_ms(text: str) -> int:
    parts = [int(p) for p in (text or "").strip().split(":") if p.isdigit()]
    if len(parts) == 2:
        return (parts[0] * 60 + parts[1]) * 1000
    if len(parts) == 3:
        return (parts[0] * 3600 + parts[1] * 60 + parts[2]) * 1000
    return 0


def classify_youtube_version(title: str) -> str:
    lower = title.lower()
    if "slowed" in lower and "reverb" in lower:
        return "slowed_reverb"
    if "remix" in lower:
        return "remix"
    if "cover" in lower:
        return "cover"
    if "live" in lower:
        return "live"
    if "instrumental" in lower or "karaoke" in lower:
        return "instrumental"
    if "remaster" in lower:
        return "remastered"
    return "original"


def _is_official_music_channel(channel_title: str) -> bool:
    lower = channel_title.lower()
    return any(hint in lower for hint in OFFICIAL_CHANNEL_HINTS)


def _build_artist_summaries(
    title: str,
    channel_title: str,
    description: str = "",
) -> list[NormalizedArtistSummary]:
    extracted = extract_youtube_artists(title, channel_title, description)
    return [
        NormalizedArtistSummary(
            id=f"artist:{name.lower().replace(' ', '_')}",
            name=name,
        )
        for name, _cls in extracted
    ]


class YouTubeProvider(BaseMusicProvider):
    id = "youtube"
    name = "YouTube"
    provider_type = "open_catalog"
    limitations = (
        "Requires YouTube Data API v3 key (YOUTUBE_API_KEY). "
        "Playback uses the official YouTube IFrame Player with visible branding and ads; "
        "raw audio extraction and offline downloading are prohibited."
    )
    capabilities = ProviderCapabilitiesSchema(
        supportsStreaming=True,
        supportsSearch=True,
        supportsArtistDetails=True,
        supportsAlbumDetails=False,
        supportsPlaylistDetails=True,
        supportsOfflineDownload=False,
        requiresAuth=False,
        supportedQualities=["auto", "high"],
    )

    def __init__(self, api_key: str = "") -> None:
        self.api_key = api_key.strip()
        self._quota_blocked_until: float = 0.0
        self._last_refresh_at: float | None = None

    @property
    def is_configured(self) -> bool:
        return bool(self.api_key)

    def get_status(self) -> dict[str, object]:
        return {
            "apiKeyConfigured": self.is_configured,
            "quotaBlockedUntil": (
                self._quota_blocked_until if self._quota_blocked_until > time.time() else None
            ),
            "lastRefreshAt": self._last_refresh_at,
        }

    async def _youtube_get(self, path: str, params: dict[str, object]) -> dict[str, object]:
        if not self.is_configured:
            raise ValueError("YOUTUBE_API_KEY is not configured on the backend.")
        if self._quota_blocked_until > time.time():
            raise ValueError("YouTube Data API quota exceeded; waiting for reset.")

        query_params = {**params, "key": self.api_key}
        async with httpx.AsyncClient(timeout=10.0) as client:
            resp = await client.get(f"{YOUTUBE_API_BASE}{path}", params=query_params)
            if resp.status_code in (403, 429):
                self._quota_blocked_until = time.time() + 300
                raise ValueError(f"YouTube Data API quota/rate limit reached ({resp.status_code}).")
            if resp.status_code != 200:
                raise ValueError(f"YouTube Data API error ({resp.status_code}) on {path}.")
            return dict(resp.json())

    def _normalize_video(
        self,
        video_id: str,
        snippet: dict[str, object],
        content_details: dict[str, object] | None = None,
        status_info: dict[str, object] | None = None,
        region_code: str = "IN",
    ) -> NormalizedTrack:
        title = str(snippet.get("title") or "Untitled")
        channel_title = str(snippet.get("channelTitle") or "YouTube Channel")
        thumbs = snippet.get("thumbnails") if isinstance(snippet.get("thumbnails"), dict) else {}
        high_thumb = thumbs.get("high") or thumbs.get("medium") or thumbs.get("default") or {}
        artwork_url = (
            str(high_thumb.get("url"))
            if isinstance(high_thumb, dict) and high_thumb.get("url")
            else None
        )
        duration_ms = parse_iso8601_duration_ms(
            str((content_details or {}).get("duration") or "")
        )
        embeddable = bool((status_info or {}).get("embeddable", True))
        restriction = (content_details or {}).get("regionRestriction")
        blocked_regions = (
            restriction.get("blocked", []) if isinstance(restriction, dict) else []
        )
        is_region_blocked = isinstance(blocked_regions, list) and region_code in blocked_regions
        is_playable = embeddable and not is_region_blocked

        reason = None
        if not embeddable:
            reason = "Embedding disabled by uploader; open on YouTube."
        elif is_region_blocked:
            reason = f"Restricted in region {region_code}."

        published_at = str(snippet.get("publishedAt") or "")[:10] or None
        description = str(snippet.get("description") or "")

        return NormalizedTrack(
            id=f"youtube:{video_id}",
            title=normalize_song_display_title(title),
            artists=_build_artist_summaries(title, channel_title, description),
            album=None,
            durationMs=duration_ms,
            genre=classify_youtube_version(title),
            releaseDate=published_at,
            providerId=self.id,
            providerTrackId=video_id,
            audioFormat="youtube_iframe",
            streamType="full" if is_playable else "unavailable",
            supportedQualities=["auto", "high"],
            sourceUri=f"https://www.youtube.com/embed/{video_id}?enablejsapi=1",
            artworkUrl=artwork_url,
            isPlayable=is_playable,
            availabilityReason=reason,
        )

    async def search_music(
        self,
        query: str,
        region_code: str = "IN",
        limit: int = 20,
        page_token: str | None = None,
        published_after: str | None = None,
    ) -> dict[str, object]:
        params: dict[str, object] = {
            "part": "snippet",
            "q": query,
            "type": "video",
            "videoCategoryId": "10",  # Official YouTube Music category
            "regionCode": region_code,
            "maxResults": min(max(limit, 1), 50),
            "order": "date" if published_after else "relevance",
        }
        if page_token:
            params["pageToken"] = page_token
        if published_after:
            params["publishedAfter"] = published_after

        search_payload = await self._youtube_get("/search", params)
        raw_items = search_payload.get("items") or []
        video_ids: list[str] = []
        snippets: dict[str, dict[str, object]] = {}
        for item in raw_items:
            if not isinstance(item, dict):
                continue
            id_obj = item.get("id")
            vid = str(id_obj.get("videoId")) if isinstance(id_obj, dict) and id_obj.get("videoId") else ""
            snip = item.get("snippet")
            if vid and isinstance(snip, dict):
                video_ids.append(vid)
                snippets[vid] = snip

        details_map: dict[str, tuple[dict[str, object], dict[str, object]]] = {}
        if video_ids:
            vid_payload = await self._youtube_get(
                "/videos",
                {
                    "part": "contentDetails,status",
                    "id": ",".join(video_ids),
                },
            )
            for vitem in vid_payload.get("items") or []:
                if isinstance(vitem, dict) and vitem.get("id"):
                    details_map[str(vitem["id"])] = (
                        dict(vitem.get("contentDetails") or {}),
                        dict(vitem.get("status") or {}),
                    )

        tracks: list[NormalizedTrack] = []
        for vid in video_ids:
            c_det, s_info = details_map.get(vid, ({}, {}))
            normalized = self._normalize_video(
                vid,
                snippets[vid],
                content_details=c_det,
                status_info=s_info,
                region_code=region_code,
            )
            raw_title = str(snippets[vid].get("title") or normalized.title or "")
            if is_compilation_or_non_song(raw_title, normalized.durationMs):
                continue
            tracks.append(normalized)

        # Prioritize official artist channels / labels while preserving relevance
        tracks.sort(
            key=lambda t: (
                0 if t.isPlayable else 1,
                0
                if _is_official_music_channel(
                    str((snippets.get(t.providerTrackId) or {}).get("channelTitle") or "")
                )
                else 1,
            )
        )
        self._last_refresh_at = time.time()
        return {
            "query": query,
            "regionCode": region_code,
            "nextPageToken": search_payload.get("nextPageToken"),
            "tracks": [t.model_dump() for t in tracks],
        }

    async def _search_zero_credential(self, query: str, limit: int = 15) -> list[NormalizedTrack]:
        if not query.strip():
            return []
        try:
            async with httpx.AsyncClient(timeout=10.0, follow_redirects=True) as client:
                resp = await client.get(
                    "https://www.youtube.com/results",
                    params={"search_query": query, "sp": "EgIQAQ=="},
                    headers={
                        "User-Agent": "Mozilla/5.0",
                        "Accept-Language": "en-US,en;q=0.9",
                    },
                )
                if resp.status_code != 200:
                    return []
        except httpx.HTTPError:
            return []

        match = re.search(r"var ytInitialData = (\{.*?\});</script>", resp.text)
        if not match:
            return []
        try:
            data = json.loads(match.group(1))
            sections = data["contents"]["twoColumnSearchResultsRenderer"]["primaryContents"][
                "sectionListRenderer"
            ]["contents"]
        except (ValueError, KeyError, TypeError):
            return []

        tracks: list[NormalizedTrack] = []
        official_vids: set[str] = set()
        for section in sections:
            items = (section.get("itemSectionRenderer") or {}).get("contents") or []
            for item in items:
                vr = item.get("videoRenderer")
                if not isinstance(vr, dict):
                    continue
                vid = str(vr.get("videoId") or "").strip()
                if not VIDEO_ID_RE.match(vid):
                    continue
                runs = (vr.get("title") or {}).get("runs") or []
                title = str(runs[0].get("text") if runs else vr.get("title", {}).get("simpleText") or "Untitled")
                owner_runs = (vr.get("ownerText") or {}).get("runs") or []
                channel_name = str(owner_runs[0].get("text") if owner_runs else "YouTube")
                thumbs = (vr.get("thumbnail") or {}).get("thumbnails") or []
                artwork_url = (
                    str(thumbs[-1].get("url"))
                    if thumbs and isinstance(thumbs[-1], dict) and thumbs[-1].get("url")
                    else f"https://i.ytimg.com/vi/{vid}/hqdefault.jpg"
                )
                length_text = str((vr.get("lengthText") or {}).get("simpleText") or "")
                duration_ms = parse_duration_text_ms(length_text)

                if is_compilation_or_non_song(title, duration_ms):
                    continue
                if _is_official_music_channel(channel_name):
                    official_vids.add(vid)
                tracks.append(
                    NormalizedTrack(
                        id=f"youtube:{vid}",
                        title=normalize_song_display_title(title),
                        artists=_build_artist_summaries(title, channel_name),
                        album=None,
                        durationMs=duration_ms,
                        genre=classify_youtube_version(title),
                        providerId=self.id,
                        providerTrackId=vid,
                        audioFormat="youtube_iframe",
                        streamType="full",
                        supportedQualities=["auto", "high"],
                        sourceUri=f"https://www.youtube.com/embed/{vid}?enablejsapi=1",
                        artworkUrl=artwork_url,
                        isPlayable=True,
                    )
                )
                if len(tracks) >= limit:
                    break
            if len(tracks) >= limit:
                break

        tracks.sort(
            key=lambda t: 0 if t.providerTrackId in official_vids else 1
        )
        return tracks

    async def search_tracks(self, query: str, limit: int = 15) -> list[NormalizedTrack]:
        if self.is_configured:
            try:
                res = await self.search_music(query=query, limit=limit)
                raw_tracks = res.get("tracks") or []
                parsed = [NormalizedTrack(**t) for t in raw_tracks if isinstance(t, dict)]
                if parsed:
                    return parsed
            except (httpx.HTTPError, ValueError):
                pass
        return await self._search_zero_credential(query=query, limit=limit)

    async def resolve_stream(self, provider_track_id: str, quality: str = "auto") -> StreamResolutionSchema:
        clean_id = provider_track_id.replace("youtube:", "")
        return StreamResolutionSchema(
            url=f"https://www.youtube.com/embed/{clean_id}?enablejsapi=1",
            quality=quality,
            streamType="full",
            providerId=self.id,
            providerTrackId=clean_id,
        )

    async def import_url(self, raw_url: str) -> dict[str, object]:
        parsed = parse_youtube_url(raw_url)
        kind = parsed["kind"]
        video_id = parsed["videoId"]
        playlist_id = parsed["playlistId"]

        if kind == "video" and video_id:
            watch_url = f"https://www.youtube.com/watch?v={video_id}"
            title = f"YouTube Track ({video_id})"
            author = "YouTube"
            thumb = f"https://i.ytimg.com/vi/{video_id}/hqdefault.jpg"
            try:
                async with httpx.AsyncClient(timeout=8.0) as client:
                    resp = await client.get(
                        "https://www.youtube.com/oembed",
                        params={"url": watch_url, "format": "json"},
                    )
                    if resp.status_code == 200:
                        data = resp.json()
                        title = str(data.get("title") or title)
                        author = str(data.get("author_name") or author)
                        thumb = str(data.get("thumbnail_url") or thumb)
            except httpx.HTTPError:
                pass

            track = NormalizedTrack(
                id=f"youtube:{video_id}",
                title=title,
                artists=_build_artist_summaries(title, author),
                durationMs=0,
                genre=classify_youtube_version(title),
                providerId=self.id,
                providerTrackId=video_id,
                audioFormat="youtube_iframe",
                streamType="full",
                supportedQualities=["auto", "high"],
                sourceUri=f"https://www.youtube.com/embed/{video_id}?enablejsapi=1",
                artworkUrl=thumb,
                isPlayable=True,
            )
            return {"kind": "video", "track": track.model_dump(), "playlistId": playlist_id}

        if kind == "playlist" and playlist_id:
            track = NormalizedTrack(
                id=f"youtube:playlist:{playlist_id}",
                title=f"YouTube Playlist ({playlist_id})",
                artists=[NormalizedArtistSummary(id="youtube:playlist", name="YouTube Playlist")],
                durationMs=0,
                providerId=self.id,
                providerTrackId=f"playlist:{playlist_id}",
                audioFormat="youtube_iframe",
                streamType="full",
                supportedQualities=["auto"],
                sourceUri=f"https://www.youtube.com/embed/videoseries?list={playlist_id}&enablejsapi=1",
                isPlayable=True,
            )
            return {"kind": "playlist", "track": track.model_dump(), "playlistId": playlist_id}

        raise ValueError("Unsupported YouTube URL.")

    async def fetch_channel_atom_feed(self, channel_id: str, limit: int = 10) -> list[dict[str, object]]:
        clean_id = channel_id.strip()
        if not CHANNEL_ID_RE.match(clean_id):
            raise ValueError("Invalid YouTube channel ID format (expected UC...).")

        async with httpx.AsyncClient(timeout=8.0) as client:
            resp = await client.get(
                "https://www.youtube.com/feeds/videos.xml",
                params={"channel_id": clean_id},
            )
            if resp.status_code != 200:
                raise ValueError(f"YouTube channel feed unavailable ({resp.status_code}).")

        # Parse Atom XML safely (stdlib ElementTree does not expand external entities)
        root = ET.fromstring(resp.text)
        ns = {
            "atom": "http://www.w3.org/2005/Atom",
            "yt": "http://www.youtube.com/xml/schemas/2015",
            "media": "http://search.yahoo.com/mrss/",
        }
        channel_title_el = root.find("atom:title", ns)
        channel_title = channel_title_el.text if channel_title_el is not None and channel_title_el.text else clean_id
        tracks: list[dict[str, object]] = []
        for entry in root.findall("atom:entry", ns)[: min(max(limit, 1), 15)]:
            vid_el = entry.find("yt:videoId", ns)
            title_el = entry.find("atom:title", ns)
            pub_el = entry.find("atom:published", ns)
            vid = vid_el.text.strip() if vid_el is not None and vid_el.text else ""
            title = title_el.text.strip() if title_el is not None and title_el.text else "Untitled"
            published = pub_el.text.strip()[:10] if pub_el is not None and pub_el.text else None
            if not vid:
                continue
            tracks.append(
                NormalizedTrack(
                    id=f"youtube:{vid}",
                    title=title,
                    artists=[NormalizedArtistSummary(id=f"youtube:channel:{clean_id}", name=channel_title)],
                    durationMs=0,
                    genre=classify_youtube_version(title),
                    releaseDate=published,
                    providerId=self.id,
                    providerTrackId=vid,
                    audioFormat="youtube_iframe",
                    streamType="full",
                    supportedQualities=["auto", "high"],
                    sourceUri=f"https://www.youtube.com/embed/{vid}?enablejsapi=1",
                    artworkUrl=f"https://i.ytimg.com/vi/{vid}/hqdefault.jpg",
                    isPlayable=True,
                ).model_dump()
            )
        return tracks

    async def check_health(self) -> ProviderHealthResult:
        if not self.is_configured:
            return ProviderHealthResult(
                providerId=self.id,
                status="configuration_required",
                message="Configure YOUTUBE_API_KEY on the backend.",
            )
        started = time.perf_counter()
        try:
            await self.search_music(query="official music", limit=1)
            latency = int((time.perf_counter() - started) * 1000)
            return ProviderHealthResult(providerId=self.id, status="healthy", latencyMs=latency)
        except ValueError as exc:
            return ProviderHealthResult(providerId=self.id, status="degraded", message=str(exc))
