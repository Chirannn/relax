export type EntityClassification =
  | 'singer'
  | 'composer'
  | 'music_director'
  | 'rapper'
  | 'musician'
  | 'band'
  | 'music_producer'
  | 'record_label'
  | 'distributor'
  | 'publisher'
  | 'youtube_channel'
  | 'unknown_entity';

const ELIGIBLE_TYPES = new Set<EntityClassification>([
  'singer',
  'composer',
  'music_director',
  'rapper',
  'musician',
  'band',
  'music_producer',
]);

const LABEL_PATTERNS = [
  'sony music',
  'divo',
  'lahari',
  't-series',
  't series',
  'kbsmusiclabel',
  'kbs music',
  'think music',
  'saregama',
  'aditya music',
  'zee music',
  'junglee music',
  'tips official',
  'tips music',
  'yrf',
  'yash raj',
  'eros now',
  'speed records',
  'white hill',
  'geet mp3',
  'venus',
  'anand audio',
  'mrt music',
  'muzik247',
  'satyam audios',
  'manorama music',
  'millennium audios',
  'star music',
  'five star audio',
  'trendmusic',
  'trend music',
  'universal music',
  'warner music',
  'atlantic records',
  'columbia records',
  'republic records',
  'interscope',
  'def jam',
  'rca records',
  'capitol records',
  'island records',
  'spinnin',
  'monstercat',
  'records',
  'recordings',
  'music label',
  'record label',
  'audio',
  'audios',
];

const DISTRIBUTOR_PATTERNS = [
  'distrokid',
  'tunecore',
  'cd baby',
  'cdbaby',
  'amuse',
  'unitedmasters',
  'believe digital',
  'believe music',
  'ingrooves',
  'the orchard',
  'empire distribution',
  'symphonic',
  'awal',
  'onerpm',
  'distributor',
  'distribution',
];

const PUBLISHER_PATTERNS = [
  'publishing',
  'publisher',
  'copyright',
  'music rights',
  'enterprises',
  'productions',
  'production',
  'pictures',
  'films',
  'studios',
  'studio',
  'entertainment',
  'media',
  'network',
  'sun tv',
  'sun pictures',
  'lyca',
  'red giant',
  'hombale',
  'mythri',
  '7 screen',
  'raaj kamal',
  'wunderbar',
  '2d entertainment',
];

const CHANNEL_PATTERNS = [
  'vevo',
  'official channel',
  'youtube',
  'jukebox',
  'lyrical',
  'lyric video',
  'full video',
  'video song',
  'hd video',
  '4k',
  'hits',
  'playlist',
  'fm',
  'radio',
  'tv',
  'channel',
  'trending',
  'status',
  'whatsapp',
  'bgm',
];

const UNKNOWN_NAMES = new Set([
  '',
  'unknown',
  'unknown artist',
  'various',
  'various artists',
  'youtube',
  'youtube channel',
  'official',
  'music',
  'songs',
  'song',
  'audio',
  'video',
  'lyrical',
  'lyrics',
  'teaser',
  'trailer',
  'promo',
  'full song',
  'full video',
  'hd',
  '4k',
  'na',
  'n/a',
  'none',
]);

export function classifyEntityName(name: string, context = ''): EntityClassification {
  const raw = (name || '').replace(/\s+/g, ' ').trim();
  const lower = raw.toLowerCase();
  const ctx = (context || '').toLowerCase();

  if (!raw || UNKNOWN_NAMES.has(lower) || raw.length < 2 || raw.length > 80) {
    return 'unknown_entity';
  }
  if (/^[\d\W_]+$/.test(raw)) {
    return 'unknown_entity';
  }

  if (DISTRIBUTOR_PATTERNS.some((p) => lower.includes(p))) return 'distributor';
  if (LABEL_PATTERNS.some((p) => lower.includes(p))) return 'record_label';
  if (PUBLISHER_PATTERNS.some((p) => lower.includes(p))) return 'publisher';
  if (lower.endsWith('vevo') || CHANNEL_PATTERNS.some((p) => lower.includes(p))) {
    return 'youtube_channel';
  }

  if (ctx.includes('band') || ctx.includes('group')) return 'band';
  if (ctx.includes('music director')) return 'music_director';
  if (ctx.includes('composer')) return 'composer';
  if (ctx.includes('producer')) return 'music_producer';
  if (ctx.includes('rap')) return 'rapper';
  if (ctx.includes('singer') || ctx.includes('vocal')) return 'singer';

  return 'musician';
}

export function isEligibleMusicArtist(cls: EntityClassification): boolean {
  return ELIGIBLE_TYPES.has(cls);
}

export function formatEntityRoleLabel(cls?: EntityClassification): string {
  switch (cls) {
    case 'music_director':
      return 'Music Director';
    case 'composer':
      return 'Composer';
    case 'singer':
      return 'Singer';
    case 'rapper':
      return 'Rapper';
    case 'band':
      return 'Band';
    case 'music_producer':
      return 'Producer';
    default:
      return 'Artist';
  }
}
