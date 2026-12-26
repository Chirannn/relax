import type { LocalTrackRecord, SupportedAudioFormat } from '../types';

export type LocalSortField =
  | 'title'
  | 'artist'
  | 'album'
  | 'duration'
  | 'dateAdded'
  | 'year'
  | 'fileSize'
  | 'bitrate'
  | 'playCount'
  | 'lastPlayed';

export interface LocalSearchFilter {
  query?: string;
  artist?: string;
  album?: string;
  genre?: string;
  folderName?: string;
  format?: SupportedAudioFormat;
  favoritesOnly?: boolean;
  availableOnly?: boolean;
  includeHiddenDuplicates?: boolean;
  sortBy?: LocalSortField;
  sortDir?: 'asc' | 'desc';
}

function normalize(val?: string | number): string {
  if (val === undefined || val === null) return '';
  const str = String(val);
  // Fast path for ASCII strings avoids expensive Unicode NFKD normalization
  return /^[\x00-\x7F]*$/.test(str) ? str.toLowerCase() : str.normalize('NFKD').toLowerCase();
}

export function searchAndFilterLocalTracks(
  tracks: LocalTrackRecord[],
  filter: LocalSearchFilter = {}
): LocalTrackRecord[] {
  const q = normalize(filter.query).trim();
  const terms = q ? q.split(/\s+/).filter(Boolean) : [];

  const filtered = tracks.filter((track) => {
    if (!filter.includeHiddenDuplicates && track.hiddenAsDuplicate) return false;
    if (filter.favoritesOnly && !track.isFavorite) return false;
    if (filter.availableOnly && !track.isAvailable) return false;
    if (filter.format && track.format !== filter.format) return false;
    if (filter.folderName && track.folderName !== filter.folderName) return false;

    const eff = { ...track.metadata, ...track.overrides };
    if (filter.artist && normalize(eff.artist) !== normalize(filter.artist)) return false;
    if (filter.album && normalize(eff.album) !== normalize(filter.album)) return false;
    if (filter.genre && normalize(eff.genre) !== normalize(filter.genre)) return false;

    if (terms.length > 0) {
      const haystack = [
        eff.title,
        eff.artist,
        eff.albumArtist,
        eff.album,
        eff.genre,
        eff.year,
        track.fileName,
        track.folderName,
      ]
        .map(normalize)
        .join(' ');

      for (const term of terms) {
        if (!haystack.includes(term)) return false;
      }
    }

    return true;
  });

  const sortBy = filter.sortBy ?? 'dateAdded';
  const dir = filter.sortDir === 'asc' ? 1 : -1;

  return [...filtered].sort((a, b) => {
    const ea = { ...a.metadata, ...a.overrides };
    const eb = { ...b.metadata, ...b.overrides };
    switch (sortBy) {
      case 'title':
        return ea.title.localeCompare(eb.title) * dir;
      case 'artist':
        return (ea.artist ?? '').localeCompare(eb.artist ?? '') * dir;
      case 'album':
        return (ea.album ?? '').localeCompare(eb.album ?? '') * dir;
      case 'duration':
        return (ea.durationMs - eb.durationMs) * dir;
      case 'year':
        return ((ea.year ?? 0) - (eb.year ?? 0)) * dir;
      case 'fileSize':
        return (a.fileSize - b.fileSize) * dir;
      case 'bitrate':
        return ((ea.bitrate ?? 0) - (eb.bitrate ?? 0)) * dir;
      case 'playCount':
        return (a.playCount - b.playCount) * dir;
      case 'lastPlayed':
        return ((a.lastPlayedAt ?? 0) - (b.lastPlayedAt ?? 0)) * dir;
      case 'dateAdded':
      default:
        return (a.importedAt - b.importedAt) * dir;
    }
  });
}
