import re
from typing import Literal

EntityClassification = Literal[
    "singer",
    "composer",
    "music_director",
    "rapper",
    "musician",
    "band",
    "music_producer",
    "record_label",
    "distributor",
    "publisher",
    "youtube_channel",
    "unknown_entity",
]

ELIGIBLE_ARTIST_TYPES: frozenset[EntityClassification] = frozenset(
    {
        "singer",
        "composer",
        "music_director",
        "rapper",
        "musician",
        "band",
        "music_producer",
    }
)

RECORD_LABEL_PATTERNS: tuple[str, ...] = (
    "sony music",
    "divo",
    "lahari",
    "t-series",
    "t series",
    "kbsmusiclabel",
    "kbs music",
    "think music",
    "saregama",
    "aditya music",
    "zee music",
    "junglee music",
    "tips official",
    "tips music",
    "yrf",
    "yash raj",
    "eros now",
    "speed records",
    "white hill",
    "geet mp3",
    "venus",
    "anand audio",
    "mrt music",
    "muzik247",
    "satyam audios",
    "manorama music",
    "millennium audios",
    "star music",
    "five star audio",
    "trendmusic",
    "trend music",
    "universal music",
    "warner music",
    "atlantic records",
    "columbia records",
    "republic records",
    "interscope",
    "def jam",
    "rca records",
    "capitol records",
    "island records",
    "spinnin",
    "monstercat",
    "records",
    "recordings",
    "music label",
    "record label",
    "audio",
    "audios",
)

DISTRIBUTOR_PATTERNS: tuple[str, ...] = (
    "distrokid",
    "tunecore",
    "cd baby",
    "cdbaby",
    "amuse",
    "unitedmasters",
    "believe digital",
    "believe music",
    "ingrooves",
    "the orchard",
    "empire distribution",
    "symphonic",
    "awal",
    "onerpm",
    "distributor",
    "distribution",
)

PUBLISHER_PATTERNS: tuple[str, ...] = (
    "publishing",
    "publisher",
    "copyright",
    "music rights",
    "enterprises",
    "productions",
    "production",
    "pictures",
    "films",
    "studios",
    "studio",
    "entertainment",
    "media",
    "network",
    "sun tv",
    "sun pictures",
    "lyca",
    "red giant",
    "hombale",
    "mythri",
    "7 screen",
    "raaj kamal",
    "wunderbar",
    "2d entertainment",
)

YOUTUBE_CHANNEL_PATTERNS: tuple[str, ...] = (
    "vevo",
    "official channel",
    "youtube",
    "jukebox",
    "lyrical",
    "lyric video",
    "full video",
    "video song",
    "hd video",
    "4k",
    "hits",
    "playlist",
    "fm",
    "radio",
    "tv",
    "channel",
    "trending",
    "status",
    "whatsapp",
    "bgm",
)

UNKNOWN_ENTITY_NAMES: frozenset[str] = frozenset(
    {
        "",
        "unknown",
        "unknown artist",
        "various",
        "various artists",
        "youtube",
        "youtube channel",
        "official",
        "music",
        "songs",
        "song",
        "audio",
        "video",
        "lyrical",
        "lyrics",
        "teaser",
        "trailer",
        "promo",
        "full song",
        "full video",
        "hd",
        "4k",
        "na",
        "n/a",
        "none",
    }
)

PROMO_BRACKET_RE = re.compile(
    r"[\(\[][^\)\]]*(?:official|video|audio|lyric|lyrical|teaser|trailer|promo|hd|4k|full\s*song|from\s+[\"']?[^\"'\)\]]+[\"']?|feat\.?|ft\.?)[^\)\]]*[\)\]]",
    re.IGNORECASE,
)
PROMO_SUFFIX_RE = re.compile(
    r"\b(?:official\s*(?:music\s*)?(?:video|audio|lyric(?:al)?\s*video)|full\s*(?:video\s*)?song|lyric(?:al)?\s*video|video\s*song|audio\s*song|teaser|trailer|promo|4k|hd)\b",
    re.IGNORECASE,
)
FEAT_SPLIT_RE = re.compile(r"\s*(?:,|&|\band\b|\bft\.?\b|\bfeat\.?\b|\bfeaturing\b|\bx\b)\s*", re.IGNORECASE)
CREDIT_LINE_RE = re.compile(
    r"^(?:singers?|vocals?|sung\s+by|music(?:\s+director)?|composed\s+by|composer|artists?|starring\s*&\s*music|rap|rapper|lyrics?\s*&\s*music|featuring)\s*[:\-]\s*(.+)$",
    re.IGNORECASE,
)


