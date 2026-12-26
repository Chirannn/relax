import { create } from 'zustand';
import {
  DownloadQueueManager,
  IndexedDbOfflineBlobStore,
  IntegrityVerifier,
  OfflineLicenseManager,
  StorageBudgetGuard,
} from '@relax/offline-core';
import type { AudioSourceAdapter, ResolvedAudioSource } from '@relax/player-core';
import type {
  DownloadRecord,
  DownloadSettings,
  OfflineContentCategory,
  StorageSummary,
  Track,
  TrackSourceType,
} from '@relax/shared-types';
import { playbackController } from './usePlayerShellStore';
import { streamingApiClient } from './useStreamingStore';

const RECORDS_KEY = 'relax.offline.records.v1';
const SETTINGS_KEY = 'relax.offline.settings.v1';

const queueMgr = new DownloadQueueManager();
const verifier = new IntegrityVerifier();
const licenseMgr = new OfflineLicenseManager();
const budgetGuard = new StorageBudgetGuard();
const blobStore = new IndexedDbOfflineBlobStore();
const abortControllers = new Map<string, AbortController>();

const DEFAULT_SETTINGS: DownloadSettings = {
  offlineMode: false,
  wifiOnly: true,
  maxConcurrentDownloads: 2,
  storageBudgetMb: 2048,
  minFreeReserveMb: 256,
  musicQuality: 'high',
  podcastQuality: 'normal',
  audiobookQuality: 'normal',
  smartDownloadsEnabled: false,
};

