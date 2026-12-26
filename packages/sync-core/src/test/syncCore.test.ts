import { describe, expect, it } from 'vitest';
import {
  ConflictResolver,
  HandoffStateMachine,
  OfflineOutboxManager,
  SyncDiagnostics,
} from '../index';

describe('sync-core', () => {
  it('persists and deduplicates pending offline outbox operations', () => {
    const store = new Map<string, string>();
    const adapter = {
      getItem: (k: string) => store.get(k) ?? null,
      setItem: (k: string, v: string) => {
        store.set(k, v);
      },
    };

    const outbox = new OfflineOutboxManager(adapter, 'test-outbox');
    const first = outbox.enqueue({
      deviceId: 'dev_1',
      entityType: 'liked_track',
      entityId: 'track_1',
      action: 'upsert',
      payload: { liked: true },
      baseRevision: 1,
    });
    const second = outbox.enqueue({
      deviceId: 'dev_1',
      entityType: 'liked_track',
      entityId: 'track_1',
      action: 'upsert',
      payload: { liked: true, note: 'updated' },
      baseRevision: 1,
    });

    expect(second.operationId).toBe(first.operationId);
    expect(outbox.getPending()).toHaveLength(1);

    // Reload from persistence
    const reloaded = new OfflineOutboxManager(adapter, 'test-outbox');
    expect(reloaded.getPending()).toHaveLength(1);
    reloaded.markApplied([first.operationId]);
    expect(reloaded.getPending()).toHaveLength(0);
  });

  it('resolves spoken progress and playlist union conflicts with tombstones', () => {
    const resolver = new ConflictResolver();

    const progress = resolver.resolveSpokenProgress(
      { contentId: 'ep_1', positionSeconds: 120, completed: false, updatedAt: 1000 },
      { contentId: 'ep_1', positionSeconds: 340, completed: false, updatedAt: 2000 },
    );
    expect(progress.resolved.positionSeconds).toBe(340);
    expect(progress.conflict?.strategy).toBe('max_progress');

    const playlist = resolver.resolvePlaylistEntries(
      {
        playlistId: 'pl_1',
        name: 'Focus',
        trackIds: ['t1', 't2', 't3'],
        revision: 2,
        updatedAt: 2000,
      },
      {
        playlistId: 'pl_1',
        name: 'Focus',
        trackIds: ['t1', 't4'],
        revision: 2,
        updatedAt: 2500,
      },
      [
        {
          entityType: 'playlist_entry',
          entityId: 't2',
          deletedAt: new Date(3000).toISOString(),
          revision: 3,
          deletedByDeviceId: 'dev_2',
        },
      ],
    );
    expect(playlist.resolved.trackIds).toEqual(['t1', 't4', 't3']);
    expect(playlist.conflict?.strategy).toBe('union_merge');
  });

  it('manages handoff state transitions and rollback', () => {
    const machine = new HandoffStateMachine();
    const s1 = machine.start({
      fromDeviceId: 'dev_a',
      toDeviceId: 'dev_b',
      trackId: 't_1',
      positionSeconds: 42,
      wasPlaying: true,
    });
    expect(s1.status).toBe('preparing');
    expect(machine.transition('transferring').status).toBe('transferring');
    expect(machine.transition('resumed').status).toBe('resumed');
    expect(machine.transition('confirmed').status).toBe('confirmed');

    machine.start({
      fromDeviceId: 'dev_a',
      toDeviceId: 'dev_b',
      positionSeconds: 10,
      wasPlaying: false,
    });
    const rolled = machine.rollback('target offline');
    expect(rolled.status).toBe('rolled_back');
    expect(rolled.errorMessage).toBe('target offline');
  });

  it('sanitizes tokens and local filesystem paths in diagnostics', () => {
    const diag = new SyncDiagnostics();
    const entry = diag.record(
      'error',
      'connect',
      'Failed with Bearer secretToken123 at C:\\Users\\lucky\\Music\\song.flac',
    );
    expect(entry.message).not.toContain('secretToken123');
    expect(entry.message).not.toContain('lucky');
    expect(entry.message).toContain('[REDACTED]');
  });
});
