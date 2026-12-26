import type {
  AlbumDetail,
  ArtistDetail,
  PlaylistDetail,
  ProviderCapabilitiesInfo,
  ProviderHealthStatus,
  StreamingQuality,
  Track,
} from '@relax/shared-types';

export interface ProviderCapabilities extends ProviderCapabilitiesInfo {}

export interface ProviderHealthReport {
  providerId: string;
  status: ProviderHealthStatus;
  latencyMs?: number;
  message?: string;
  checkedAt: number;
}

export interface StreamResolutionResult {
  url: string;
  quality: StreamingQuality;
  streamType: 'full' | 'preview';
  expiresAt?: number;
}

export interface MusicProviderAdapter {
  readonly id: string;
  readonly name: string;
  readonly capabilities: ProviderCapabilities;
  searchTracks(query: string, limit?: number): Promise<Track[]>;
  getTrack?(trackId: string): Promise<Track | null>;
  getArtist?(artistId: string): Promise<ArtistDetail | null>;
  getAlbum?(albumId: string): Promise<AlbumDetail | null>;
  getPlaylist?(playlistId: string): Promise<PlaylistDetail | null>;
  getStreamUrl(trackId: string, quality?: StreamingQuality): Promise<StreamResolutionResult>;
  checkHealth(): Promise<ProviderHealthReport>;
}

export class ProviderRegistry {
  private readonly adapters = new Map<string, MusicProviderAdapter>();
  private readonly enabledState = new Map<string, boolean>();
  private readonly healthReports = new Map<string, ProviderHealthReport>();

  register(adapter: MusicProviderAdapter, enabled = true): void {
    this.adapters.set(adapter.id, adapter);
    this.enabledState.set(adapter.id, enabled);
  }

  setEnabled(providerId: string, enabled: boolean): void {
    if (this.adapters.has(providerId)) {
      this.enabledState.set(providerId, enabled);
    }
  }

  isEnabled(providerId: string): boolean {
    return this.enabledState.get(providerId) ?? false;
  }

  get(providerId: string): MusicProviderAdapter | undefined {
    return this.adapters.get(providerId);
  }

  listAll(): MusicProviderAdapter[] {
    return [...this.adapters.values()];
  }

  listEnabled(): MusicProviderAdapter[] {
    return [...this.adapters.values()].filter((a) => this.isEnabled(a.id));
  }

  updateHealth(report: ProviderHealthReport): void {
    this.healthReports.set(report.providerId, report);
  }

  getHealth(providerId: string): ProviderHealthReport | undefined {
    return this.healthReports.get(providerId);
  }
}

export class MultiProviderSearchAggregator {
  constructor(private readonly registry: ProviderRegistry) {}

  async searchTracks(
    query: string,
    options?: { limitPerProvider?: number; providerId?: string }
  ): Promise<{ tracks: Track[]; failedProviders: string[] }> {
    const limit = options?.limitPerProvider ?? 15;
    const targets = options?.providerId
      ? [this.registry.get(options.providerId)].filter(
          (p): p is MusicProviderAdapter => Boolean(p && this.registry.isEnabled(p.id))
        )
      : this.registry.listEnabled().filter((p) => p.capabilities.supportsSearch);

    const settled = await Promise.allSettled(targets.map((p) => p.searchTracks(query, limit)));
    const tracks: Track[] = [];
    const failedProviders: string[] = [];
    const seenKeys = new Set<string>();

    settled.forEach((res, idx) => {
      const provider = targets[idx];
      if (res.status === 'rejected') {
        failedProviders.push(provider.id);
        return;
      }
      for (const track of res.value) {
        const dedupKey = track.isrc
          ? `isrc:${track.isrc}`
          : `${track.providerId}:${track.id}`;
        if (!seenKeys.has(dedupKey)) {
          seenKeys.add(dedupKey);
          tracks.push(track);
        }
      }
    });

    return { tracks, failedProviders };
  }
}
