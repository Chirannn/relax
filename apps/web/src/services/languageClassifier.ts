import type { Track } from '@relax/shared-types';

export const SUPPORTED_MUSIC_LANGUAGES = [
  'Tamil',
  'English',
  'Hindi',
  'Telugu',
  'Malayalam',
  'Kannada',
  'Punjabi',
  'Bengali',
  'Marathi',
  'Gujarati',
  'Urdu',
  'Korean',
  'Japanese',
  'Spanish',
  'French',
  'Arabic',
] as const;

export type LanguageConfidence = 'high' | 'medium' | 'low';

export interface LanguageClassification {
  language: string | null;
  confidence: LanguageConfidence;
  isMultilingual: boolean;
}

const SCRIPT_PATTERNS: Array<{ lang: string; regex: RegExp }> = [
  { lang: 'Tamil', regex: /[\u0B80-\u0BFF]/ },
  { lang: 'Telugu', regex: /[\u0C00-\u0C7F]/ },
  { lang: 'Malayalam', regex: /[\u0D00-\u0D7F]/ },
  { lang: 'Kannada', regex: /[\u0C80-\u0CFF]/ },
  { lang: 'Punjabi', regex: /[\u0A00-\u0A7F]/ },
  { lang: 'Bengali', regex: /[\u0980-\u09FF]/ },
  { lang: 'Gujarati', regex: /[\u0A80-\u0AFF]/ },
  { lang: 'Hindi', regex: /[\u0900-\u097F]/ },
  { lang: 'Arabic', regex: /[\u0600-\u06FF]/ },
  { lang: 'Korean', regex: /[\uAC00-\uD7AF]/ },
  { lang: 'Japanese', regex: /[\u3040-\u30FF]/ },
];

const KEYWORD_MAP: Array<{ lang: string; regex: RegExp }> = [
  { lang: 'Tamil', regex: /\b(tamil|kollywood|chennai)\b/i },
  { lang: 'Hindi', regex: /\b(hindi|bollywood)\b/i },
  { lang: 'Telugu', regex: /\b(telugu|tollywood)\b/i },
  { lang: 'Malayalam', regex: /\b(malayalam|mollywood)\b/i },
  { lang: 'Kannada', regex: /\b(kannada|sandalwood)\b/i },
  { lang: 'Punjabi', regex: /\b(punjabi|bhangra)\b/i },
  { lang: 'Bengali', regex: /\b(bengali|bangla)\b/i },
  { lang: 'Marathi', regex: /\b(marathi)\b/i },
  { lang: 'Gujarati', regex: /\b(gujarati)\b/i },
  { lang: 'Urdu', regex: /\b(urdu|ghazal|qawwali)\b/i },
  { lang: 'Korean', regex: /\b(k-pop|kpop|korean)\b/i },
  { lang: 'Japanese', regex: /\b(j-pop|jpop|japanese|anime)\b/i },
  { lang: 'Spanish', regex: /\b(spanish|reggaeton|latino)\b/i },
  { lang: 'French', regex: /\b(french|chanson)\b/i },
  { lang: 'Arabic', regex: /\b(arabic|khaleeji)\b/i },
  { lang: 'English', regex: /\b(english)\b/i },
];

export function isRelaxMusicSource(track: Track): boolean {
  if (track.sourceType === 'local') return true;
  if (track.sourceType === 'offline_licensed') return !['spotify', 'audius', 'internet_archive'].includes(track.providerId ?? '');
  return track.providerId === 'youtube' || track.audioFormat === 'youtube_iframe';
}

export function isEligibleRecommendationTrack(track: Track): boolean {
  return track.isPlayable && isRelaxMusicSource(track);
}

export function classifyTrackLanguage(track: Track): LanguageClassification {
  const explicitLang = (track as Track & { language?: string }).language?.trim();
  if (explicitLang) {
    return {
      language: explicitLang,
      confidence: 'high',
      isMultilingual: explicitLang.includes(',') || explicitLang.includes('/'),
    };
  }

  const text = [track.title, track.album?.title, track.genre].filter(Boolean).join(' ');
  const matched = new Set<string>();

  for (const { lang, regex } of SCRIPT_PATTERNS) {
    if (regex.test(text)) matched.add(lang);
  }
  for (const { lang, regex } of KEYWORD_MAP) {
    if (regex.test(text)) matched.add(lang);
  }

  if (matched.size > 0) {
    const [first] = Array.from(matched);
    return {
      language: first,
      confidence: 'medium',
      isMultilingual: matched.size > 1,
    };
  }

  // Pure ASCII title with no non-English script/keyword signals: low-confidence English
  if (/^[\x20-\x7E]+$/.test(track.title) && track.title.trim().length > 0) {
    return { language: 'English', confidence: 'low', isMultilingual: false };
  }

  return { language: null, confidence: 'low', isMultilingual: false };
}

export function filterTracksByLanguage(
  tracks: Track[],
  preferredLanguages: string[],
  strictFiltering: boolean,
  hiddenTrackIds: string[] = [],
  hiddenArtistNames: string[] = [],
): Track[] {
  const normalizedLangs = new Set(preferredLanguages.map((l) => l.trim().toLowerCase()).filter(Boolean));
  const hiddenIds = new Set(hiddenTrackIds);
  const hiddenArtists = new Set(hiddenArtistNames.map((a) => a.trim().toLowerCase()));

  return tracks.filter((track) => {
    if (!isEligibleRecommendationTrack(track)) return false;
    if (hiddenIds.has(track.id)) return false;
    if (track.artists.some((a) => hiddenArtists.has(a.name.trim().toLowerCase()))) return false;

    if (!strictFiltering || normalizedLangs.size === 0) {
      return true;
    }

    const classified = classifyTrackLanguage(track);
    if (!classified.language) return false;
    const matchesPreferred = normalizedLangs.has(classified.language.toLowerCase());
    if (!matchesPreferred) return false;

    // When strict filtering is enabled, exclude uncertain non-explicit classifications
    // unless English is selected and title is verified ASCII.
    if (classified.confidence === 'low' && classified.language !== 'English') {
      return false;
    }
    return true;
  });
}
