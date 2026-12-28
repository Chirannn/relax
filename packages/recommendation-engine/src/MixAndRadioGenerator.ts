import type {
  DailyMixCollection,
  Track,
  UserTasteProfile,
} from '@relax/shared-types';
import { ContentBasedEngine } from './ContentBasedEngine';
import { HybridRanker } from './HybridRanker';

export interface DailyMixContext {
  preferredLanguages?: string[];
  favoriteArtists?: string[];
  preferredGenres?: string[];
  likedTrackIds?: Set<string>;
  recentSearchTerms?: string[];
  strictLanguageFiltering?: boolean;
  targetSize?: number;
  requireBackgroundCapable?: boolean;
}

const MAX_CONSECUTIVE_SAME_ARTIST = 2;

function hasUserTasteSignals(profile: UserTasteProfile, ctx?: DailyMixContext): boolean {
  const hasAffinities =
    Object.keys(profile.artistAffinities ?? {}).length > 0 ||
    Object.keys(profile.genreAffinities ?? {}).length > 0 ||
    Object.keys(profile.languageAffinities ?? {}).length > 0;
  const hasContext =
    (ctx?.preferredLanguages?.length ?? 0) > 0 ||
    (ctx?.favoriteArtists?.length ?? 0) > 0 ||
    (ctx?.preferredGenres?.length ?? 0) > 0 ||
    (ctx?.likedTrackIds?.size ?? 0) > 0 ||
    (ctx?.recentSearchTerms?.length ?? 0) > 0;
  return hasAffinities || hasContext;
}

function spreadConsecutiveArtists(tracks: Track[]): Track[] {
  if (tracks.length <= 2) return tracks;
  const remaining = [...tracks];
  const ordered: Track[] = [];

  while (remaining.length > 0) {
    const lastArtist = ordered[ordered.length - 1]?.artists[0]?.name.toLowerCase();
    const prevArtist = ordered[ordered.length - 2]?.artists[0]?.name.toLowerCase();
    const avoidSame = lastArtist && prevArtist && lastArtist === prevArtist ? lastArtist : null;

    let pickIdx = 0;
    if (avoidSame) {
      const altIdx = remaining.findIndex(
        (t) => (t.artists[0]?.name.toLowerCase() ?? '') !== avoidSame,
      );
      if (altIdx !== -1) pickIdx = altIdx;
    } else if (lastArtist && remaining.length > 1) {
      const altIdx = remaining.findIndex(
        (t) => (t.artists[0]?.name.toLowerCase() ?? '') !== lastArtist,
      );
      if (altIdx !== -1 && altIdx <= 3) pickIdx = altIdx;
    }

    const [picked] = remaining.splice(pickIdx, 1);
    ordered.push(picked);
  }

  return ordered.slice(0, MAX_CONSECUTIVE_SAME_ARTIST > 0 ? ordered.length : ordered.length);
}

export class MixAndRadioGenerator {
  private readonly ranker = new HybridRanker();
  private readonly content = new ContentBasedEngine();

