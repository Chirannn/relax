import base64
import hashlib
import secrets
import time
from dataclasses import dataclass, field
from typing import Literal
from urllib.parse import urlencode

import httpx

from app.integrations.music_providers.base import (
    BaseMusicProvider,
    NormalizedAlbumSummary,
    NormalizedArtistSummary,
    NormalizedTrack,
    ProviderCapabilitiesSchema,
    ProviderHealthResult,
    StreamResolutionSchema,
)

SPOTIFY_AUTH_URL = "https://accounts.spotify.com/authorize"
SPOTIFY_TOKEN_URL = "https://accounts.spotify.com/api/token"
SPOTIFY_API_BASE = "https://api.spotify.com/v1"

DEFAULT_SPOTIFY_SCOPES = [
    "streaming",
    "user-read-email",
    "user-read-private",
    "user-follow-read",
    "user-library-read",
    "playlist-read-private",
    "playlist-modify-public",
    "playlist-modify-private",
]


def classify_release_edition(title: str, album_type: str) -> str:
    lower = title.lower()
    if "remaster" in lower:
        return "remaster"
    if "reissue" in lower:
        return "reissue"
    if "deluxe" in lower or "expanded" in lower:
        return "deluxe"
    if album_type == "compilation":
        return "compilation"
    return "original"


@dataclass
class SpotifyOAuthSession:
    access_token: str
    refresh_token: str | None = None
    expires_at: float = 0.0
    scope: str = ""
    subscription_tier: Literal["premium", "free", "unknown"] = "unknown"
    display_name: str | None = None
    market: str = "IN"


@dataclass
class _PkcePendingState:
    code_verifier: str
    redirect_uri: str
    created_at: float = field(default_factory=time.time)