function loadJson<T>(key: string, fallback: T): T {
  if (typeof localStorage === 'undefined') return fallback;
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

function saveJson(key: string, val: unknown): void {
  if (typeof localStorage === 'undefined') return;
  try {
    localStorage.setItem(key, JSON.stringify(val));
  } catch {
    // ignore storage quota errors
  }
}

function computeStorageSummary(records: DownloadRecord[], budgetMb: number): StorageSummary {
  let musicBytes = 0;
  let podcastBytes = 0;
  let audiobookBytes = 0;
  for (const r of records) {
    if (r.status !== 'completed') continue;
    if (r.category === 'music') musicBytes += r.downloadedBytes;
    else if (r.category === 'podcast') podcastBytes += r.downloadedBytes;
    else if (r.category === 'audiobook') audiobookBytes += r.downloadedBytes;
  }
  const managedBytes = musicBytes + podcastBytes + audiobookBytes;
  return {
    managedBytes,
    musicBytes,
    podcastBytes,
    audiobookBytes,
    cacheBytes: 0,
    budgetBytes: budgetMb * 1024 * 1024,
  };
}

interface OfflineState {
  records: DownloadRecord[];
  settings: DownloadSettings;
  storageSummary: StorageSummary;
  networkOnline: boolean;

  setOfflineMode: (enabled: boolean) => void;
  updateSettings: (patch: Partial<DownloadSettings>) => void;
  enqueueDownload: (params: {
    contentId: string;
    category: OfflineContentCategory;
    title: string;
    subtitle?: string;
    providerId: string;
    sourceUrl: string;
  }) => Promise<DownloadRecord>;
  pauseDownload: (id: string) => void;
  resumeDownload: (id: string) => void;
  cancelDownload: (id: string) => void;
  retryDownload: (id: string) => void;
  removeDownload: (id: string) => Promise<void>;
  removeAllManagedDownloads: () => Promise<void>;
  playDownloaded: (record: DownloadRecord) => Promise<void>;
}

const initialSettings = { ...DEFAULT_SETTINGS, ...loadJson<Partial<DownloadSettings>>(SETTINGS_KEY, {}) };
const initialRecords = loadJson<DownloadRecord[]>(RECORDS_KEY, []).map((r) =>
  licenseMgr.evaluateRecord(r)
);

export const useOfflineStore = create<OfflineState>((set, get) => {
  const persistRecords = (records: DownloadRecord[]) => {
    saveJson(RECORDS_KEY, records);
    set({
      records,
      storageSummary: computeStorageSummary(records, get().settings.storageBudgetMb),
    });
  };

  const processQueue = async () => {
    if (get().settings.offlineMode || !get().networkOnline) return;
    queueMgr.setMaxConcurrent(get().settings.maxConcurrentDownloads);
    const nextBatch = queueMgr.selectNextToStart(get().records);
    for (const rec of nextBatch) {
      void runDownloadWorker(rec.id);
    }
  };

  const runDownloadWorker = async (id: string) => {
    const rec = get().records.find((r) => r.id === id);
    if (!rec) return;

    const currentManaged = get().storageSummary.managedBytes;
    if (
      !budgetGuard.hasSufficientBudget({
        currentManagedBytes: currentManaged,
        expectedBytes: rec.totalBytes,
        budgetMb: get().settings.storageBudgetMb,
      })
    ) {
      const updated = get().records.map((r) =>
        r.id === id ? { ...r, status: 'waiting_for_storage' as const, error: 'Storage budget exceeded.' } : r
      );
      persistRecords(updated);
      return;
    }

    const ac = new AbortController();
    abortControllers.set(id, ac);

    persistRecords(
      get().records.map((r) => (r.id === id ? queueMgr.transitionRecord(r, 'downloading') : r))
    );

    try {
      await streamingApiClient.authorizeDownload({
        contentId: rec.contentId,
        providerId: rec.providerId,
        sourceUrl: rec.sourceUrl,
      });

      const resp = await fetch(rec.sourceUrl, { signal: ac.signal });
      if (!resp.ok) {
        throw new Error(`HTTP ${resp.status}`);
      }
      const totalHeader = resp.headers.get('content-length');
      const totalBytes = totalHeader ? Number.parseInt(totalHeader, 10) : null;
      const buf = new Uint8Array(await resp.arrayBuffer());

      persistRecords(
        get().records.map((r) =>
          r.id === id ? { ...r, status: 'verifying' as const, downloadedBytes: buf.byteLength, totalBytes } : r
        )
      );

      const check = await verifier.verify(buf, { expectedBytes: totalBytes });
      if (!check.valid) {
        throw new Error(check.reason ?? 'Integrity verification failed.');
      }

      await blobStore.putBlob(rec.contentId, new Blob([buf]));

      persistRecords(
        get().records.map((r) =>
          r.id === id
            ? {
                ...r,
                status: 'completed' as const,
                downloadedBytes: buf.byteLength,
                totalBytes: buf.byteLength,
                sha256: check.sha256,
                integrityVerified: true,
                completedAt: Date.now(),
                updatedAt: Date.now(),
                error: undefined,
              }
            : r
        )
      );
    } catch (err) {
      if (ac.signal.aborted) return;
      const msg = err instanceof Error ? err.message : 'Download failed';
      persistRecords(
        get().records.map((r) =>
          r.id === id
            ? { ...r, status: 'failed' as const, retryCount: r.retryCount + 1, error: msg, updatedAt: Date.now() }
            : r
        )
      );
    } finally {
      abortControllers.delete(id);
      void processQueue();
    }
  };

  return {
    records: initialRecords,
    settings: initialSettings,
    storageSummary: computeStorageSummary(initialRecords, initialSettings.storageBudgetMb),
    networkOnline: typeof navigator !== 'undefined' ? navigator.onLine : true,

    setOfflineMode: (enabled) => {
      const next = { ...get().settings, offlineMode: enabled };
      saveJson(SETTINGS_KEY, next);
      set({ settings: next });
      if (!enabled) void processQueue();
    },

    updateSettings: (patch) => {
      const next = { ...get().settings, ...patch };
      saveJson(SETTINGS_KEY, next);
      set({
        settings: next,
        storageSummary: computeStorageSummary(get().records, next.storageBudgetMb),
      });
    },

    enqueueDownload: async (params) => {
      const existing = get().records.find(
        (r) => r.contentId === params.contentId && (r.status === 'completed' || r.status === 'downloading' || r.status === 'queued')
      );
      if (existing) return existing;

      const quality =
        params.category === 'music'
          ? get().settings.musicQuality
          : params.category === 'podcast'
            ? get().settings.podcastQuality
            : get().settings.audiobookQuality;

      const rec: DownloadRecord = {
        id: `dl-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        contentId: params.contentId,
        category: params.category,
        title: params.title,
        subtitle: params.subtitle,
        providerId: params.providerId,
        sourceUrl: params.sourceUrl,
        status: 'queued',
        quality,
        totalBytes: null,
        downloadedBytes: 0,
        speedBytesPerSec: 0,
        retryCount: 0,
        integrityVerified: false,
        createdAt: Date.now(),
        updatedAt: Date.now(),
      };

      persistRecords([rec, ...get().records]);
      void processQueue();
      return rec;
    },

    pauseDownload: (id) => {
      abortControllers.get(id)?.abort();
      persistRecords(
        get().records.map((r) => (r.id === id ? { ...r, status: 'paused', updatedAt: Date.now() } : r))
      );
    },

    resumeDownload: (id) => {
      persistRecords(
        get().records.map((r) => (r.id === id ? { ...r, status: 'queued', updatedAt: Date.now() } : r))
      );
      void processQueue();
    },

    cancelDownload: (id) => {
      abortControllers.get(id)?.abort();
      persistRecords(
        get().records.map((r) => (r.id === id ? { ...r, status: 'cancelled', updatedAt: Date.now() } : r))
      );
    },

    retryDownload: (id) => {
      persistRecords(
        get().records.map((r) => (r.id === id ? { ...r, status: 'queued', error: undefined, updatedAt: Date.now() } : r))
      );
      void processQueue();
    },

    removeDownload: async (id) => {
      const rec = get().records.find((r) => r.id === id);
      if (rec) {
        await blobStore.deleteBlob(rec.contentId).catch(() => undefined);
      }
      persistRecords(get().records.filter((r) => r.id !== id));
    },

    removeAllManagedDownloads: async () => {
      await blobStore.clearAll().catch(() => undefined);
      persistRecords([]);
    },

    playDownloaded: async (record) => {
      const evaluated = licenseMgr.evaluateRecord(record);
      if (evaluated.status !== 'completed') return;
      const blob = await blobStore.getBlob(record.contentId);
      if (!blob) return;
      const url = URL.createObjectURL(blob);
      const track: Track = {
        id: record.contentId,
        title: record.title,
        artists: [{ id: record.providerId, name: record.subtitle ?? 'Offline Download' }],
        durationMs: 0,
        sourceType: 'offline_licensed',
        providerId: record.providerId,
        sourceUri: url,
        isPlayable: true,
      };
      await playbackController.playTrack(track);
    },
  };
});

// Register OfflineContentResolver adapter on shared PlaybackController
class ManagedOfflineResolverAdapter implements AudioSourceAdapter {
  readonly supportedTypes: readonly TrackSourceType[] = ['offline_licensed', 'stream', 'podcast', 'audiobook'];

  canResolve(track: Track): boolean {
    const rec = useOfflineStore
      .getState()
      .records.find((r) => r.contentId === track.id && r.status === 'completed');
    return Boolean(rec && licenseMgr.isLicenseValid(rec.license));
  }

  async resolve(track: Track): Promise<ResolvedAudioSource> {
    const blob = await blobStore.getBlob(track.id);
    if (!blob) {
      throw new Error(`Offline file missing for "${track.title}".`);
    }
    return {
      track,
      resolvedUri: URL.createObjectURL(blob),
      sourceType: 'offline_licensed',
    };
  }
}

playbackController.resolver.registerAdapter(new ManagedOfflineResolverAdapter());