def _normalize_token(name: str) -> str:
    return re.sub(r"\s+", " ", (name or "").strip()).lower()


def classify_entity_name(name: str, context: str = "") -> EntityClassification:
    raw = re.sub(r"\s+", " ", (name or "").strip())
    lower = raw.lower()
    ctx = (context or "").lower()

    if not raw or lower in UNKNOWN_ENTITY_NAMES or len(raw) < 2 or len(raw) > 80:
        return "unknown_entity"
    if re.fullmatch(r"[\d\W_]+", raw):
        return "unknown_entity"

    if any(pat in lower for pat in DISTRIBUTOR_PATTERNS):
        return "distributor"
    if any(pat in lower for pat in RECORD_LABEL_PATTERNS):
        return "record_label"
    if any(pat in lower for pat in PUBLISHER_PATTERNS):
        return "publisher"
    if lower.endswith("vevo") or any(pat in lower for pat in YOUTUBE_CHANNEL_PATTERNS):
        return "youtube_channel"

    if "band" in ctx or "group" in ctx or "orchestra" in ctx or "quartet" in ctx:
        return "band"
    if "music director" in ctx:
        return "music_director"
    if "composer" in ctx or "composed by" in ctx:
        return "composer"
    if "producer" in ctx or "prod." in ctx:
        return "music_producer"
    if "rap" in ctx or "hip-hop" in ctx or "hip hop" in ctx:
        return "rapper"
    if "singer" in ctx or "vocal" in ctx or "sung by" in ctx:
        return "singer"

    return "musician"


def is_eligible_music_artist(classification: EntityClassification) -> bool:
    return classification in ELIGIBLE_ARTIST_TYPES


def clean_candidate_artist_name(raw: str) -> str:
    text = re.sub(r"\s+", " ", (raw or "").strip())
    text = re.sub(r"\s*-\s*Topic$", "", text, flags=re.IGNORECASE).strip()
    text = re.sub(r"^by\s+", "", text, flags=re.IGNORECASE).strip()
    text = text.strip(" |-•·–—\"'()[]")
    return text


def _split_and_filter_artists(raw_segment: str, context: str = "") -> list[str]:
    cleaned = PROMO_BRACKET_RE.sub("", raw_segment)
    cleaned = PROMO_SUFFIX_RE.sub("", cleaned).strip()
    parts = FEAT_SPLIT_RE.split(cleaned)
    results: list[str] = []
    seen: set[str] = set()
    for part in parts:
        candidate = clean_candidate_artist_name(part)
        if not candidate:
            continue
        cls = classify_entity_name(candidate, context)
        if is_eligible_music_artist(cls):
            key = candidate.lower()
            if key not in seen:
                seen.add(key)
                results.append(candidate)
    return results


