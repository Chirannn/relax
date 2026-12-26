from dataclasses import dataclass

import httpx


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
                if resp.status_code == 404:
                    return None
                resp.raise_for_status()
                item = resp.json()
                return self._parse_item(item)
        except (httpx.HTTPError, ValueError):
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
