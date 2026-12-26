import type { ListeningBehaviorEvent, UserTasteProfile } from '@relax/shared-types';

export function createEmptyTasteProfile(): UserTasteProfile {
  return {
    artistAffinities: {},
    genreAffinities: {},
    languageAffinities: {},
    dislikedTrackIds: [],
    blockedArtistNames: [],
    totalEventsProcessed: 0,
    personalizationEnabled: true,
    explorationMode: 'balanced',
    updatedAt: Date.now(),
  };
}

export class BehaviorAnalyzer {
  private processedIds = new Set<string>();

  /**
   * Computes a bounded preference delta from a listening event.
   * Excludes network/error interruptions and avoids penalizing brief accidental plays.
   */
  computeSignalWeight(event: ListeningBehaviorEvent): number {
    if (event.isErrorInterruption) return 0;

    switch (event.eventType) {
      case 'TRACK_COMPLETED':
        return 1.2;
      case 'TRACK_REPLAYED':
        return 1.4;
      case 'TRACK_LIKED':
        return 2.0;
      case 'TRACK_UNLIKED':
        return -0.5;
      case 'PLAYLIST_TRACK_ADDED':
      case 'ALBUM_SAVED':
      case 'ARTIST_FOLLOWED':
        return 1.5;
      case 'RECOMMENDATION_SELECTED':
        return 0.8;
      case 'RECOMMENDATION_DISMISSED':
        return -1.2;
      case 'TRACK_SKIPPED': {
        const pct = event.durationMs > 0 ? event.listenedMs / event.durationMs : 0;
        // Brief accidental play (< 5s) is neutral; skip between 5s and 25% is mild negative
        if (event.listenedMs < 5000) return 0;
        if (pct < 0.25) return -0.4;
        return 0.2;
      }
      default:
        return event.listenedMs >= 30000 ? 0.5 : 0;
    }
  }

  applyEvent(profile: UserTasteProfile, event: ListeningBehaviorEvent): UserTasteProfile {
    if (!profile.personalizationEnabled) return profile;
    if (this.processedIds.has(event.eventId)) return profile;
    this.processedIds.add(event.eventId);
    if (this.processedIds.size > 5000) {
      // Bound deduplication memory
      const first = this.processedIds.values().next().value;
      if (first) this.processedIds.delete(first);
    }

    const delta = this.computeSignalWeight(event);
    if (delta === 0) return profile;

    // Gradual bounded update so one accidental event never dominates
    const step = Math.max(-0.5, Math.min(0.6, delta * 0.25));
    const nextArtists = { ...profile.artistAffinities };
    const nextGenres = { ...profile.genreAffinities };
    const nextLangs = { ...profile.languageAffinities };

    for (const a of event.artistNames) {
      const key = a.trim();
      if (!key) continue;
      nextArtists[key] = Math.max(0, Math.min(10, (nextArtists[key] ?? 0) + step));
    }
    for (const g of event.genres) {
      const key = g.trim();
      if (!key) continue;
      nextGenres[key] = Math.max(0, Math.min(10, (nextGenres[key] ?? 0) + step));
    }
    if (event.language?.trim()) {
      const lang = event.language.trim();
      nextLangs[lang] = Math.max(0, Math.min(10, (nextLangs[lang] ?? 0) + step));
    }

    return {
      ...profile,
      artistAffinities: nextArtists,
      genreAffinities: nextGenres,
      languageAffinities: nextLangs,
      totalEventsProcessed: profile.totalEventsProcessed + 1,
      updatedAt: Date.now(),
    };
  }
}
