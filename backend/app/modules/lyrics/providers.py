import json
import re
from dataclasses import dataclass

import httpx

YT_NOISE_RE = re.compile(
    r"\b(official\s*(music\s*)?(video|audio|lyric\s*video|teaser|trailer)|lyric\s*video|full\s*(video|audio|song)|video\s*song|hd|4k|8k|lyrical|status|whatsapp\s*status)\b",
    re.IGNORECASE,
)
BRACKETS_RE = re.compile(r"\s*[\(\[\{][^\)\]\}]*[\)\]\}]")


def clean_song_title_candidates(raw_title: str) -> list[str]:
    base = raw_title.split("|")[0].strip()
    no_brackets = BRACKETS_RE.sub("", base).strip()
    no_noise = YT_NOISE_RE.sub("", no_brackets).strip(" -–—|:,")

    candidates: list[str] = []
    if " - " in no_noise:
        parts = [p.strip() for p in no_noise.split(" - ") if p.strip()]
        if len(parts) >= 2:
            # Put the song title ("Vaathi Coming" in "Master - Vaathi Coming") first
            for part in (parts[1], f"{parts[1]} {parts[0]}", parts[0]):
                if part and part not in candidates:
                    candidates.append(part)

    for cand in (no_noise, no_brackets, base):
        cleaned = re.sub(r"\s+", " ", cand).strip(" -–—|:,")
        if cleaned and cleaned not in candidates:
            candidates.append(cleaned)
    return candidates[:5]


def _format_lrc_timestamp(ms: int) -> str:
    total_sec = max(0, ms) // 1000
    minutes = total_sec // 60
    seconds = total_sec % 60
    centis = (max(0, ms) % 1000) // 10
    return f"[{minutes:02d}:{seconds:02d}.{centis:02d}]"


@dataclass
class ProviderLyricsResult:
    provider_id: str
    provider_lyrics_id: str
    title: str
    artist_name: str
    album_title: str | None
    duration_ms: int | None
    synced_lyrics: str | None
    plain_lyrics: str | None
    instrumental: bool
    attribution: str