def extract_youtube_artists(
    title: str,
    channel_title: str,
    description: str = "",
) -> list[tuple[str, EntityClassification]]:
    """Extract verified/plausible performing artists & composers from YouTube metadata.

    Never blindly returns a record label, distributor, publisher, or generic channel name.
    """
    candidates: list[tuple[str, EntityClassification]] = []
    seen: set[str] = set()

    def _add(name: str, context: str = "") -> None:
        clean = clean_candidate_artist_name(name)
        if not clean:
            return
        cls = classify_entity_name(clean, context)
        if not is_eligible_music_artist(cls):
            return
        key = clean.lower()
        if key not in seen:
            seen.add(key)
            candidates.append((clean, cls))

    # 1. Explicit description credits (highest confidence)
    if description:
        lines = [ln.strip() for ln in description.splitlines() if ln.strip()]
        # YouTube Auto-generated "Provided to YouTube by ..." format
        if any("auto-generated by youtube" in ln.lower() for ln in lines):
            for ln in lines:
                if " · " in ln:
                    parts = [p.strip() for p in ln.split(" · ")[1:]]
                    for p in parts:
                        _add(p, "singer")
        for ln in lines[:40]:
            m = CREDIT_LINE_RE.match(ln)
            if m:
                role_ctx = ln[: m.start(1)]
                for art in _split_and_filter_artists(m.group(1), role_ctx):
                    _add(art, role_ctx)

    # 2. Featured artists in title e.g. "(feat. X)" or "ft. Y"
    feat_match = re.findall(r"(?:\bft\.?|\bfeat\.?|\bfeaturing)\s+([^()\[\]|–-]+)", title, re.IGNORECASE)
    for fm in feat_match:
        for art in _split_and_filter_artists(fm, "singer"):
            _add(art, "singer")

    # 3. Title "Artist - Track" format (common in Western & indie music)
    stripped_title = PROMO_BRACKET_RE.sub("", title)
    stripped_title = PROMO_SUFFIX_RE.sub("", stripped_title).strip()
    if "|" not in stripped_title and " - " in stripped_title:
        left, _right = stripped_title.split(" - ", 1)
        left_clean = clean_candidate_artist_name(left)
        # Only treat left side as artist if it doesn't look like a song/movie tag
        if left_clean and len(left_clean.split()) <= 5:
            for art in _split_and_filter_artists(left_clean, "musician"):
                _add(art, "musician")

    # 4. Pipe-delimited Indian / film music titles:
    #    e.g. "Naa Ready | Leo | Thalapathy Vijay | Anirudh Ravichander"
    if "|" in stripped_title:
        segments = [clean_candidate_artist_name(s) for s in stripped_title.split("|")]
        # Skip the first segment (usually the song title); inspect trailing credit segments
        for seg in segments[1:]:
            if not seg or len(seg.split()) > 6:
                continue
            cls = classify_entity_name(seg, "musician")
            if is_eligible_music_artist(cls):
                for art in _split_and_filter_artists(seg, "musician"):
                    _add(art, "musician")

    # 5. YouTube "- Topic" channels represent the actual artist
    if channel_title and channel_title.strip().lower().endswith(" - topic"):
        topic_artist = clean_candidate_artist_name(channel_title)
        _add(topic_artist, "musician")

    # 6. Only if no credits were found yet, allow the channel name ONLY if it classifies as an artist
    if not candidates and channel_title:
        _add(channel_title, "musician")

    return candidates


COMPILATION_OR_NON_SONG_RE = re.compile(
    r"\b(?:jukebox|non[- ]?stop|full\s*album|mashup(?:\s*compilation)?|official\s*trailer|movie\s*trailer|interview|audio\s*jukebox|back\s*to\s*back\s*songs|top\s*\d+|hit\s*songs|trending\s*.*songs|songs\s*collection|playlist|repeat\s*-\s*audio)\b",
    re.IGNORECASE,
)


def normalize_song_display_title(raw_title: str) -> str:
    """Clean promotional YouTube video suffixes into a crisp song title."""
    title = re.sub(r"\s+", " ", (raw_title or "").strip())
    if not title:
        return "Untitled"

    # Strip promotional brackets like (Official Video), [4K], (Lyrical)
    cleaned = PROMO_BRACKET_RE.sub("", title)
    cleaned = PROMO_SUFFIX_RE.sub("", cleaned)

    # For pipe-delimited film song titles ("Song | Movie | Artist"), take the song segment
    if "|" in cleaned:
        first_seg = cleaned.split("|", 1)[0].strip(" |-•·–—")
        if first_seg:
            cleaned = first_seg

    # If "Artist - Song (Official Video)", keep clean song or full cleaned title
    cleaned = re.sub(r"\s+", " ", cleaned).strip(" |-•·–—")
    return cleaned if len(cleaned) >= 2 else title


def is_compilation_or_non_song(raw_title: str, duration_ms: int = 0) -> bool:
    """Exclude long music compilations, jukeboxes, trailers, and interviews from song feeds."""
    if duration_ms > 15 * 60 * 1000:
        return True
    return bool(COMPILATION_OR_NON_SONG_RE.search(raw_title or ""))

