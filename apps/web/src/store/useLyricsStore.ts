import { create } from 'zustand';
import {
  LrcParser,
  LyricsCapabilityManager,
  LyricsMatcher,
  LyricsSyncEngine,
} from '@relax/lyrics-engine';
import type {
  LyricsCapabilities,
  LyricsDisplayMode,
  LyricsDocument,
  LyricsLoadStatus,
  LyricsPreferences,
  LyricsSearchCandidate,
  Track,
} from '@relax/shared-types';
import { useLocalMusicStore } from './useLocalMusicStore';
import { playbackController, usePlayerShellStore } from './usePlayerShellStore';
import { streamingApiClient } from './useStreamingStore';

const PREFS_KEY = 'relax.lyrics.prefs.v1';
const CUSTOM_PREFIX = 'relax.lyrics.custom.v1.';
const OFFSET_PREFIX = 'relax.lyrics.offset.v1.';

const parser = new LrcParser();
const syncEngine = new LyricsSyncEngine();
const matcher = new LyricsMatcher();
const capManager = new LyricsCapabilityManager();

const DEFAULT_PREFS: LyricsPreferences = {
  preferredProvider: 'lrclib',
  preferredLanguage: 'en',
  preferredTranslationLanguage: 'en',
  autoRetrieve: true,
  defaultDisplayMode: 'standard',
  fontSize: 'md',
  autoScroll: true,
  wordHighlight: true,
  showTranslation: false,
};

function loadPrefs(): LyricsPreferences {
  if (typeof localStorage === 'undefined') return DEFAULT_PREFS;
  try {
    const raw = localStorage.getItem(PREFS_KEY);
    return raw ? { ...DEFAULT_PREFS, ...(JSON.parse(raw) as Partial<LyricsPreferences>) } : DEFAULT_PREFS;
  } catch {
    return DEFAULT_PREFS;
  }
}

function getStoredOffset(trackId: string): number {
  if (typeof localStorage === 'undefined') return 0;
  try {
    const raw = localStorage.getItem(`${OFFSET_PREFIX}${trackId}`);
    const n = raw ? Number.parseInt(raw, 10) : 0;
    return Number.isFinite(n) ? Math.max(-10000, Math.min(10000, n)) : 0;
  } catch {
    return 0;
  }
}

function getStoredCustomLyrics(trackId: string): LyricsDocument | null {
  if (typeof localStorage === 'undefined') return null;
  try {
    const raw = localStorage.getItem(`${CUSTOM_PREFIX}${trackId}`);
    return raw ? (JSON.parse(raw) as LyricsDocument) : null;
  } catch {
    return null;
  }
}

let requestSeq = 0;

interface LyricsState {
  status: LyricsLoadStatus;
  document: LyricsDocument | null;
  capabilities: LyricsCapabilities;
  preferences: LyricsPreferences;
  displayMode: LyricsDisplayMode;
  isPanelOpen: boolean;
  isFullScreenOpen: boolean;
  activeLineIndex: number;
  activeWordIndex: number;
  searchResults: LyricsSearchCandidate[];
  error: string | null;

  setPanelOpen: (open: boolean) => void;
  setFullScreenOpen: (open: boolean) => void;
  setDisplayMode: (mode: LyricsDisplayMode) => void;
  updatePreferences: (patch: Partial<LyricsPreferences>) => void;
  loadForTrack: (track: Track | null) => Promise<void>;
  adjustTimingOffset: (deltaMs: number) => void;
  resetTimingOffset: () => void;
  importLrcForTrack: (trackId: string, lrcText: string, saveAsCustom?: boolean) => void;
  restoreAutomaticLyrics: (track: Track) => Promise<void>;
  searchAlternativeLyrics: (query: string, track: Track) => Promise<void>;
  selectCandidate: (candidate: LyricsSearchCandidate) => void;
  updateSyncPosition: (positionMs: number) => void;
  exportCurrentLrc: () => string | null;
}

const initialPrefs = loadPrefs();

