import { describe, expect, it } from 'vitest';
import type { DownloadRecord } from '@relax/shared-types';
import {
  DownloadQueueManager,
  DownloadStateMachine,
  InMemoryOfflineBlobStore,
  IntegrityVerifier,
  OfflineLicenseManager,
  StorageBudgetGuard,
} from '../index';

function makeRecord(id: string, status: DownloadRecord['status']): DownloadRecord {
  return {
    id,
    contentId: `c-${id}`,
    category: 'podcast',
    title: `Item ${id}`,
    providerId: 'rss',
    sourceUrl: 'https://example.com/a.mp3',
    status,
    quality: 'normal',
    totalBytes: 1024,
    downloadedBytes: 0,
    speedBytesPerSec: 0,
    retryCount: 0,
    integrityVerified: false,
    createdAt: Date.now(),
    updatedAt: Date.now(),
  };
}

describe('Phase 16 Offline Core & Download Management', () => {
  it('enforces DownloadStateMachine transitions and concurrency cap of 2', () => {
    const fsm = new DownloadStateMachine();
    expect(fsm.transition('queued', 'preparing')).toBe('preparing');
    expect(() => fsm.transition('completed', 'downloading')).toThrow();

    const qm = new DownloadQueueManager();
    qm.setMaxConcurrent(2);
    const batch = qm.selectNextToStart([
      makeRecord('1', 'downloading'),
      makeRecord('2', 'queued'),
      makeRecord('3', 'queued'),
      makeRecord('4', 'queued'),
    ]);
    expect(batch).toHaveLength(1);
    expect(batch[0].id).toBe('2');
  });

  it('verifies SHA-256 integrity and rejects corrupted or mismatched payloads', async () => {
    const verifier = new IntegrityVerifier();
    const data = new Uint8Array([1, 2, 3, 4, 5]);
    const ok = await verifier.verify(data, { expectedBytes: 5 });
    expect(ok.valid).toBe(true);
    expect(ok.sha256.length).toBeGreaterThanOrEqual(8);

    const badSize = await verifier.verify(data, { expectedBytes: 10 });
    expect(badSize.valid).toBe(false);

    const badHash = await verifier.verify(data, { expectedSha256: 'deadbeef' });
    expect(badHash.valid).toBe(false);
  });

  it('enforces storage budget, offline license expiration, and blob storage', async () => {
    const budget = new StorageBudgetGuard();
    expect(budget.hasSufficientBudget({ currentManagedBytes: 1000, expectedBytes: 500, budgetMb: 1 })).toBe(true);
    expect(
      budget.hasSufficientBudget({
        currentManagedBytes: 1024 * 1024,
        expectedBytes: 500,
        budgetMb: 1,
      })
    ).toBe(false);

    const lic = new OfflineLicenseManager();
    const expired = lic.evaluateRecord(
      {
        ...makeRecord('x', 'completed'),
        license: { licenseId: 'l1', providerId: 'p1', expiresAt: Date.now() - 1000, requiresRenewal: false },
      },
      Date.now()
    );
    expect(expired.status).toBe('expired');

    const store = new InMemoryOfflineBlobStore();
    await store.putBlob('c-1', new Blob(['hello']));
    expect(await store.getBlob('c-1')).not.toBeNull();
    await store.deleteBlob('c-1');
    expect(await store.getBlob('c-1')).toBeNull();
  });
});
