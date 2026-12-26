import { describe, expect, it } from 'vitest';
import { MONOCHROME_PALETTE } from '@relax/design-system';
import { DeepLinkValidator, PermissionManager } from '@relax/platform-core';
import { OfflineOutboxManager, SyncDiagnostics } from '@relax/sync-core';
import { useAuthStore } from '../store/useAuthStore';
import { usePlayerShellStore } from '../store/usePlayerShellStore';

describe('Phase 19 System Hardening & End-to-End Invariants', () => {
  it('enforces strict monochrome palette tokens without colorful accents', () => {
    expect(MONOCHROME_PALETTE.bgPrimary.toLowerCase()).toBe('#000000');
    expect(MONOCHROME_PALETTE.textPrimary.toLowerCase()).toBe('#ffffff');
  });

  it('preserves Guest Mode local playback state independently of backend auth', () => {
    expect(useAuthStore.getState().status).toBe('guest');
    const player = usePlayerShellStore.getState();
    expect(Array.isArray(player.queue)).toBe(true);
  });

  it('enforces security boundaries across deep links, permissions, and diagnostics', () => {
    const validator = new DeepLinkValidator();
    expect(validator.parse('relax://playlist/pl_1')?.id).toBe('pl_1');
    expect(validator.parse('relax://auth_callback/cb?token=leak')).toBeNull();

    const perms = new PermissionManager();
    expect(perms.isForbiddenPermission('contacts')).toBe(true);
    expect(perms.isForbiddenPermission('camera')).toBe(true);
    expect(perms.isForbiddenPermission('microphone')).toBe(true);

    const diag = new SyncDiagnostics();
    const entry = diag.record('warn', 'connect', 'Auth failed token=abc123');
    expect(entry.message).not.toContain('abc123');

    const mem = new Map<string, string>();
    const outbox = new OfflineOutboxManager({
      getItem: (k) => mem.get(k) ?? null,
      setItem: (k, v) => {
        mem.set(k, v);
      },
    });
    outbox.enqueue({
      deviceId: 'guest-dev',
      entityType: 'bookmark',
      entityId: 'bm_1',
      action: 'upsert',
      payload: { positionMs: 15000 },
      baseRevision: 0,
    });
    expect(outbox.getPending()).toHaveLength(1);
  });
});