class SpotifyProvider(BaseMusicProvider):
    id = "spotify"
    name = "Spotify"
    provider_type = "licensed_oauth"
    limitations = (
        "Requires Spotify Developer Client ID + OAuth 2.0 PKCE. "
        "Full-track Web Playback SDK streaming requires Spotify Premium; "
        "offline downloads into local storage are disabled per Spotify policy."
    )
    capabilities = ProviderCapabilitiesSchema(
        supportsStreaming=True,
        supportsSearch=True,
        supportsArtistDetails=True,
        supportsAlbumDetails=True,
        supportsPlaylistDetails=True,
        supportsOfflineDownload=False,
        requiresAuth=True,
        supportedQualities=["normal", "high", "very_high"],
    )

    def __init__(self, client_id: str = "", client_secret: str = "") -> None:
        self.client_id = client_id.strip()
        self.client_secret = client_secret.strip()
        self._app_token: str | None = None
        self._app_token_expires_at: float = 0.0
        self._user_session: SpotifyOAuthSession | None = None
        self._pending_pkce: dict[str, _PkcePendingState] = {}
        self._rate_limited_until: float = 0.0
        self._last_refresh_at: float | None = None

    @property
    def is_configured(self) -> bool:
        return bool(self.client_id)

    @property
    def is_user_connected(self) -> bool:
        return self._user_session is not None and bool(self._user_session.access_token)

    def get_status(self) -> dict[str, object]:
        return {
            "clientIdConfigured": self.is_configured,
            "clientSecretConfigured": bool(self.client_secret),
            "oauthConnected": self.is_user_connected,
            "subscriptionTier": (
                self._user_session.subscription_tier if self._user_session else "unknown"
            ),
            "displayName": self._user_session.display_name if self._user_session else None,
            "market": self._user_session.market if self._user_session else "IN",
            "scopes": self._user_session.scope.split() if self._user_session else [],
            "lastRefreshAt": self._last_refresh_at,
            "rateLimitedUntil": (
                self._rate_limited_until if self._rate_limited_until > time.time() else None
            ),
        }

    def create_pkce_authorize_url(self, redirect_uri: str) -> dict[str, str]:
        if not self.client_id:
            raise ValueError("SPOTIFY_CLIENT_ID is not configured on the backend.")

        code_verifier = secrets.token_urlsafe(64)
        digest = hashlib.sha256(code_verifier.encode("ascii")).digest()
        code_challenge = base64.urlsafe_b64encode(digest).rstrip(b"=").decode("ascii")
        state = secrets.token_urlsafe(24)

        self._pending_pkce[state] = _PkcePendingState(
            code_verifier=code_verifier,
            redirect_uri=redirect_uri,
        )

        params = {
            "client_id": self.client_id,
            "response_type": "code",
            "redirect_uri": redirect_uri,
            "state": state,
            "scope": " ".join(DEFAULT_SPOTIFY_SCOPES),
            "code_challenge_method": "S256",
            "code_challenge": code_challenge,
        }
        return {
            "authorizeUrl": f"{SPOTIFY_AUTH_URL}?{urlencode(params)}",
            "state": state,
        }

    async def exchange_pkce_code(self, code: str, state: str) -> dict[str, object]:
        pending = self._pending_pkce.pop(state, None)
        if not pending:
            raise ValueError("Invalid or expired Spotify OAuth state.")
        if time.time() - pending.created_at > 600:
            raise ValueError("Spotify OAuth PKCE session expired.")

        data = {
            "grant_type": "authorization_code",
            "code": code,
            "redirect_uri": pending.redirect_uri,
            "client_id": self.client_id,
            "code_verifier": pending.code_verifier,
        }
        async with httpx.AsyncClient(timeout=10.0) as client:
            resp = await client.post(SPOTIFY_TOKEN_URL, data=data)
            if resp.status_code != 200:
                raise ValueError(f"Spotify token exchange failed ({resp.status_code}).")
            payload = resp.json()

            access_token = str(payload["access_token"])
            expires_in = int(payload.get("expires_in", 3600))
            session = SpotifyOAuthSession(
                access_token=access_token,
                refresh_token=payload.get("refresh_token"),
                expires_at=time.time() + expires_in - 30,
                scope=str(payload.get("scope", "")),
            )
            me_resp = await client.get(
                f"{SPOTIFY_API_BASE}/me",
                headers={"Authorization": f"Bearer {access_token}"},
            )
            if me_resp.status_code == 200:
                me = me_resp.json()
                product = str(me.get("product", "")).lower()
                session.subscription_tier = (
                    "premium" if product == "premium" else "free" if product else "unknown"
                )
                session.display_name = me.get("display_name")
                session.market = str(me.get("country") or "IN")

        self._user_session = session
        self._last_refresh_at = time.time()
        return self.get_status()

    async def refresh_user_token(self) -> dict[str, object]:
        if not self._user_session or not self._user_session.refresh_token:
            raise ValueError("No Spotify refresh token available.")
        data = {
            "grant_type": "refresh_token",
            "refresh_token": self._user_session.refresh_token,
            "client_id": self.client_id,
        }
        async with httpx.AsyncClient(timeout=10.0) as client:
            resp = await client.post(SPOTIFY_TOKEN_URL, data=data)
            if resp.status_code != 200:
                raise ValueError(f"Spotify token refresh failed ({resp.status_code}).")
            payload = resp.json()
            self._user_session.access_token = str(payload["access_token"])
            self._user_session.expires_at = time.time() + int(payload.get("expires_in", 3600)) - 30
            if payload.get("refresh_token"):
                self._user_session.refresh_token = str(payload["refresh_token"])
            self._last_refresh_at = time.time()
        return self.get_status()

    def disconnect_user(self) -> dict[str, object]:
        self._user_session = None
        return self.get_status()

    async def _get_bearer_token(self, require_user: bool = False) -> str:
        if self._user_session:
            if time.time() >= self._user_session.expires_at and self._user_session.refresh_token:
                await self.refresh_user_token()
            return self._user_session.access_token

        if require_user:
            raise ValueError("Spotify account connection is required for this operation.")

        if self._app_token and time.time() < self._app_token_expires_at:
            return self._app_token

        if not self.client_id or not self.client_secret:
            raise ValueError(
                "Spotify credentials not configured (set SPOTIFY_CLIENT_ID / SPOTIFY_CLIENT_SECRET or connect via OAuth PKCE)."
            )

        async with httpx.AsyncClient(timeout=10.0) as client:
            resp = await client.post(
                SPOTIFY_TOKEN_URL,
                data={"grant_type": "client_credentials"},
                auth=(self.client_id, self.client_secret),
            )
            if resp.status_code != 200:
                raise ValueError(f"Spotify client credentials auth failed ({resp.status_code}).")
            payload = resp.json()
            self._app_token = str(payload["access_token"])
            self._app_token_expires_at = time.time() + int(payload.get("expires_in", 3600)) - 30
            return self._app_token

    async def _spotify_get(
        self,
        path: str,
        params: dict[str, object] | None = None,
        require_user: bool = False,
    ) -> dict[str, object]:
        if self._rate_limited_until > time.time():
            wait_sec = int(self._rate_limited_until - time.time()) + 1
            raise ValueError(f"Spotify API rate limited; retry after {wait_sec}s.")

        token = await self._get_bearer_token(require_user=require_user)
        url = f"{SPOTIFY_API_BASE}{path}"
        async with httpx.AsyncClient(timeout=10.0) as client:
            resp = await client.get(
                url,
                params=params,
                headers={"Authorization": f"Bearer {token}"},
            )
            if resp.status_code == 401 and self._user_session and self._user_session.refresh_token:
                await self.refresh_user_token()
                token = self._user_session.access_token
                resp = await client.get(
                    url,
                    params=params,
                    headers={"Authorization": f"Bearer {token}"},
                )
            if resp.status_code == 429:
                retry_after = int(resp.headers.get("Retry-After", "30"))
                self._rate_limited_until = time.time() + retry_after
                raise ValueError(f"Spotify API rate limited; retry after {retry_after}s.")
            if resp.status_code != 200:
                raise ValueError(f"Spotify API error ({resp.status_code}) on {path}.")
            return dict(resp.json())

    def _normalize_track(self, raw: dict[str, object], market: str = "IN") -> NormalizedTrack:
        raw_id = str(raw.get("id") or "")
        artists_raw = raw.get("artists") or []
        artists = [
            NormalizedArtistSummary(
                id=f"spotify:artist:{a.get('id', '')}",
                name=str(a.get("name") or "Unknown Artist"),
            )
            for a in artists_raw
            if isinstance(a, dict)
        ]
        album_raw = raw.get("album") if isinstance(raw.get("album"), dict) else None
        images = (album_raw.get("images") if album_raw else None) or []
        artwork_url = (
            str(images[0].get("url"))
            if isinstance(images, list) and images and isinstance(images[0], dict) and images[0].get("url")
            else None
        )
        release_date = str(album_raw.get("release_date")) if album_raw and album_raw.get("release_date") else None
        external_ids = raw.get("external_ids") if isinstance(raw.get("external_ids"), dict) else {}
        isrc = str(external_ids.get("isrc")) if external_ids.get("isrc") else None
        preview_url = raw.get("preview_url")
        is_playable_flag = raw.get("is_playable", True)

        if not self.is_user_connected and not preview_url:
            stream_type: Literal["full", "preview", "unavailable"] = "unavailable"
            is_playable = False
            reason = "Connect Spotify Premium for full playback."
        elif self._user_session and self._user_session.subscription_tier == "premium" and is_playable_flag:
            stream_type = "full"
            is_playable = True
            reason = None
        elif preview_url:
            stream_type = "preview"
            is_playable = True
            reason = "30s Spotify preview (Premium required for full playback)."
        else:
            stream_type = "unavailable"
            is_playable = False
            reason = f"Unavailable in market {market} or requires Spotify Premium."

        return NormalizedTrack(
            id=f"spotify:{raw_id}",
            title=str(raw.get("name") or "Untitled"),
            artists=artists,
            album=(
                NormalizedAlbumSummary(
                    id=f"spotify:album:{album_raw.get('id', '')}",
                    title=str(album_raw.get("name") or ""),
                    artworkUrl=artwork_url,
                    releaseDate=release_date,
                )
                if album_raw
                else None
            ),
            durationMs=int(raw.get("duration_ms") or 0),
            releaseDate=release_date,
            isrc=isrc,
            explicit=bool(raw.get("explicit")) if raw.get("explicit") is not None else None,
            providerId=self.id,
            providerTrackId=raw_id,
            audioFormat="ogg_vorbis" if stream_type == "full" else "mp3_preview",
            streamType=stream_type,
            supportedQualities=["normal", "high", "very_high"],
            sourceUri=str(preview_url or f"spotify:track:{raw_id}"),
            artworkUrl=artwork_url,
            isPlayable=is_playable,
            availabilityReason=reason,
        )

    async def search_tracks(self, query: str, limit: int = 15, offset: int = 0) -> list[NormalizedTrack]:
        if not self.is_configured and not self.is_user_connected:
            return []
        market = self._user_session.market if self._user_session else "IN"
        payload = await self._spotify_get(
            "/search",
            params={
                "q": query,
                "type": "track",
                "limit": min(max(limit, 1), 50),
                "offset": max(offset, 0),
                "market": market,
            },
        )
        tracks_obj = payload.get("tracks") if isinstance(payload.get("tracks"), dict) else {}
        items = tracks_obj.get("items") if isinstance(tracks_obj.get("items"), list) else []
        return [self._normalize_track(t, market=market) for t in items if isinstance(t, dict)]

    async def search_catalog(
        self,
        query: str,
        types: str = "track,album,artist,playlist",
        market: str = "IN",
        limit: int = 20,
        offset: int = 0,
    ) -> dict[str, object]:
        payload = await self._spotify_get(
            "/search",
            params={
                "q": query,
                "type": types,
                "market": market,
                "limit": min(max(limit, 1), 50),
                "offset": max(offset, 0),
            },
        )
        tracks_obj = payload.get("tracks") if isinstance(payload.get("tracks"), dict) else {}
        track_items = [
            self._normalize_track(t, market=market)
            for t in (tracks_obj.get("items") or [])
            if isinstance(t, dict)
        ]
        total = int(tracks_obj.get("total") or len(track_items))
        albums_obj = payload.get("albums") if isinstance(payload.get("albums"), dict) else {}
        artists_obj = payload.get("artists") if isinstance(payload.get("artists"), dict) else {}
        playlists_obj = payload.get("playlists") if isinstance(payload.get("playlists"), dict) else {}
        return {
            "query": query,
            "market": market,
            "limit": limit,
            "offset": offset,
            "total": total,
            "hasMore": offset + len(track_items) < total,
            "tracks": [t.model_dump() for t in track_items],
            "albums": albums_obj.get("items") or [],
            "artists": artists_obj.get("items") or [],
            "playlists": playlists_obj.get("items") or [],
        }

    async def get_new_releases(
        self, market: str = "IN", limit: int = 20, offset: int = 0
    ) -> dict[str, object]:
        payload = await self._spotify_get(
            "/browse/new-releases",
            params={
                "country": market,
                "limit": min(max(limit, 1), 50),
                "offset": max(offset, 0),
            },
        )
        albums_obj = payload.get("albums") if isinstance(payload.get("albums"), dict) else {}
        raw_items = albums_obj.get("items") if isinstance(albums_obj.get("items"), list) else []
        releases = []
        for item in raw_items:
            if not isinstance(item, dict):
                continue
            title = str(item.get("name") or "")
            album_type = str(item.get("album_type") or "album")
            releases.append(
                {
                    "id": f"spotify:album:{item.get('id', '')}",
                    "spotifyId": item.get("id"),
                    "title": title,
                    "albumType": album_type,
                    "editionType": classify_release_edition(title, album_type),
                    "releaseDate": item.get("release_date"),
                    "totalTracks": item.get("total_tracks", 0),
                    "artists": item.get("artists") or [],
                    "images": item.get("images") or [],
                }
            )
        total = int(albums_obj.get("total") or len(releases))
        return {
            "market": market,
            "limit": limit,
            "offset": offset,
            "total": total,
            "hasMore": offset + len(releases) < total,
            "items": releases,
            "fetchedAt": time.time(),
        }

    async def get_followed_artists_new_releases(
        self, market: str = "IN", limit_artists: int = 10
    ) -> list[dict[str, object]]:
        followed = await self._spotify_get(
            "/me/following",
            params={"type": "artist", "limit": min(max(limit_artists, 1), 20)},
            require_user=True,
        )
        artists_obj = followed.get("artists") if isinstance(followed.get("artists"), dict) else {}
        artist_items = artists_obj.get("items") if isinstance(artists_obj.get("items"), list) else []
        discovered: list[dict[str, object]] = []
        seen_ids: set[str] = set()
        for artist in artist_items:
            if not isinstance(artist, dict) or not artist.get("id"):
                continue
            aid = str(artist["id"])
            albums_resp = await self._spotify_get(
                f"/artists/{aid}/albums",
                params={"include_groups": "album,single", "market": market, "limit": 5},
                require_user=True,
            )
            for rel in albums_resp.get("items") or []:
                if not isinstance(rel, dict) or not rel.get("id"):
                    continue
                rid = str(rel["id"])
                if rid in seen_ids:
                    continue
                seen_ids.add(rid)
                title = str(rel.get("name") or "")
                atype = str(rel.get("album_type") or "album")
                discovered.append(
                    {
                        "id": f"spotify:album:{rid}",
                        "spotifyId": rid,
                        "title": title,
                        "albumType": atype,
                        "editionType": classify_release_edition(title, atype),
                        "releaseDate": rel.get("release_date"),
                        "artistName": artist.get("name"),
                        "images": rel.get("images") or [],
                    }
                )
        discovered.sort(key=lambda x: str(x.get("releaseDate") or ""), reverse=True)
        return discovered

    async def get_artist_discography(
        self, artist_id: str, market: str = "IN", limit: int = 20, offset: int = 0
    ) -> dict[str, object]:
        clean_id = artist_id.replace("spotify:artist:", "")
        return await self._spotify_get(
            f"/artists/{clean_id}/albums",
            params={
                "include_groups": "album,single,compilation",
                "market": market,
                "limit": min(max(limit, 1), 50),
                "offset": max(offset, 0),
            },
        )

    async def get_album_tracks(self, album_id: str, market: str = "IN") -> list[NormalizedTrack]:
        clean_id = album_id.replace("spotify:album:", "")
        album = await self._spotify_get(f"/albums/{clean_id}", params={"market": market})
        tracks_obj = album.get("tracks") if isinstance(album.get("tracks"), dict) else {}
        items = tracks_obj.get("items") if isinstance(tracks_obj.get("items"), list) else []
        results: list[NormalizedTrack] = []
        for item in items:
            if isinstance(item, dict):
                enriched = {**item, "album": album}
                results.append(self._normalize_track(enriched, market=market))
        return results

    async def resolve_stream(self, provider_track_id: str, quality: str = "auto") -> StreamResolutionSchema:
        clean_id = provider_track_id.replace("spotify:", "")
        if self._user_session and self._user_session.subscription_tier == "premium":
            return StreamResolutionSchema(
                url=f"spotify:track:{clean_id}",
                quality=quality,
                streamType="full",
                providerId=self.id,
                providerTrackId=clean_id,
            )
        track = await self._spotify_get(f"/tracks/{clean_id}")
        preview = track.get("preview_url")
        if preview:
            return StreamResolutionSchema(
                url=str(preview),
                quality="normal",
                streamType="preview",
                providerId=self.id,
                providerTrackId=clean_id,
            )
        raise ValueError("Spotify Premium account connection is required for full playback.")

    async def check_health(self) -> ProviderHealthResult:
        if not self.is_configured and not self.is_user_connected:
            return ProviderHealthResult(
                providerId=self.id,
                status="configuration_required",
                message="Configure SPOTIFY_CLIENT_ID or connect via Spotify OAuth PKCE.",
            )
        started = time.perf_counter()
        try:
            await self._get_bearer_token()
            latency = int((time.perf_counter() - started) * 1000)
            return ProviderHealthResult(providerId=self.id, status="healthy", latencyMs=latency)
        except ValueError as exc:
            return ProviderHealthResult(providerId=self.id, status="degraded", message=str(exc))
