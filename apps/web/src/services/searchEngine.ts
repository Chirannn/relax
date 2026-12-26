import type { AlbumSummary, ArtistSummary, Track, UnifiedPlaylist } from '@relax/shared-types';

export type SearchIntent =
  | 'general'
  | 'artist_search'
  | 'album_search'
  | 'genre_search'
  | 'mood_search'
  | 'language_search'
  | 'year_search'
  | 'local_search'
  | 'library_search';

export interface ParsedSearchQuery {
  raw: string;
  freeText: string;
  normalizedText: string;
  tokens: string[];
  intent: SearchIntent;
  operators: {
    artist?: string;
    album?: string;
    genre?: string;
    language?: string;
    year?: number;
    source?: 'local' | 'online';
    format?: string;
  };
}

const VERIFIED_ALIASES: Record<string, string[]> = {
  'ar rahman': ['a. r. rahman', 'a.r. rahman', 'rahman'],
  'a. r. rahman': ['ar rahman', 'a.r. rahman'],
  tamil: ['தமிழ்'],
  'தமிழ்': ['tamil'],
  kadhal: ['காதல்'],
  'காதல்': ['kadhal'],
  hindi: ['हिंदी'],
  'हिंदी': ['hindi'],
};

const VERSION_TAGS = ['live', 'remix', 'acoustic', 'remaster', 'remastered', 'instrumental', 'cover'];

export function normalizeSearchText(input: string): string {
  const trimmed = input.trim().replace(/\s+/g, ' ');
  if (/^[\x00-\x7F]*$/.test(trimmed)) {
    return trimmed.toLowerCase();
  }
  // Preserve Tamil/Hindi/other non-Latin combining marks while stripping Latin accents
  return trimmed
    .normalize('NFC')
    .toLowerCase();
}

export function parseSearchQuery(rawQuery: string): ParsedSearchQuery {
  const raw = rawQuery.slice(0, 200);
  const operators: ParsedSearchQuery['operators'] = {};

  const operatorRegex = /\b(artist|album|genre|language|year|source|format):(?:"([^"]+)"|(\S+))/gi;
  const freeParts: string[] = [];
  let lastIndex = 0;

  for (const match of raw.matchAll(operatorRegex)) {
    const idx = match.index ?? 0;
    if (idx > lastIndex) {
      freeParts.push(raw.slice(lastIndex, idx));
    }
    const key = match[1].toLowerCase();
    const val = (match[2] ?? match[3] ?? '').trim();
    if (val) {
      if (key === 'artist') operators.artist = val;
      else if (key === 'album') operators.album = val;
      else if (key === 'genre') operators.genre = val;
      else if (key === 'language') operators.language = val;
      else if (key === 'year') {
        const y = parseInt(val, 10);
        if (!Number.isNaN(y) && y > 1900 && y < 2100) operators.year = y;
      } else if (key === 'source' && (val.toLowerCase() === 'local' || val.toLowerCase() === 'online')) {
        operators.source = val.toLowerCase() as 'local' | 'online';
      } else if (key === 'format') {
        operators.format = val.toLowerCase();
      }
    }
    lastIndex = idx + match[0].length;
  }

  if (lastIndex < raw.length) {
    freeParts.push(raw.slice(lastIndex));
  }

  const freeText = freeParts.join(' ').replace(/\s+/g, ' ').trim();
  const normalizedText = normalizeSearchText(freeText);
  const tokens = normalizedText ? normalizedText.split(' ').filter(Boolean) : [];

  let intent: SearchIntent = 'general';
  if (operators.source === 'local' || tokens.includes('local') || tokens.includes('flac')) {
    intent = 'local_search';
  } else if (tokens.includes('liked') || tokens.includes('playlist')) {
    intent = 'library_search';
  } else if (operators.artist) {
    intent = 'artist_search';
  } else if (operators.album) {
    intent = 'album_search';
  } else if (operators.genre) {
    intent = 'genre_search';
  } else if (operators.language) {
    intent = 'language_search';
  } else if (operators.year) {
    intent = 'year_search';
  }

  return {
    raw,
    freeText,
    normalizedText,
    tokens,
    intent,
    operators,
  };
}

export function damerauLevenshtein(a: string, b: string): number {
  if (a === b) return 0;
  const la = a.length;
  const lb = b.length;
  if (la === 0) return lb;
  if (lb === 0) return la;
  if (Math.abs(la - lb) > 3) return Math.abs(la - lb);

  const dp: number[][] = Array.from({ length: la + 1 }, () => Array(lb + 1).fill(0));
  for (let i = 0; i <= la; i += 1) dp[i][0] = i;
  for (let j = 0; j <= lb; j += 1) dp[0][j] = j;

  for (let i = 1; i <= la; i += 1) {
    for (let j = 1; j <= lb; j += 1) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      dp[i][j] = Math.min(dp[i - 1][j] + 1, dp[i][j - 1] + 1, dp[i - 1][j - 1] + cost);
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) {
        dp[i][j] = Math.min(dp[i][j], dp[i - 2][j - 2] + cost);
      }
    }
  }
  return dp[la][lb];
}

