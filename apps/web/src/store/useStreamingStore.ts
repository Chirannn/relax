import { create } from 'zustand';
import { RelaxApiClient } from '@relax/api-client';
import type { AudioSourceAdapter, ResolvedAudioSource } from '@relax/player-core';
import type {
  ProviderSummary,
  StreamingQuality,
  Track,
  TrackSourceType,
} from '@relax/shared-types';
import { playbackController } from './usePlayerShellStore';
import { getApiBaseUrl } from '../config/apiBaseUrl';

const apiBaseUrl = getApiBaseUrl();
export const streamingApiClient = new RelaxApiClient(apiBaseUrl);

class OnlineStreamingSourceAdapter implements AudioSourceAdapter {
  readonly supportedTypes: readonly TrackSourceType[] = ['stream'];

  constructor(private readonly getQuality: () => StreamingQuality) {}

  canResolve(track: Track): boolean {
    return track.sourceType === 'stream' && track.isPlayable && Boolean(track.providerId);
  }

  async resolve(track: Track): Promise<ResolvedAudioSource> {
    if (!track.isPlayable) {
      throw new Error(track.availabilityReason ?? `Track "${track.title}" is unavailable.`);
    }
    const providerTrackId = track.providerTrackId ?? track.id;
    const quality = this.getQuality();
    const res = await streamingApiClient.resolveStreamUrl(track.providerId, providerTrackId, quality);
    return {
      track,
      resolvedUri: res.url,
      sourceType: 'stream',
    };
  }
}

export interface StreamingStore {
  providers: ProviderSummary[];
  loadingProviders: boolean;
  providersError: string | null;
  preferredQuality: StreamingQuality;
  dataSaver: boolean;
  fallbackEnabled: boolean;

  fetchProviders: () => Promise<void>;
  toggleProvider: (providerId: string, enabled: boolean) => Promise<void>;
  checkHealth: (providerId: string) => Promise<void>;
  setPreferredQuality: (quality: StreamingQuality) => void;
  setDataSaver: (enabled: boolean) => void;
  setFallbackEnabled: (enabled: boolean) => void;
  clearCache: () => Promise<number>;
}

export const useStreamingStore = create<StreamingStore>((set, get) => {
  const onlineAdapter = new OnlineStreamingSourceAdapter(() =>
    get().dataSaver ? 'data_saver' : get().preferredQuality
  );
  playbackController.resolver.registerAdapter(onlineAdapter);

  return {
    providers: [],
    loadingProviders: false,
    providersError: null,
    preferredQuality: 'auto',
    dataSaver: false,
    fallbackEnabled: true,

    fetchProviders: async () => {
      if (get().loadingProviders) return;
      set({ loadingProviders: true, providersError: null });
      try {
        const providers = await streamingApiClient.listProviders();
        set({ providers, loadingProviders: false });
      } catch (err) {
        set({
          loadingProviders: false,
          providersError: err instanceof Error ? err.message : 'Unable to load providers.',
        });
      }
    },

    toggleProvider: async (providerId, enabled) => {
      const updated = await streamingApiClient.toggleProvider(providerId, enabled);
      set((state) => ({
        providers: state.providers.map((p) => (p.id === providerId ? updated : p)),
      }));
    },

    checkHealth: async (providerId) => {
      const report = await streamingApiClient.checkProviderHealth(providerId);
      set((state) => ({
        providers: state.providers.map((p) =>
          p.id === providerId
            ? { ...p, status: report.status, latencyMs: report.latencyMs }
            : p
        ),
      }));
    },

    setPreferredQuality: (preferredQuality) => set({ preferredQuality }),
    setDataSaver: (dataSaver) => set({ dataSaver }),
    setFallbackEnabled: (fallbackEnabled) => set({ fallbackEnabled }),

    clearCache: async () => {
      const res = await streamingApiClient.clearStreamingCache();
      return res.clearedEntries;
    },
  };
});