export const useLyricsStore = create<LyricsState>((set, get) => {
  return {
    status: 'idle',
    document: null,
    capabilities: capManager.detect(null),
    preferences: initialPrefs,
    displayMode: initialPrefs.defaultDisplayMode,
    isPanelOpen: false,
    isFullScreenOpen: false,
    activeLineIndex: -1,
    activeWordIndex: -1,
    searchResults: [],
    error: null,

    setPanelOpen: (open) => set({ isPanelOpen: open }),
    setFullScreenOpen: (open) => set({ isFullScreenOpen: open }),
    setDisplayMode: (mode) => set({ displayMode: mode }),

    updatePreferences: (patch) => {
      const next = { ...get().preferences, ...patch };
      if (typeof localStorage !== 'undefined') {
        try {
          localStorage.setItem(PREFS_KEY, JSON.stringify(next));
        } catch {
          // ignore quota error
        }
      }
      set({ preferences: next });
    },

    updateSyncPosition: (positionMs) => {
      const doc = get().document;
      const sync = syncEngine.resolveActiveState(doc, positionMs);
      if (
        sync.activeLineIndex !== get().activeLineIndex ||
        sync.activeWordIndex !== get().activeWordIndex
      ) {
        set({
          activeLineIndex: sync.activeLineIndex,
          activeWordIndex: sync.activeWordIndex,
        });
      }
    },

    loadForTrack: async (track) => {
      const seq = ++requestSeq;
      if (!track) {
        set({
          status: 'idle',
          document: null,
          capabilities: capManager.detect(null),
          activeLineIndex: -1,
          activeWordIndex: -1,
          error: null,
        });
        return;
      }

      const savedOffset = getStoredOffset(track.id);

      // 1. User-selected / custom saved lyrics
      const customDoc = getStoredCustomLyrics(track.id);
      if (customDoc) {
        const withOffset = { ...customDoc, timingOffsetMs: savedOffset };
        set({
          status: 'loaded',
          document: withOffset,
          capabilities: capManager.detect(withOffset),
          error: null,
        });
        get().updateSyncPosition(playbackController.getState().positionMs);
        return;
      }

      // 2. Embedded lyrics on local track
      if (track.sourceType === 'local') {
        const localRec = useLocalMusicStore
          .getState()
          .tracks.find((t) => t.id === track.id);
        const embedded = localRec?.metadata.lyrics;
        if (embedded && embedded.trim()) {
          const parsed = /\[\d{1,3}:\d{2}/.test(embedded)
            ? parser.parseLrc(embedded, {
                trackId: track.id,
                providerId: 'embedded',
                sourceType: 'embedded',
                isEditable: true,
                isExportable: true,
                isOfflineAvailable: true,
              })
            : parser.parsePlainText(embedded, {
                trackId: track.id,
                providerId: 'embedded',
                sourceType: 'embedded',
                isEditable: true,
                isExportable: true,
                isOfflineAvailable: true,
              });
          parsed.timingOffsetMs = savedOffset;
          set({
            status: 'loaded',
            document: parsed,
            capabilities: capManager.detect(parsed),
            error: null,
          });
          get().updateSyncPosition(playbackController.getState().positionMs);
          return;
        }
      }

      // Check instrumental guard before querying provider
      if (matcher.isLikelyInstrumental(track)) {
        set({
          status: 'instrumental',
          document: null,
          capabilities: capManager.detect(null),
          error: null,
        });
        return;
      }

      // 3. Authorized provider lookup (LRCLIB)
      set({ status: 'loading', error: null });
      try {
        const artist = track.artists[0]?.name ?? '';
        const res = await streamingApiClient.resolveLyrics({
          title: track.title,
          artist,
          album: track.album?.title,
          durationSec: track.durationMs > 0 ? Math.round(track.durationMs / 1000) : undefined,
          trackId: track.id,
        });

        if (seq !== requestSeq) return; // Cancel outdated track response

        if (!res) {
          set({
            status: 'unavailable',
            document: null,
            capabilities: capManager.detect(null),
          });
          return;
        }

        if (res.instrumental) {
          set({
            status: 'instrumental',
            document: null,
            capabilities: capManager.detect(null),
          });
          return;
        }

        const confidence = matcher.computeConfidence(track, {
          title: res.title,
          artistName: res.artistName,
          albumTitle: res.albumTitle ?? undefined,
          durationMs: res.durationMs ?? undefined,
        });

        if (confidence < 0.55 && track.providerId !== 'youtube') {
          set({
            status: 'unavailable',
            document: null,
            capabilities: capManager.detect(null),
          });
          return;
        }

        let doc: LyricsDocument;
        if (res.syncedLyrics) {
          doc = parser.parseLrc(res.syncedLyrics, {
            trackId: track.id,
            providerId: res.providerId,
            sourceType: 'provider_synced',
            attribution: res.attribution,
            isEditable: false,
            isExportable: false,
            isOfflineAvailable: false,
          });
        } else if (res.plainLyrics) {
          doc = parser.parsePlainText(res.plainLyrics, {
            trackId: track.id,
            providerId: res.providerId,
            sourceType: 'provider_plain',
            attribution: res.attribution,
            isEditable: false,
            isExportable: false,
            isOfflineAvailable: false,
          });
        } else {
          set({ status: 'unavailable', document: null, capabilities: capManager.detect(null) });
          return;
        }

        doc.timingOffsetMs = savedOffset;
        doc.matchConfidence = confidence;
        set({
          status: 'loaded',
          document: doc,
          capabilities: capManager.detect(doc),
          error: null,
        });
        get().updateSyncPosition(playbackController.getState().positionMs);
      } catch (err) {
        if (seq !== requestSeq) return;
        set({
          status: 'error',
          document: null,
          capabilities: capManager.detect(null),
          error: err instanceof Error ? err.message : 'Failed to retrieve lyrics',
        });
      }
    },

    adjustTimingOffset: (deltaMs) => {
      const doc = get().document;
      if (!doc) return;
      const nextOffset = Math.max(-10000, Math.min(10000, doc.timingOffsetMs + deltaMs));
      const updated = { ...doc, timingOffsetMs: nextOffset };
      if (typeof localStorage !== 'undefined') {
        try {
          localStorage.setItem(`${OFFSET_PREFIX}${doc.trackId}`, String(nextOffset));
        } catch {
          // ignore
        }
      }
      set({ document: updated });
      get().updateSyncPosition(playbackController.getState().positionMs);
    },

    resetTimingOffset: () => {
      const doc = get().document;
      if (!doc) return;
      const updated = { ...doc, timingOffsetMs: 0 };
      if (typeof localStorage !== 'undefined') {
        localStorage.removeItem(`${OFFSET_PREFIX}${doc.trackId}`);
      }
      set({ document: updated });
      get().updateSyncPosition(playbackController.getState().positionMs);
    },

    importLrcForTrack: (trackId, lrcText, saveAsCustom = true) => {
      const doc = parser.parseLrc(lrcText, {
        trackId,
        providerId: 'local',
        sourceType: saveAsCustom ? 'user_custom' : 'local_lrc',
        isEditable: true,
        isExportable: true,
        isOfflineAvailable: true,
      });
      doc.timingOffsetMs = getStoredOffset(trackId);
      if (saveAsCustom && typeof localStorage !== 'undefined') {
        try {
          localStorage.setItem(`${CUSTOM_PREFIX}${trackId}`, JSON.stringify(doc));
        } catch {
          // ignore
        }
      }
      set({
        status: 'loaded',
        document: doc,
        capabilities: capManager.detect(doc),
        error: null,
      });
      get().updateSyncPosition(playbackController.getState().positionMs);
    },

    restoreAutomaticLyrics: async (track) => {
      if (typeof localStorage !== 'undefined') {
        localStorage.removeItem(`${CUSTOM_PREFIX}${track.id}`);
      }
      await get().loadForTrack(track);
    },

    searchAlternativeLyrics: async (query, track) => {
      const results = await streamingApiClient.searchLyrics(query);
      const candidates: LyricsSearchCandidate[] = results
        .filter((r) => Boolean(r.syncedLyrics || r.plainLyrics))
        .map((r) => {
          const doc = r.syncedLyrics
            ? parser.parseLrc(r.syncedLyrics, {
                trackId: track.id,
                providerId: r.providerId,
                sourceType: 'provider_synced',
                attribution: r.attribution,
                isEditable: false,
                isExportable: false,
                isOfflineAvailable: false,
              })
            : parser.parsePlainText(r.plainLyrics ?? '', {
                trackId: track.id,
                providerId: r.providerId,
                sourceType: 'provider_plain',
                attribution: r.attribution,
                isEditable: false,
                isExportable: false,
                isOfflineAvailable: false,
              });
          const confidence = matcher.computeConfidence(track, {
            title: r.title,
            artistName: r.artistName,
            albumTitle: r.albumTitle ?? undefined,
            durationMs: r.durationMs ?? undefined,
          });
          doc.matchConfidence = confidence;
          return {
            id: `${r.providerId}-${r.providerLyricsId}`,
            providerId: r.providerId,
            title: r.title,
            artistName: r.artistName,
            albumTitle: r.albumTitle ?? undefined,
            durationMs: r.durationMs ?? undefined,
            syncType: doc.syncType,
            matchConfidence: confidence,
            attribution: r.attribution,
            document: doc,
          };
        });
      set({ searchResults: candidates });
    },

    selectCandidate: (candidate) => {
      const doc = {
        ...candidate.document,
        timingOffsetMs: getStoredOffset(candidate.document.trackId),
      };
      set({
        status: 'loaded',
        document: doc,
        capabilities: capManager.detect(doc),
        error: null,
      });
      get().updateSyncPosition(playbackController.getState().positionMs);
    },

    exportCurrentLrc: () => {
      const doc = get().document;
      if (!doc || !doc.isExportable) return null;
      return parser.serializeToLrc(doc);
    },
  };
});

let lastTrackedId: string | null = null;
playbackController.subscribe((pbState) => {
  const store = useLyricsStore.getState();
  const track = pbState.currentTrack;
  const tid = track?.id ?? null;
  if (tid !== lastTrackedId) {
    lastTrackedId = tid;
    if (store.preferences.autoRetrieve) {
      void store.loadForTrack(track);
    }
  }
  store.updateSyncPosition(pbState.positionMs);
});

usePlayerShellStore.subscribe((shellState) => {
  const store = useLyricsStore.getState();
  const track = shellState.currentTrack;
  if (!track || track.providerId !== 'youtube') return;
  if (track.id !== lastTrackedId) {
    lastTrackedId = track.id;
    if (store.preferences.autoRetrieve) {
      void store.loadForTrack(track);
    }
  }
  store.updateSyncPosition(shellState.positionMs);
});
