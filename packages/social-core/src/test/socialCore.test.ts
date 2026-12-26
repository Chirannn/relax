import { describe, expect, it } from 'vitest';
import { SessionSyncEngine, ShareLinkResolver } from '../index';

describe('Phase 14 Social Core & Session Sync', () => {
  it('evaluates playback drift and triggers corrective seek only above 500ms', () => {
    const sync = new SessionSyncEngine();
    const minor = sync.evaluateDrift({
      authoritativePositionMs: 10000,
      isPlaying: true,
      elapsedSinceServerRefMs: 200,
      localPositionMs: 10100,
    });
    expect(minor.driftMs).toBe(100);
    expect(minor.shouldSeek).toBe(false);

    const major = sync.evaluateDrift({
      authoritativePositionMs: 10000,
      isPlaying: true,
      elapsedSinceServerRefMs: 200,
      localPositionMs: 9000,
    });
    expect(major.driftMs).toBe(1200);
    expect(major.shouldSeek).toBe(true);
  });

  it('sanitizes shared track metadata without exposing local file paths', () => {
    const resolver = new ShareLinkResolver();
    const payload = resolver.sanitizeTrackShare({
      id: 'loc-99',
      title: 'Monochrome',
      artists: [{ id: 'a1', name: 'RELAX' }],
      durationMs: 180000,
      sourceType: 'local',
      providerId: 'local',
      sourceUri: 'C:/Users/private/secret.mp3',
      isPlayable: true,
    });
    expect(JSON.stringify(payload)).not.toContain('Users/private');
    expect(payload.resourceId).toBe('loc-99');
  });
});
