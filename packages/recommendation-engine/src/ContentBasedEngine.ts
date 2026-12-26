import type { RecommendationItem, Track, UserTasteProfile } from '@relax/shared-types';

export class ContentBasedEngine {
  /**
   * Computes explainable content similarity between two tracks using artist, genre,
   * album, and duration proximity without fabricating missing audio features.
   */
  scoreTrackSimilarity(seed: Track, candidate: Track): { score: number; signals: string[] } {
    if (seed.id === candidate.id) return { score: 0, signals: [] };

    let score = 0;
    const signals: string[] = [];

    const seedArtists = new Set(seed.artists.map((a) => a.name.toLowerCase()));
    const sharedArtist = candidate.artists.find((a) => seedArtists.has(a.name.toLowerCase()));
    if (sharedArtist) {
      score += 0.45;
      signals.push(`Same artist (${sharedArtist.name})`);
    }

    if (seed.genre && candidate.genre && seed.genre.toLowerCase() === candidate.genre.toLowerCase()) {
      score += 0.3;
      signals.push(`Matching genre (${candidate.genre})`);
    }

    if (seed.album?.title && candidate.album?.title && seed.album.title.toLowerCase() === candidate.album.title.toLowerCase()) {
      score += 0.15;
      signals.push('Same album');
    }

    if (seed.durationMs > 0 && candidate.durationMs > 0) {
      const ratio = Math.min(seed.durationMs, candidate.durationMs) / Math.max(seed.durationMs, candidate.durationMs);
      if (ratio >= 0.8) {
        score += 0.1;
      }
    }

    return { score: Math.min(1, score), signals };
  }

  /**
   * Scores a candidate track against a user's taste profile with explainable reasons.
   */
  scoreForProfile(track: Track, profile: UserTasteProfile): RecommendationItem {
    let artistScore = 0;
    let topArtist = '';
    for (const a of track.artists) {
      const val = profile.artistAffinities[a.name] ?? 0;
      if (val > artistScore) {
        artistScore = val;
        topArtist = a.name;
      }
    }

    let genreScore = 0;
    let topGenre = '';
    if (track.genre) {
      const val = profile.genreAffinities[track.genre] ?? 0;
      if (val > genreScore) {
        genreScore = val;
        topGenre = track.genre;
      }
    }

    const normalizedScore = Math.min(1, artistScore * 0.06 + genreScore * 0.04);
    const signals: string[] = [];
    let explanation = 'Recommended from your music catalog';

    if (topArtist && artistScore > 0) {
      signals.push(`artist:${topArtist}`);
      explanation = `Because you listen to ${topArtist}`;
    } else if (topGenre && genreScore > 0) {
      signals.push(`genre:${topGenre}`);
      explanation = `Based on your ${topGenre} affinity`;
    }

    return {
      track,
      score: Math.round(normalizedScore * 1000) / 1000,
      explanation,
      signals,
    };
  }
}
