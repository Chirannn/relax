import type { LocalPlaylistRecord, LocalTrackRecord } from '../types';

export function exportPlaylistToM3U(
  playlist: LocalPlaylistRecord,
  tracksById: Map<string, LocalTrackRecord>
): string {
  const lines: string[] = ['#EXTM3U', `#PLAYLIST:${playlist.title}`];
  for (const id of playlist.trackIds) {
    const track = tracksById.get(id);
    if (!track) continue;
    const eff = { ...track.metadata, ...track.overrides };
    const seconds = Math.round(eff.durationMs / 1000);
    const artist = eff.artist ?? 'Unknown Artist';
    lines.push(`#EXTINF:${seconds},${artist} - ${eff.title}`);
    lines.push(track.filePath || track.fileName);
  }
  return lines.join('\n');
}

export function parseM3U(content: string): { title?: string; paths: string[] } {
  const lines = content.split(/\r?\n/).map((l) => l.trim());
  let title: string | undefined;
  const paths: string[] = [];

  for (const line of lines) {
    if (!line) continue;
    if (line.startsWith('#PLAYLIST:')) {
      title = line.slice('#PLAYLIST:'.length).trim() || undefined;
    } else if (!line.startsWith('#')) {
      paths.push(line);
    }
  }
  return { title, paths };
}