  /**
   * Generates a single personalized Daily Mix strictly from eligible tracks
   * and the active user's taste profile, preferences, and listening history.
   */
  generateDailyMixes(
    pool: Track[],
    profile: UserTasteProfile,
    recentTrackIds: Set<string>,
    isOfflineCapable: boolean,
    ctx?: DailyMixContext,
  ): DailyMixCollection[] {
    if (!hasUserTasteSignals(profile, ctx)) return [];

    const blocked = new Set(profile.blockedArtistNames.map((a) => a.toLowerCase()));
    const disliked = new Set(profile.dislikedTrackIds);
    const deduped: Track[] = [];
    const seenIds = new Set<string>();

    for (const track of pool) {
      if (!track.isPlayable || disliked.has(track.id)) continue;
      if (
        ctx?.requireBackgroundCapable &&
        (track.providerId === 'youtube' || track.audioFormat === 'youtube_iframe')
      ) {
        continue;
      }
      if (track.artists.some((a) => blocked.has(a.name.toLowerCase()))) continue;
      const dedupeKey = track.providerTrackId ? `${track.providerId ?? ''}:${track.providerTrackId}` : track.id;
      if (seenIds.has(track.id) || seenIds.has(dedupeKey)) continue;
      seenIds.add(track.id);
      seenIds.add(dedupeKey);
      deduped.push(track);
    }

    if (deduped.length === 0) return [];

    const targetSize = Math.min(50, Math.max(1, ctx?.targetSize ?? 50));
    const favArtists = new Set((ctx?.favoriteArtists ?? []).map((a) => a.toLowerCase()));
    const prefLangs = new Set((ctx?.preferredLanguages ?? []).map((l) => l.toLowerCase()));
    const prefGenres = new Set((ctx?.preferredGenres ?? []).map((g) => g.toLowerCase()));
    const likedIds = ctx?.likedTrackIds ?? new Set<string>();
    const searchTerms = (ctx?.recentSearchTerms ?? []).map((s) => s.toLowerCase()).filter(Boolean);

    const ranked = this.ranker.rankCandidates(deduped, profile, {
      limit: deduped.length,
      recentTrackIds,
    });

    const scored = ranked
      .map((item) => {
        const track = item.track;
        const artistNames = track.artists.map((a) => a.name.toLowerCase());
        const titleLower = track.title.toLowerCase();
        const langLower = ((track as Track & { language?: string }).language ?? '').toLowerCase();
        const genreLower = (track.genre ?? '').toLowerCase();

        // Mandatory language restriction when strict filtering & languages are configured
        if (ctx?.strictLanguageFiltering && prefLangs.size > 0 && langLower && !prefLangs.has(langLower)) {
          return null;
        }

        const historySignal = Math.min(1, Math.max(0, item.score));
        const favArtistOrLiked =
          likedIds.has(track.id) || artistNames.some((n) => favArtists.has(n)) ? 1 : 0;
        const langGenreSignal =
          (prefLangs.size > 0 && langLower && prefLangs.has(langLower) ? 0.6 : 0) +
          (prefGenres.size > 0 && genreLower && prefGenres.has(genreLower) ? 0.4 : 0);
        const similarDiscovery = !recentTrackIds.has(track.id) ? 0.7 : 0.3;
        const searchSignal =
          searchTerms.length > 0 &&
          searchTerms.some((term) => titleLower.includes(term) || artistNames.some((n) => n.includes(term)))
            ? 1
            : 0;

        // Weighted priorities: 35% history, 25% favorite artists/liked, 20% lang/genre, 15% discovery, 5% search
        let weightSum = 0.35 + 0.15;
        let total = 0.35 * historySignal + 0.15 * similarDiscovery;

        if (favArtists.size > 0 || likedIds.size > 0) {
          weightSum += 0.25;
          total += 0.25 * favArtistOrLiked;
        }
        if (prefLangs.size > 0 || prefGenres.size > 0) {
          weightSum += 0.20;
          total += 0.20 * langGenreSignal;
        }
        if (searchTerms.length > 0) {
          weightSum += 0.05;
          total += 0.05 * searchSignal;
        }

        const isBackgroundCapable =
          track.providerId !== 'youtube' && track.audioFormat !== 'youtube_iframe';
        const backgroundBoost = isBackgroundCapable ? 0.08 : 0;

        const normalizedScore = (weightSum > 0 ? total / weightSum : historySignal) + backgroundBoost;
        return { track, score: normalizedScore, explanation: item.explanation };
      })
      .filter((x): x is { track: Track; score: number; explanation: string } => x !== null)
      .sort((a, b) => b.score - a.score);

    if (scored.length === 0) return [];

    const selected = spreadConsecutiveArtists(scored.slice(0, targetSize).map((s) => s.track));

    return [
      {
        id: 'daily-mix',
        title: 'Daily Mix',
        subtitle: 'Made for you',
        explanation: scored[0].explanation || 'Personalized from your listening taste',
        tracks: selected,
        generatedAt: Date.now(),
        isOfflineCapable,
      },
    ];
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
