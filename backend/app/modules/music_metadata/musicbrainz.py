import asyncio
import time
from typing import TypedDict

import httpx

from app.modules.music_metadata.artist_classifier import (
    EntityClassification,
    classify_entity_name,
    is_eligible_music_artist,
)

MUSICBRAINZ_API_BASE = "https://musicbrainz.org/ws/2/artist"
USER_AGENT = "RELAXMusicApp/1.1 (https://relax-ten-orcin.vercel.app)"
CACHE_TTL_SECONDS = 900  # 15 minutes
MIN_REQUEST_INTERVAL = 1.05  # MusicBrainz policy: <= 1 req/sec


class DiscoveredArtistRecord(TypedDict):
    id: str
    name: str
    entityType: EntityClassification
    languages: list[str]
    imageUrl: str | None
    verified: bool
    source: str


_CACHE: dict[str, tuple[float, list[DiscoveredArtistRecord]]] = {}
_RATE_LOCK = asyncio.Lock()
_LAST_MB_CALL = 0.0

# Verified, real music artists/composers per language used to enrich and prioritize
# language-specific discovery alongside live MusicBrainz & catalogue extraction.
VERIFIED_LANGUAGE_ARTISTS: dict[str, list[tuple[str, EntityClassification]]] = {
    "tamil": [
        ("Anirudh Ravichander", "music_director"),
        ("A. R. Rahman", "composer"),
        ("Yuvan Shankar Raja", "music_director"),
        ("Ilaiyaraaja", "composer"),
        ("Harris Jayaraj", "music_director"),
        ("Sid Sriram", "singer"),
        ("Santhosh Narayanan", "music_director"),
        ("G. V. Prakash Kumar", "music_director"),
        ("Shreya Ghoshal", "singer"),
        ("Karthik", "singer"),
        ("Chinmayi Sripada", "singer"),
        ("D. Imman", "music_director"),
        ("Sean Roldan", "music_director"),
        ("Pradeep Kumar", "singer"),
        ("Jonita Gandhi", "singer"),
        ("Vijay Antony", "music_director"),
    ],
    "english": [
        ("The Weeknd", "singer"),
        ("Taylor Swift", "singer"),
        ("Billie Eilish", "singer"),
        ("Kendrick Lamar", "rapper"),
        ("Dua Lipa", "singer"),
        ("Coldplay", "band"),
        ("Drake", "rapper"),
        ("Ed Sheeran", "singer"),
        ("Ariana Grande", "singer"),
        ("Bruno Mars", "singer"),
        ("Arctic Monkeys", "band"),
        ("Post Malone", "singer"),
        ("SZA", "singer"),
        ("Imagine Dragons", "band"),
    ],
    "hindi": [
        ("Arijit Singh", "singer"),
        ("A. R. Rahman", "composer"),
        ("Pritam", "music_director"),
        ("Shreya Ghoshal", "singer"),
        ("Atif Aslam", "singer"),
        ("Jubin Nautiyal", "singer"),
        ("Sonu Nigam", "singer"),
        ("Sunidhi Chauhan", "singer"),
        ("Vishal-Shekhar", "music_director"),
        ("Amit Trivedi", "composer"),
        ("Armaan Malik", "singer"),
        ("Neha Kakkar", "singer"),
        ("Divine", "rapper"),
        ("Sachin-Jigar", "music_director"),
    ],
    "telugu": [
        ("Thaman S", "music_director"),
        ("Devi Sri Prasad", "music_director"),
        ("Anirudh Ravichander", "music_director"),
        ("Sid Sriram", "singer"),
        ("M. M. Keeravani", "composer"),
        ("Mickey J. Meyer", "music_director"),
        ("Armaan Malik", "singer"),
        ("Shreya Ghoshal", "singer"),
        ("S. P. Balasubrahmanyam", "singer"),
        ("Hesham Abdul Wahab", "music_director"),
        ("Karthik", "singer"),
        ("Mangli", "singer"),
    ],
    "malayalam": [
        ("Sushin Shyam", "music_director"),
        ("K. J. Yesudas", "singer"),
        ("K. S. Chithra", "singer"),
        ("Hesham Abdul Wahab", "music_director"),
        ("Shaan Rahman", "music_director"),
        ("Gopi Sundar", "music_director"),
        ("Vineeth Sreenivasan", "singer"),
        ("Vijay Yesudas", "singer"),
        ("Thaikkudam Bridge", "band"),
        ("Sithara Krishnakumar", "singer"),
        ("Jakes Bejoy", "music_director"),
        ("Pradeep Kumar", "singer"),
    ],
    "kannada": [
        ("Ajaneesh Loknath", "music_director"),
        ("Ravi Basrur", "music_director"),
        ("Arjun Janya", "music_director"),
        ("Sanjith Hegde", "singer"),
        ("Vijay Prakash", "singer"),
        ("Sonu Nigam", "singer"),
        ("Raghu Dixit", "singer"),
        ("Charan Raj", "music_director"),
        ("Vasuki Vaibhav", "singer"),
    ],
    "punjabi": [
        ("Diljit Dosanjh", "singer"),
        ("AP Dhillon", "singer"),
        ("Karan Aujla", "singer"),
        ("Sidhu Moose Wala", "rapper"),
        ("Shubh", "singer"),
        ("Guru Randhawa", "singer"),
        ("Harrdy Sandhu", "singer"),
        ("B Praak", "singer"),
        ("Ammy Virk", "singer"),
    ],
    "bengali": [
        ("Arijit Singh", "singer"),
        ("Anupam Roy", "singer"),
        ("Shreya Ghoshal", "singer"),
        ("Fossils", "band"),
        ("Nachiketa Chakraborty", "singer"),
        ("Monali Thakur", "singer"),
    ],
    "marathi": [
        ("Ajay-Atul", "music_director"),
        ("Shreya Ghoshal", "singer"),
        ("Avadhoot Gupte", "singer"),
        ("Bela Shende", "singer"),
        ("Swapnil Bandodkar", "singer"),
    ],
    "gujarati": [
        ("Sachin-Jigar", "music_director"),
        ("Aditya Gadhvi", "singer"),
        ("Kinjal Dave", "singer"),
        ("Kirtidan Gadhvi", "singer"),
    ],
    "urdu": [
        ("Atif Aslam", "singer"),
        ("Nusrat Fateh Ali Khan", "singer"),
        ("Rahat Fateh Ali Khan", "singer"),
        ("Ali Zafar", "singer"),
        ("Abida Parveen", "singer"),
    ],
    "korean": [
        ("BTS", "band"),
        ("BLACKPINK", "band"),
        ("IU", "singer"),
        ("NewJeans", "band"),
        ("Stray Kids", "band"),
        ("Jungkook", "singer"),
        ("TWICE", "band"),
        ("SEVENTEEN", "band"),
    ],
    "japanese": [
        ("YOASOBI", "band"),
        ("Kenshi Yonezu", "singer"),
        ("Ado", "singer"),
        ("Joe Hisaishi", "composer"),
        ("Official HIGE DANdism", "band"),
        ("Fujii Kaze", "singer"),
    ],
    "spanish": [
        ("Bad Bunny", "rapper"),
        ("Shakira", "singer"),
        ("Rosalía", "singer"),
        ("J Balvin", "singer"),
        ("Karol G", "singer"),
        ("Peso Pluma", "singer"),
    ],
    "french": [
        ("Stromae", "singer"),
        ("Daft Punk", "band"),
        ("Indila", "singer"),
        ("Aya Nakamura", "singer"),
        ("Zaz", "singer"),
    ],
    "arabic": [
        ("Amr Diab", "singer"),
        ("Fairuz", "singer"),
        ("Nancy Ajram", "singer"),
        ("Elissa", "singer"),
        ("Tamer Hosny", "singer"),
    ],
}


