import { describe, expect, it, vi } from 'vitest';
import type { Track } from '@relax/shared-types';
import {
  MultiProviderSearchAggregator,
  ProviderRegistry,
  type MusicProviderAdapter,
} from '../index';

function makeProvider(
  id: string,
  tracks: Track[],
  shouldFail = false
): MusicProviderAdapter {
  return {
    id,
    name: id,
    capabilities: {
      supportsStreaming: true,
      supportsSearch: true,
      supportsArtistDetails: false,
      supportsAlbumDetails: false,
      supportsPlaylistDetails: false,
      supportsOfflineDownload: false,
      requiresAuth: false,
      supportedQualities: ['auto'],
    },
    searchTracks: vi.fn(async () => {
      if (shouldFail) throw new Error('Provider timeout');
      return tracks;
    }),
    getStreamUrl: vi.fn(async (trackId: string) => ({
      url: `https://example.com/${id}/${trackId}`,
      quality: 'auto' as const,
      streamType: 'full' as const,
    })),
    checkHealth: vi.fn(async () => ({
      providerId: id,
      status: 'connected' as const,
      checkedAt: Date.now(),
    })),
  };
}

const sampleTrack = (id: string, providerId: string, isrc?: string): Track => ({
  id,
  title: `Track ${id}`,
  artists: [{ id: 'a1', name: 'Artist' }],
  durationMs: 180000,
  isrc,
  sourceType: 'stream',
  providerId,
  sourceUri: '',
  isPlayable: true,
});

describe('ProviderRegistry & MultiProviderSearchAggregator', () => {
  it('registers, toggles, and aggregates search with ISRC deduplication and partial failure handling', async () => {
    const registry = new ProviderRegistry();
    const p1 = makeProvider('audius', [sampleTrack('1', 'audius', 'US123')]);
    const p2 = makeProvider('archive', [sampleTrack('2', 'archive', 'US123'), sampleTrack('3', 'archive')]);
    const p3 = makeProvider('broken', [], true);

    registry.register(p1, true);
    registry.register(p2, true);
    registry.register(p3, true);

    const agg = new MultiProviderSearchAggregator(registry);
    const res = await agg.searchTracks('ambient');

    expect(res.tracks).toHaveLength(2); // ISRC US123 deduplicated
    expect(res.failedProviders).toEqual(['broken']);

    registry.setEnabled('p1', false);
    registry.setEnabled('audius', false);
    const resAfterDisable = await agg.searchTracks('ambient');
    expect(resAfterDisable.tracks.every((t) => t.providerId !== 'audius')).toBe(true);
  });
});
