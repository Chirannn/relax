import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Track } from '@relax/shared-types';
import { exportUnifiedPlaylist, importUnifiedPlaylist } from '../services/playlistCodec';
import { computeSmartPlaylists } from '../services/smartPlaylists';
import { subscribeLibraryEvents, useLibraryStore } from '../store/useLibraryStore';

const makeTrack = (id: string, sourceType: 'local' | 'stream' = 'local', format = 'flac'): Track => ({
  id,
  title: `Track ${id}`,
  artists: [{ id: 'a1', name: 'RELAX Artist' }],
  durationMs: 180000,
  sourceType,
  providerId: sourceType === 'local' ? 'local-device' : 'audius',
  audioFormat: format,
  sourceUri: '',
  isPlayable: true,
});

describe('Phase 08 Unified Library & Playlists', () => {
  beforeEach(() => {
    useLibraryStore.setState({
      likedTracks: [],
      savedAlbums: [],
      followedArtists: [],
      playlists: [],
      collections: [],
    });
  });

  it('likes tracks, emits events, and manages mixed-source playlists', () => {
    const events: string[] = [];
    const unsub = subscribeLibraryEvents((e) => events.push(e));

    const store = useLibraryStore.getState();
    const localT = makeTrack('l1', 'local', 'flac');
    const onlineT = makeTrack('s1', 'stream', 'mp3');

    expect(store.toggleLikeTrack(localT)).toBe(true);
    expect(useLibraryStore.getState().isTrackLiked('l1')).toBe(true);

    const pl = store.createPlaylist('Hybrid Mix');
    store.addTrackToPlaylist(pl.id, localT);
    store.addTrackToPlaylist(pl.id, onlineT);
    store.addTrackToPlaylist(pl.id, localT); // intentional duplicate

    const updated = useLibraryStore.getState().playlists.find((p) => p.id === pl.id)!;
    expect(updated.entries).toHaveLength(3);
    expect(updated.entries[0].entryId).not.toBe(updated.entries[2].entryId);

    store.reorderPlaylist(pl.id, 0, 2);
    const reordered = useLibraryStore.getState().playlists.find((p) => p.id === pl.id)!;
    expect(reordered.entries[2].track.id).toBe('l1');

    const m3u = exportUnifiedPlaylist(reordered, 'm3u');
    expect(m3u).toContain('#EXTM3U');
    const parsed = importUnifiedPlaylist(m3u, 'Reimported');
    expect(parsed.tracks).toHaveLength(3);

    unsub();
    expect(events).toContain('TRACK_LIKED');
    expect(events).toContain('PLAYLIST_CREATED');
  });

  it('evaluates smart playlists across 5,000 tracks quickly', () => {
    const tracks = Array.from({ length: 5000 }, (_, i) =>
      makeTrack(`t-${i}`, i % 2 === 0 ? 'local' : 'stream', i % 3 === 0 ? 'flac' : 'mp3')
    );
    const start = performance.now();
    const smart = computeSmartPlaylists(tracks.slice(0, 2500), tracks.slice(2500));
    const elapsed = performance.now() - start;

    expect(smart).toHaveLength(3);
    expect(elapsed).toBeLessThan(150);
    expect(vi.fn()).toBeDefined();
  });
});