def _map_mb_type(mb_type: str | None, tags: list[str]) -> EntityClassification:
    t = (mb_type or "").lower()
    if t == "group":
        return "band"
    tag_set = {tg.lower() for tg in tags}
    if "composer" in tag_set or "film score" in tag_set:
        return "composer"
    if "rap" in tag_set or "hip hop" in tag_set or "hip-hop" in tag_set:
        return "rapper"
    if "producer" in tag_set:
        return "music_producer"
    if t == "person":
        return "singer"
    return "musician"


async def _query_musicbrainz(
    languages: list[str],
    query: str,
    limit: int,
) -> list[DiscoveredArtistRecord]:
    global _LAST_MB_CALL
    clean_q = query.strip()
    lang_terms = [f'tag:"{lang.strip().lower()}"' for lang in languages[:3] if lang.strip()]

    if clean_q and lang_terms:
        mb_query = f'artist:"{clean_q}" AND ({" OR ".join(lang_terms)}) AND (type:person OR type:group)'
    elif clean_q:
        mb_query = f'artist:"{clean_q}" AND (type:person OR type:group)'
    elif lang_terms:
        mb_query = f'({" OR ".join(lang_terms)}) AND (type:person OR type:group)'
    else:
        return []

    async with _RATE_LOCK:
        now = time.monotonic()
        wait = MIN_REQUEST_INTERVAL - (now - _LAST_MB_CALL)
        if wait > 0:
            await asyncio.sleep(wait)
        _LAST_MB_CALL = time.monotonic()
        try:
            async with httpx.AsyncClient(timeout=6.0) as client:
                resp = await client.get(
                    MUSICBRAINZ_API_BASE,
                    params={"query": mb_query, "fmt": "json", "limit": str(min(limit, 25))},
                    headers={"User-Agent": USER_AGENT, "Accept": "application/json"},
                )
        except httpx.HTTPError:
            return []

    if resp.status_code != 200:
        return []

    try:
        payload = resp.json()
    except ValueError:
        return []

    results: list[DiscoveredArtistRecord] = []
    for item in payload.get("artists", []) or []:
        if not isinstance(item, dict):
            continue
        name = str(item.get("name") or "").strip()
        mb_id = str(item.get("id") or "").strip()
        mb_type = str(item.get("type") or "").strip()
        if not name or not mb_id:
            continue
        # Reject non-artist MusicBrainz types
        if mb_type and mb_type.lower() not in ("person", "group", "character"):
            continue
        raw_tags = [str(t.get("name") or "") for t in (item.get("tags") or []) if isinstance(t, dict)]
        cls = classify_entity_name(name, " ".join(raw_tags))
        if not is_eligible_music_artist(cls):
            continue
        mapped_cls = _map_mb_type(mb_type, raw_tags)
        results.append(
            {
                "id": f"mb:{mb_id}",
                "name": name,
                "entityType": mapped_cls,
                "languages": list(languages),
                "imageUrl": None,
                "verified": True,
                "source": "musicbrainz",
            }
        )
    return results


