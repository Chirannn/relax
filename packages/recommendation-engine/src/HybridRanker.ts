import type {
  RecommendationItem,
  Track,
  UserTasteProfile,
} from '@relax/shared-types';
import { ContentBasedEngine } from './ContentBasedEngine';

export class HybridRanker {
  private readonly contentEngine = new ContentBasedEngine();

  rankCandidates(
    candidates: Track[],
    profile: UserTasteProfile,
    options: {
      limit?: number;
      recentTrackIds?: Set<string>;
      collaborativeScores?: Record<string, number>;
      maxPerArtist?: number;
    } = {}
  ): RecommendationItem[] {
    const limit = options.limit ?? 20;
    const maxPerArtist = options.maxPerArtist ?? 2;
    const recent = options.recentTrackIds ?? new Set<string>();
    const collab = options.collaborativeScores ?? {};
    const disliked = new Set(profile.dislikedTrackIds);
    const blockedArtists = new Set(profile.blockedArtistNames.map((a) => a.toLowerCase()));

    const explorationWeight =
      profile.explorationMode === 'discover_new'
        ? 0.35
        : profile.explorationMode === 'explore_more'
          ? 0.25
          : profile.explorationMode === 'familiar'
            ? 0.05
            : 0.15;

    const scored: RecommendationItem[] = [];
    for (const track of candidates) {
      if (!track.isPlayable || disliked.has(track.id)) continue;
      if (track.artists.some((a) => blockedArtists.has(a.name.toLowerCase()))) continue;

      const base = this.contentEngine.scoreForProfile(track, profile);
      const collabScore = collab[track.id] ?? 0;
      const isNew = !recent.has(track.id);
      const noveltyBonus = isNew ? explorationWeight : -0.25;

      const finalScore = Math.max(0, base.score + collabScore * 0.35 + noveltyBonus);
      const signals = [...base.signals];
      if (collabScore > 0) signals.push('collaborative');
      if (isNew) signals.push('novelty');

      scored.push({
        track,
        score: Math.round(finalScore * 1000) / 1000,
        explanation:
          base.signals.length > 0
            ? base.explanation
            : isNew
              ? 'New discovery matching your profile'
              : 'From your listening history',
        signals,
      });
    }

    scored.sort((a, b) => b.score - a.score);

    // Diversity enforcement: cap tracks per primary artist
    const artistCounts = new Map<string, number>();
    const result: RecommendationItem[] = [];
    for (const item of scored) {
      const primaryArtist = (item.track.artists[0]?.name ?? 'unknown').toLowerCase();
      const count = artistCounts.get(primaryArtist) ?? 0;
      if (count >= maxPerArtist) continue;
      artistCounts.set(primaryArtist, count + 1);
      result.push(item);
      if (result.length >= limit) break;
    }
    return result;
  }
}