class LrclibProvider:
    provider_id = "lrclib"
    name = "LRCLIB"
    base_url = "https://lrclib.net/api"

    async def get_lyrics(
        self,
        title: str,
        artist: str,
        album: str | None = None,
        duration_sec: int | None = None,
        track_id: str | None = None,
    ) -> ProviderLyricsResult | None:
        params: dict[str, str | int] = {"track_name": title, "artist_name": artist}
        if album:
            params["album_name"] = album
        if duration_sec and duration_sec > 0:
            params["duration"] = duration_sec

        try:
            async with httpx.AsyncClient(
                timeout=6.0, headers={"User-Agent": "RELAX-Music/0.1.0"}
            ) as client:
                resp = await client.get(f"{self.base_url}/get", params=params)
                if resp.status_code == 200:
                    parsed = self._parse_item(resp.json())
                    if parsed.synced_lyrics or parsed.plain_lyrics or parsed.instrumental:
                        return parsed
        except (httpx.HTTPError, ValueError):
            pass

        # Fallback: clean YouTube/noisy titles and search LRCLIB across languages
        for candidate in clean_song_title_candidates(title):
            results = await self.search_lyrics(candidate)
            usable = [r for r in results if r.synced_lyrics or r.plain_lyrics]
            if usable:
                cand_l = candidate.lower()
                usable.sort(
                    key=lambda r: (
                        0 if cand_l in r.title.lower() else 1,
                        0 if r.synced_lyrics else 1,
                        abs((r.duration_ms or 0) - (duration_sec * 1000))
                        if (duration_sec and r.duration_ms)
                        else 0,
                    )
                )
                if cand_l in usable[0].title.lower() or any(
                    w in usable[0].title.lower() for w in cand_l.split() if len(w) > 3
                ):
                    return usable[0]

        # Final fallback: YouTube video closed captions / timed lyrics in native or English track
        if track_id and track_id.startswith("youtube:"):
            vid = track_id.replace("youtube:", "", 1).replace("playlist:", "", 1)
            if len(vid) == 11:
                return await self.fetch_youtube_captions(vid, title, artist)

        return None

    async def fetch_youtube_captions(
        self, video_id: str, title: str, artist: str
    ) -> ProviderLyricsResult | None:
        try:
            async with httpx.AsyncClient(
                timeout=8.0,
                follow_redirects=True,
                headers={"User-Agent": "Mozilla/5.0", "Accept-Language": "en-US,en;q=0.9"},
            ) as client:
                page = await client.get(f"https://www.youtube.com/watch?v={video_id}")
                if page.status_code != 200:
                    return None
                match = re.search(r'"captionTracks":(\[.*?\])', page.text)
                if not match:
                    return None
                tracks = json.loads(match.group(1))
                if not isinstance(tracks, list) or not tracks:
                    return None
                # Prefer non-auto-generated captions first, then any available track
                tracks.sort(key=lambda t: 1 if t.get("kind") == "asr" else 0)
                base_url = str(tracks[0].get("baseUrl") or "")
                if not base_url:
                    return None
                cap_resp = await client.get(f"{base_url}&fmt=json3")
                if cap_resp.status_code != 200:
                    return None
                events = cap_resp.json().get("events") or []
                lrc_lines: list[str] = []
                plain_lines: list[str] = []
                for ev in events:
                    segs = ev.get("segs")
                    if not isinstance(segs, list):
                        continue
                    text = "".join(str(s.get("utf8") or "") for s in segs).replace("\n", " ").strip()
                    if not text or text == "[Music]":
                        continue
                    start_ms = int(ev.get("tStartMs") or 0)
                    lrc_lines.append(f"{_format_lrc_timestamp(start_ms)} {text}")
                    plain_lines.append(text)
                if not lrc_lines:
                    return None
                return ProviderLyricsResult(
                    provider_id="youtube_captions",
                    provider_lyrics_id=f"ytcap:{video_id}",
                    title=title,
                    artist_name=artist,
                    album_title=None,
                    duration_ms=None,
                    synced_lyrics="\n".join(lrc_lines),
                    plain_lyrics="\n".join(plain_lines),
                    instrumental=False,
                    attribution="Synced lyrics from YouTube Captions",
                )
        except (httpx.HTTPError, ValueError, KeyError, TypeError):
            return None

    async def search_lyrics(self, query: str) -> list[ProviderLyricsResult]:
        try:
            async with httpx.AsyncClient(
                timeout=6.0, headers={"User-Agent": "RELAX-Music/0.1.0"}
            ) as client:
                resp = await client.get(f"{self.base_url}/search", params={"q": query})
                if resp.status_code != 200:
                    return []
                items = resp.json()
                if not isinstance(items, list):
                    return []
                return [self._parse_item(item) for item in items[:10]]
        except (httpx.HTTPError, ValueError):
            return []

    def _parse_item(self, item: dict[str, object]) -> ProviderLyricsResult:
        dur = item.get("duration")
        duration_ms = int(float(dur) * 1000) if isinstance(dur, (int, float)) else None
        return ProviderLyricsResult(
            provider_id=self.provider_id,
            provider_lyrics_id=str(item.get("id", "")),
            title=str(item.get("trackName") or item.get("name") or ""),
            artist_name=str(item.get("artistName") or ""),
            album_title=str(item["albumName"]) if item.get("albumName") else None,
            duration_ms=duration_ms,
            synced_lyrics=str(item["syncedLyrics"]) if item.get("syncedLyrics") else None,
            plain_lyrics=str(item["plainLyrics"]) if item.get("plainLyrics") else None,
            instrumental=bool(item.get("instrumental", False)),
            attribution="Lyrics provided by LRCLIB (lrclib.net)",
        )


lrclib_provider = LrclibProvider()
