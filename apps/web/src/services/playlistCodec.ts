import type { Track, UnifiedPlaylist } from '@relax/shared-types';

export type PlaylistExportFormat = 'json' | 'm3u' | 'csv';

export function exportUnifiedPlaylist(
  playlist: UnifiedPlaylist,
  format: PlaylistExportFormat
): string {
  if (format === 'm3u') {
    const lines = ['#EXTM3U', `#PLAYLIST:${playlist.title}`];
    for (const entry of playlist.entries) {
      const artist = entry.track.artists.map((a) => a.name).join(', ');
      lines.push(`#EXTINF:${Math.round(entry.track.durationMs / 1000)},${artist} - ${entry.track.title}`);
      // Never export temporary stream URLs or private local paths
      lines.push(`relax://${entry.track.providerId}/${entry.track.providerTrackId ?? entry.track.id}`);
    }
    return lines.join('\n');
  }

  if (format === 'csv') {
    const header = 'title,artist,album,durationMs,sourceType,providerId,trackId';
    const rows = playlist.entries.map((entry) => {
      const t = entry.track;
      const esc = (s: string) => `"${s.replace(/"/g, '""')}"`;
      return [
        esc(t.title),
        esc(t.artists.map((a) => a.name).join(', ')),
        esc(t.album?.title ?? ''),
        t.durationMs,
        t.sourceType,
        esc(t.providerId),
        esc(t.id),
      ].join(',');
    });
    return [header, ...rows].join('\n');
  }

  return JSON.stringify(
    {
      format: 'relax-playlist-v1',
      title: playlist.title,
      description: playlist.description,
      tracks: playlist.entries.map((e) => ({
        ...e.track,
        sourceUri: '', // Strip transient URIs on export
      })),
    },
    null,
    2
  );
}

export function importUnifiedPlaylist(
  rawContent: string,
  fallbackTitle = 'Imported Playlist'
): { title: string; tracks: Track[] } {
  const trimmed = rawContent.trim();
  if (trimmed.startsWith('{')) {
    const parsed = JSON.parse(trimmed) as { title?: string; tracks?: Track[] };
    return {
      title: parsed.title?.trim() || fallbackTitle,
      tracks: Array.isArray(parsed.tracks) ? parsed.tracks : [],
    };
  }

  if (trimmed.startsWith('#EXTM3U') || trimmed.includes('#EXTINF:')) {
    const lines = trimmed.split(/\r?\n/).map((l) => l.trim());
    let title = fallbackTitle;
    const tracks: Track[] = [];
    let pendingTitle = 'Unknown Track';
    let pendingDurationMs = 0;

    for (const line of lines) {
      if (!line) continue;
      if (line.startsWith('#PLAYLIST:')) {
        title = line.slice('#PLAYLIST:'.length).trim() || fallbackTitle;
      } else if (line.startsWith('#EXTINF:')) {
        const rest = line.slice('#EXTINF:'.length);
        const comma = rest.indexOf(',');
        if (comma >= 0) {
          const secs = parseInt(rest.slice(0, comma), 10);
          pendingDurationMs = Number.isNaN(secs) ? 0 : Math.max(0, secs) * 1000;
          pendingTitle = rest.slice(comma + 1).trim() || 'Unknown Track';
        }
      } else if (!line.startsWith('#')) {
        const parts = pendingTitle.split(' - ');
        const artistName = parts.length > 1 ? parts[0].trim() : 'Unknown Artist';
        const trackTitle = parts.length > 1 ? parts.slice(1).join(' - ').trim() : pendingTitle;
        tracks.push({
          id: `imp-${tracks.length + 1}-${Date.now()}`,
          title: trackTitle,
          artists: [{ id: `imp-art-${artistName.toLowerCase()}`, name: artistName }],
          durationMs: pendingDurationMs,
          sourceType: 'local',
          providerId: 'imported-ref',
          sourceUri: '',
          isPlayable: false,
          availabilityReason: 'Imported metadata reference. Match with local or online catalog to play.',
        });
      }
    }
    return { title, tracks };
  }

  throw new Error('Unsupported playlist format. Use RELAX JSON or M3U/M3U8.');
}
