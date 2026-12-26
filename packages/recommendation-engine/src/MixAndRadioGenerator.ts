import type {
  DailyMixCollection,
  Track,
  UserTasteProfile,
} from '@relax/shared-types';
import { ContentBasedEngine } from './ContentBasedEngine';
import { HybridRanker } from './HybridRanker';

export class MixAndRadioGenerator {
  private readonly ranker = new HybridRanker();
  private readonly content = new ContentBasedEngine();

  /**
   * Generates meaningful Daily Mixes strictly from available tracks and taste clusters.
   * Never fabricates empty or duplicate mixes when insufficient data exists.
   */
  generateDailyMixes(
    pool: Track[],
    profile: UserTasteProfile,
    recentTrackIds: Set<string>,
    isOfflineCapable: boolean
  ): DailyMixCollection[] {
    if (pool.length < 2) return [];

    const mixes: DailyMixCollection[] = [];
    const topArtists = Object.entries(profile.artistAffinities)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 2)
      .map(([name]) => name);

    const topGenres = Object.entries(profile.genreAffinities)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 2)
      .map(([name]) => name);

    if (topArtists.length > 0) {
      const artistMatches = pool.filter((t) =>
        t.artists.some((a) => topArtists.includes(a.name))
      );
      if (artistMatches.length >= 2) {
        mixes.push({
          id: 'daily-mix-artists',
          title: 'Daily Mix 1 — Favorite Artists',
          subtitle: topArtists.join(', '),
          explanation: `Because you listen to ${topArtists[0]}`,
          tracks: artistMatches.slice(0, 20),
          generatedAt: Date.now(),
          isOfflineCapable,
        });
      }
    }

    if (topGenres.length > 0) {
      const genreMatches = pool.filter((t) =>
        t.genre ? topGenres.includes(t.genre) : false
      );
      if (genreMatches.length >= 2) {
        mixes.push({
          id: 'daily-mix-genres',
          title: 'Daily Mix 2 — Preferred Genres',
          subtitle: topGenres.join(', '),
          explanation: `Based on your ${topGenres[0]} affinity`,
          tracks: genreMatches.slice(0, 20),
          generatedAt: Date.now(),
          isOfflineCapable,
        });
      }
    }

    const hybrid = this.ranker.rankCandidates(pool, profile, {
      limit: 20,
      recentTrackIds,
    });
    if (hybrid.length >= 2) {
      mixes.push({
        id: 'daily-mix-discovery',
        title: mixes.length === 0 ? 'Daily Mix 1 — Made for You' : 'Daily Mix 3 — Familiar & New',
        subtitle: 'Balanced mix from your library and discovery',
        explanation: hybrid[0].explanation,
        tracks: hybrid.map((h) => h.track),
        generatedAt: Date.now(),
        isOfflineCapable,
      });
    }

    return mixes;
  }

  generateSimilarTracks(seed: Track, pool: Track[], profile: UserTasteProfile, limit = 12): Track[] {
    const blocked = new Set(profile.blockedArtistNames.map((a) => a.toLowerCase()));
    const disliked = new Set(profile.dislikedTrackIds);

    return pool
      .filter((t) => t.id !== seed.id && t.isPlayable && !disliked.has(t.id))
      .filter((t) => !t.artists.some((a) => blocked.has(a.name.toLowerCase())))
      .map((t) => ({ track: t, sim: this.content.scoreTrackSimilarity(seed, t).score }))
      .sort((a, b) => b.sim - a.sim)
      .slice(0, limit)
      .map((item) => item.track);
  }
}