export function findDidYouMean(query: string, vocabulary: string[]): string | null {
  const clean = normalizeSearchText(query);
  if (!clean || clean.length < 3 || vocabulary.length === 0) return null;

  let bestTerm: string | null = null;
  let bestDist = 3; // max 2 edits

  for (const term of vocabulary) {
    const normTerm = normalizeSearchText(term);
    if (!normTerm || normTerm === clean) return null;
    if (Math.abs(normTerm.length - clean.length) > 2) continue;
    const dist = damerauLevenshtein(clean, normTerm);
    if (dist > 0 && dist < bestDist) {
      bestDist = dist;
      bestTerm = term;
    }
  }

  return bestTerm;
}

export function scoreTrackRelevance(
  track: Track,
  parsed: ParsedSearchQuery,
  likedIds?: Set<string>
): number {
  const title = normalizeSearchText(track.title);
  const artists = track.artists.map((a) => normalizeSearchText(a.name)).join(' ');
  const album = normalizeSearchText(track.album?.title ?? '');
  const genre = normalizeSearchText(track.genre ?? '');
  const q = parsed.normalizedText;

  // Apply structured operator filters strictly
  if (parsed.operators.source === 'local' && track.sourceType !== 'local') return 0;
  if (parsed.operators.source === 'online' && track.sourceType !== 'stream') return 0;
  if (parsed.operators.format && track.audioFormat?.toLowerCase() !== parsed.operators.format) return 0;
  if (parsed.operators.artist && !artists.includes(normalizeSearchText(parsed.operators.artist))) return 0;
  if (parsed.operators.album && !album.includes(normalizeSearchText(parsed.operators.album))) return 0;
  if (parsed.operators.genre && !genre.includes(normalizeSearchText(parsed.operators.genre))) return 0;
  if (parsed.operators.year && track.releaseDate && !track.releaseDate.startsWith(String(parsed.operators.year))) {
    return 0;
  }

  if (!q) return 10;

  let score = 0;
  const queryVariants = [q, ...(VERIFIED_ALIASES[q] ?? [])];

  for (const variant of queryVariants) {
    if (title === variant) score = Math.max(score, 100);
    else if (artists === variant) score = Math.max(score, 90);
    else if (title.startsWith(variant)) score = Math.max(score, 70);
    else if (artists.startsWith(variant)) score = Math.max(score, 65);
    else if (title.includes(variant) || artists.includes(variant) || album.includes(variant)) {
      score = Math.max(score, 50);
    }
  }

  if (score === 0 && parsed.tokens.length > 0) {
    const combined = `${title} ${artists} ${album} ${genre}`;
    let matchedTokens = 0;
    for (const tok of parsed.tokens) {
      const aliases = [tok, ...(VERIFIED_ALIASES[tok] ?? [])];
      if (aliases.some((al) => combined.includes(al))) {
        matchedTokens += 1;
      }
    }
    if (matchedTokens === parsed.tokens.length) {
      score = 35;
    } else if (matchedTokens > 0) {
      score = 15 * (matchedTokens / parsed.tokens.length);
    }
  }

  if (score === 0) return 0;

  if (track.isPlayable) score += 10;
  if (likedIds?.has(track.id)) score += 8;
  return score;
}

export function extractVersionSignature(title: string): string {
  const lower = title.toLowerCase();
  const found = VERSION_TAGS.filter((tag) => lower.includes(tag));
  return found.join('|');
}

export function deduplicateRankedTracks(tracks: Track[]): Track[] {
  const seen = new Set<string>();
  const result: Track[] = [];
  for (const t of tracks) {
    const versionSig = extractVersionSignature(t.title);
    const key = t.isrc
      ? `isrc:${t.isrc}:${versionSig}`
      : `${normalizeSearchText(t.title)}|${normalizeSearchText(t.artists[0]?.name ?? '')}|${versionSig}|${t.sourceType}`;
    if (!seen.has(key)) {
      seen.add(key);
      result.push(t);
    }
  }
  return result;
}

export function buildAutocompleteSuggestions(
  query: string,
  sources: {
    recentSearches: string[];
    tracks: Track[];
    artists: ArtistSummary[];
    albums: AlbumSummary[];
    playlists: UnifiedPlaylist[];
  },
  limit = 8
): string[] {
  const q = normalizeSearchText(query);
  const candidates: string[] = [];
  const seen = new Set<string>();

  const pushIfMatch = (val: string) => {
    const clean = val.trim();
    const norm = normalizeSearchText(clean);
    if (!clean || seen.has(norm)) return;
    if (!q || norm.includes(q)) {
      seen.add(norm);
      candidates.push(clean);
    }
  };

  for (const r of sources.recentSearches) pushIfMatch(r);
  for (const a of sources.artists) pushIfMatch(a.name);
  for (const t of sources.tracks) pushIfMatch(t.title);
  for (const alb of sources.albums) pushIfMatch(alb.title);
  for (const pl of sources.playlists) pushIfMatch(pl.title);

  return candidates.slice(0, limit);
}
