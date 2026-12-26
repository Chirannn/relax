import type { SmartPlaylist, Track } from '@relax/shared-types';

const LOSSLESS_FORMATS = new Set(['flac', 'wav', 'alac', 'aiff']);

export function computeSmartPlaylists(
  localTracks: Track[],
  likedTracks: Track[]
): SmartPlaylist[] {
  const combinedMap = new Map<string, Track>();
  for (const t of [...localTracks, ...likedTracks]) {
    combinedMap.set(t.id, t);
  }
  const all = [...combinedMap.values()];

  return [
    {
      id: 'smart-local-only',
      title: 'Local Music Only',
      description: 'All playable tracks stored on your device',
      ruleSummary: 'sourceType == local',
      tracks: localTracks,
    },
    {
      id: 'smart-online-liked',
      title: 'Online Liked Mix',
      description: 'Liked tracks from authorized streaming providers',
      ruleSummary: 'sourceType == stream AND liked == true',
      tracks: likedTracks.filter((t) => t.sourceType === 'stream'),
    },
    {
      id: 'smart-lossless',
      title: 'High-Quality Audio',
      description: 'Lossless FLAC, WAV, AIFF, and ALAC tracks',
      ruleSummary: 'audioFormat IN (flac, wav, alac, aiff)',
      tracks: all.filter((t) => t.audioFormat && LOSSLESS_FORMATS.has(t.audioFormat.toLowerCase())),
    },
  ];
}
