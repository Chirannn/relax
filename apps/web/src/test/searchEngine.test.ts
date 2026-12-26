import { describe, expect, it } from 'vitest';
import type { Track } from '@relax/shared-types';
import {
  buildAutocompleteSuggestions,
  deduplicateRankedTracks,
  findDidYouMean,
  parseSearchQuery,
  scoreTrackRelevance,
} from '../services/searchEngine';

const makeTrack = (id: string, title: string, artist: string, overrides?: Partial<Track>): Track => ({
  id,
  title,
  artists: [{ id: `art-${artist}`, name: artist }],
  durationMs: 200000,
  sourceType: 'local',
  providerId: 'local-device',
  sourceUri: '',
  isPlayable: true,
  ...overrides,
});

describe('Phase 09 Global Search & Metadata Engine', () => {
  it('parses advanced search syntax and detects intent', () => {
    const parsed = parseSearchQuery('artist:"A. R. Rahman" source:local format:flac Roja');
    expect(parsed.operators.artist).toBe('A. R. Rahman');
    expect(parsed.operators.source).toBe('local');
    expect(parsed.operators.format).toBe('flac');
    expect(parsed.freeText).toBe('Roja');
    expect(parsed.intent).toBe('local_search');
  });

  it('suggests typo corrections via Damerau-Levenshtein distance', () => {
    const vocab = ['Anirudh', 'A. R. Rahman', 'Blinding Lights', 'Nocturne'];
    expect(findDidYouMean('Anirud', vocab)).toBe('Anirudh');
    expect(findDidYouMean('Blinding Lighs', vocab)).toBe('Blinding Lights');
    expect(findDidYouMean('Anirudh', vocab)).toBeNull();
  });

  it('supports Tamil, Hindi, and verified alias matching', () => {
    const tTamil = makeTrack('1', 'காதல் பாடல்', 'A. R. Rahman');
    const tHindi = makeTrack('2', 'हिंदी गीत', 'Arijit Singh');

    const parsedAlias = parseSearchQuery('ar rahman');
    expect(scoreTrackRelevance(tTamil, parsedAlias)).toBeGreaterThan(0);

    const parsedTamil = parseSearchQuery('காதல்');
    expect(scoreTrackRelevance(tTamil, parsedTamil)).toBeGreaterThan(0);

    const parsedHindi = parseSearchQuery('हिंदी');
    expect(scoreTrackRelevance(tHindi, parsedHindi)).toBeGreaterThan(0);
  });

  it('preserves live and remix variants during entity deduplication', () => {
    const studio = makeTrack('1', 'Midnight', 'Artist A', { isrc: 'ISRC1' });
    const dupStudio = makeTrack('2', 'Midnight', 'Artist A', { isrc: 'ISRC1' });
    const live = makeTrack('3', 'Midnight (Live)', 'Artist A', { isrc: 'ISRC1' });

    const deduped = deduplicateRankedTracks([studio, dupStudio, live]);
    expect(deduped).toHaveLength(2);
    expect(deduped.map((t) => t.id)).toEqual(['1', '3']);
  });

  it('builds bounded autocomplete suggestions', () => {
    const tracks = [makeTrack('1', 'Monochrome Echo', 'Silent Ensemble')];
    const suggestions = buildAutocompleteSuggestions('mono', {
      recentSearches: ['monochrome night'],
      tracks,
      artists: tracks[0].artists,
      albums: [],
      playlists: [],
    });
    expect(suggestions).toEqual(['monochrome night', 'Monochrome Echo']);
  });

  it('ranks 10,000 tracks within 150ms', () => {
    const pool = Array.from({ length: 10000 }, (_, i) =>
      makeTrack(`t-${i}`, i === 8888 ? 'Monochrome Horizon' : `Track ${i}`, `Artist ${i % 100}`)
    );
    const parsed = parseSearchQuery('Monochrome Horizon');

    const start = performance.now();
    const matched = pool
      .map((track) => ({ track, score: scoreTrackRelevance(track, parsed) }))
      .filter((x) => x.score > 0)
      .sort((a, b) => b.score - a.score);
    const elapsedMs = performance.now() - start;

    expect(matched).toHaveLength(1);
    expect(matched[0].track.id).toBe('t-8888');
    expect(elapsedMs).toBeLessThan(150);
  });
});
