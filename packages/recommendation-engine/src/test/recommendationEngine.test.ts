import { describe, expect, it } from 'vitest';
import type { Track } from '@relax/shared-types';
import {
  BehaviorAnalyzer,
  ContentBasedEngine,
  HybridRanker,
  MixAndRadioGenerator,
  RecommendationEvaluator,
  createEmptyTasteProfile,
} from '../index';

function makeTrack(id: string, artist: string, genre: string): Track {
  return {
    id,
    title: `Track ${id}`,
    artists: [{ id: `art-${artist}`, name: artist }],
    genre,
    durationMs: 200000,
    sourceType: 'local',
    providerId: 'local',
    sourceUri: `local://${id}.mp3`,
    isPlayable: true,
  };
}

describe('Phase 13 Intelligent Recommendation Engine', () => {
  it('deduplicates events, excludes error interruptions, and updates taste gradually', () => {
    const analyzer = new BehaviorAnalyzer();
    let profile = createEmptyTasteProfile();

    const ev = {
      eventId: 'ev-1',
      trackId: 't1',
      artistNames: ['A. R. Rahman'],
      genres: ['Tamil'],
      language: 'Tamil',
      sourceType: 'local' as const,
      eventType: 'TRACK_COMPLETED' as const,
      listenedMs: 200000,
      durationMs: 200000,
      timestamp: Date.now(),
    };

    profile = analyzer.applyEvent(profile, ev);
    expect(profile.totalEventsProcessed).toBe(1);
    expect(profile.artistAffinities['A. R. Rahman']).toBeGreaterThan(0);

    // Duplicate eventId is ignored
    const dup = analyzer.applyEvent(profile, ev);
    expect(dup.totalEventsProcessed).toBe(1);

    // Error interruption is ignored
    const errEv = { ...ev, eventId: 'ev-2', eventType: 'TRACK_SKIPPED' as const, isErrorInterruption: true };
    const afterErr = analyzer.applyEvent(profile, errEv);
    expect(afterErr.totalEventsProcessed).toBe(1);
  });

  it('ranks candidates with explainable signals, diversity caps, and negative filtering', () => {
    const ranker = new HybridRanker();
    const profile = createEmptyTasteProfile();
    profile.artistAffinities['Artist A'] = 5;
    profile.genreAffinities['Ambient'] = 4;
    profile.dislikedTrackIds = ['t-bad'];

    const candidates: Track[] = [
      makeTrack('t1', 'Artist A', 'Ambient'),
      makeTrack('t2', 'Artist A', 'Ambient'),
      makeTrack('t3', 'Artist A', 'Ambient'),
      makeTrack('t-bad', 'Artist A', 'Ambient'),
      makeTrack('t4', 'Artist B', 'Ambient'),
    ];

    const ranked = ranker.rankCandidates(candidates, profile, { maxPerArtist: 2 });
    expect(ranked.some((r) => r.track.id === 't-bad')).toBe(false);
    const artistACount = ranked.filter((r) => r.track.artists[0].name === 'Artist A').length;
    expect(artistACount).toBe(2);
    expect(ranked[0].explanation).toContain('Artist A');
  });

  it('generates meaningful Daily Mixes and Similar Tracks offline', () => {
    const gen = new MixAndRadioGenerator();
    const profile = createEmptyTasteProfile();
    profile.artistAffinities['Artist A'] = 4;
    profile.genreAffinities['Jazz'] = 3;

    const pool = [
      makeTrack('1', 'Artist A', 'Jazz'),
      makeTrack('2', 'Artist A', 'Jazz'),
      makeTrack('3', 'Artist B', 'Jazz'),
      makeTrack('4', 'Artist C', 'Rock'),
    ];

    const mixes = gen.generateDailyMixes(pool, profile, new Set(), true);
    expect(mixes).toHaveLength(1);
    expect(mixes[0].title).toBe('Daily Mix');
    expect(mixes[0].subtitle).toBe('Made for you');
    expect(mixes[0].isOfflineCapable).toBe(true);

    const similar = gen.generateSimilarTracks(pool[0], pool, profile, 2);
    expect(similar).toHaveLength(2);
    expect(similar[0].id).toBe('2');
  });

  it('computes offline evaluation metrics (Precision@K, NDCG@K, Diversity)', () => {
    const evaluator = new RecommendationEvaluator();
    const catalog = [
      makeTrack('1', 'A', 'Pop'),
      makeTrack('2', 'B', 'Rock'),
      makeTrack('3', 'C', 'Jazz'),
      makeTrack('4', 'D', 'Ambient'),
    ];
    const metrics = evaluator.evaluate(['1', '2', '3', '4'], new Set(['1', '3']), catalog, 4);
    expect(metrics.precisionAtK).toBe(0.5);
    expect(metrics.recallAtK).toBe(1);
    expect(metrics.ndcgAtK).toBeGreaterThan(0.8);
    expect(metrics.intraListDiversity).toBe(1);
  });

  it('benchmarks hybrid ranking across 10,000 tracks', () => {
    const ranker = new HybridRanker();
    const content = new ContentBasedEngine();
    expect(content).toBeDefined();

    const profile = createEmptyTasteProfile();
    profile.artistAffinities['Artist-42'] = 6;
    profile.genreAffinities['Electronic'] = 4;

    const pool: Track[] = Array.from({ length: 10000 }, (_, i) =>
      makeTrack(`t-${i}`, `Artist-${i % 200}`, i % 2 === 0 ? 'Electronic' : 'Ambient')
    );

    const start = performance.now();
    const ranked = ranker.rankCandidates(pool, profile, { limit: 20 });
    const elapsedMs = performance.now() - start;

    expect(ranked).toHaveLength(20);
    expect(elapsedMs).toBeLessThan(250);
  });
});
