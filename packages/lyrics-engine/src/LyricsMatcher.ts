import type { Track } from '@relax/shared-types';

const VERSION_TAGS = ['live', 'acoustic', 'remix', 'instrumental', 'remaster', 'radio edit', 'extended'];

function normalizeText(input: string): string {
  return input
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export class LyricsMatcher {
  isLikelyInstrumental(track: Track): boolean {
    const title = track.title.toLowerCase();
    return /\b(instrumental|karaoke version|backing track)\b/.test(title);
  }

  computeConfidence(
    track: Track,
    candidate: {
      title: string;
      artistName: string;
      albumTitle?: string;
      durationMs?: number;
    }
  ): number {
    if (this.isLikelyInstrumental(track)) {
      return 0;
    }

    let score = 0;
    const tTitle = normalizeText(track.title);
    const cTitle = normalizeText(candidate.title);

    if (tTitle && cTitle) {
      if (tTitle === cTitle) score += 0.45;
      else if (tTitle.includes(cTitle) || cTitle.includes(tTitle)) score += 0.3;
    }

    const tArtists = track.artists.map((a) => normalizeText(a.name)).filter(Boolean);
    const cArtist = normalizeText(candidate.artistName);
    if (cArtist && tArtists.some((a) => a === cArtist || a.includes(cArtist) || cArtist.includes(a))) {
      score += 0.35;
    }

    if (track.durationMs > 0 && candidate.durationMs && candidate.durationMs > 0) {
      const diffSec = Math.abs(track.durationMs - candidate.durationMs) / 1000;
      if (diffSec <= 2) score += 0.15;
      else if (diffSec <= 6) score += 0.08;
      else if (diffSec > 20) score -= 0.25;
    } else {
      score += 0.05;
    }

    if (track.album?.title && candidate.albumTitle) {
      if (normalizeText(track.album.title) === normalizeText(candidate.albumTitle)) {
        score += 0.05;
      }
    }

    // Penalize version mismatches (e.g. live vs studio)
    for (const tag of VERSION_TAGS) {
      const inTrack = track.title.toLowerCase().includes(tag);
      const inCand = candidate.title.toLowerCase().includes(tag);
      if (inTrack !== inCand) {
        score -= 0.2;
      }
    }

    return Math.max(0, Math.min(1, Math.round(score * 100) / 100));
  }
}
