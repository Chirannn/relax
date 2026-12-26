import type { DuplicateGroup, LocalTrackRecord } from '../types';

function normalizeText(value?: string): string {
  return (value ?? '')
    .normalize('NFKD')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim();
}

export function detectDuplicates(tracks: LocalTrackRecord[]): DuplicateGroup[] {
  const groups: DuplicateGroup[] = [];
  const byFingerprint = new Map<string, LocalTrackRecord[]>();

  for (const track of tracks) {
    const list = byFingerprint.get(track.fingerprint) ?? [];
    list.push(track);
    byFingerprint.set(track.fingerprint, list);
  }

  const alreadyGrouped = new Set<string>();
  let idx = 0;

  for (const [, groupTracks] of byFingerprint.entries()) {
    if (groupTracks.length > 1) {
      idx += 1;
      groups.push({
        groupId: `dup-fp-${idx}`,
        reason: 'identical_file',
        tracks: groupTracks,
      });
      for (const t of groupTracks) alreadyGrouped.add(t.id);
    }
  }

  const byMeta = new Map<string, LocalTrackRecord[]>();
  for (const track of tracks) {
    if (alreadyGrouped.has(track.id)) continue;
    const eff = { ...track.metadata, ...track.overrides };
    const title = normalizeText(eff.title);
    const artist = normalizeText(eff.artist);
    const durBucket = Math.round(eff.durationMs / 2000);
    if (!title) continue;
    const key = `${title}|${artist}|${durBucket}`;
    const list = byMeta.get(key) ?? [];
    list.push(track);
    byMeta.set(key, list);
  }

  for (const [, groupTracks] of byMeta.entries()) {
    if (groupTracks.length > 1) {
      idx += 1;
      groups.push({
        groupId: `dup-meta-${idx}`,
        reason: 'metadata_similarity',
        tracks: groupTracks,
      });
    }
  }

  return groups;
}