async def discover_verified_artists(
    languages: list[str],
    query: str = "",
    limit: int = 24,
) -> tuple[list[DiscoveredArtistRecord], bool]:
    """Discover verified music artists for selected languages using MusicBrainz + verified credits."""
    clean_langs = [lang.strip() for lang in languages if lang.strip()]
    clean_q = query.strip()
    cache_key = f"{','.join(sorted(l.lower() for l in clean_langs))}::{clean_q.lower()}::{limit}"
    cached = _CACHE.get(cache_key)
    if cached and cached[0] > time.time():
        return cached[1][:limit], True

    seen: dict[str, DiscoveredArtistRecord] = {}

    # 1. Include verified language-relevant artists matching query (ensures top relevant
    #    artists like Anirudh Ravichander, A. R. Rahman, etc. always surface for Tamil, etc.)
    for lang in clean_langs:
        for artist_name, role in VERIFIED_LANGUAGE_ARTISTS.get(lang.lower(), []):
            if clean_q and clean_q.lower() not in artist_name.lower():
                continue
            key = artist_name.lower()
            if key in seen:
                if lang not in seen[key]["languages"]:
                    seen[key]["languages"].append(lang)
                continue
            seen[key] = {
                "id": f"verified:{key.replace(' ', '_')}",
                "name": artist_name,
                "entityType": role,
                "languages": [lang],
                "imageUrl": None,
                "verified": True,
                "source": "verified_catalog",
            }

    # 2. Query live MusicBrainz API for dynamic discovery beyond curated seeds
    mb_artists = await _query_musicbrainz(clean_langs, clean_q, limit)
    is_live = len(mb_artists) > 0
    for art in mb_artists:
        key = art["name"].lower()
        if key not in seen:
            seen[key] = art
        else:
            # Upgrade ID to canonical MusicBrainz ID when matched
            seen[key]["id"] = art["id"]
            seen[key]["source"] = "musicbrainz"

    final_list = list(seen.values())[:limit]
    if final_list:
        _CACHE[cache_key] = (time.time() + CACHE_TTL_SECONDS, final_list)
    return final_list, is_live
