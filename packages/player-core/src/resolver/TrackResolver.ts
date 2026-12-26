import type { Track, TrackSourceType } from '@relax/shared-types';

export interface ResolvedAudioSource {
  track: Track;
  resolvedUri: string;
  sourceType: TrackSourceType;
}

export interface AudioSourceAdapter {
  readonly supportedTypes: readonly TrackSourceType[];
  canResolve(track: Track): boolean;
  resolve(track: Track): Promise<ResolvedAudioSource>;
}

export class LocalSourceAdapter implements AudioSourceAdapter {
  readonly supportedTypes: readonly TrackSourceType[] = ['local', 'offline_licensed'];

  canResolve(track: Track): boolean {
    return this.supportedTypes.includes(track.sourceType) && track.isPlayable && Boolean(track.sourceUri);
  }

  async resolve(track: Track): Promise<ResolvedAudioSource> {
    if (!track.isPlayable || !track.sourceUri) {
      throw new Error(track.availabilityReason ?? `Local track "${track.title}" is unavailable.`);
    }
    return {
      track,
      resolvedUri: track.sourceUri,
      sourceType: track.sourceType,
    };
  }
}

export class StreamSourceAdapter implements AudioSourceAdapter {
  readonly supportedTypes: readonly TrackSourceType[] = ['stream', 'podcast', 'audiobook'];

  constructor(private readonly resolveStreamUrl?: (track: Track) => Promise<string>) {}

  canResolve(track: Track): boolean {
    return this.supportedTypes.includes(track.sourceType) && track.isPlayable && Boolean(track.sourceUri);
  }

  async resolve(track: Track): Promise<ResolvedAudioSource> {
    if (!track.isPlayable) {
      throw new Error(track.availabilityReason ?? `Stream "${track.title}" is unavailable.`);
    }
    const resolvedUri = this.resolveStreamUrl
      ? await this.resolveStreamUrl(track)
      : track.sourceUri;
    if (!resolvedUri) {
      throw new Error(`No playable stream URL resolved for "${track.title}".`);
    }
    return {
      track,
      resolvedUri,
      sourceType: track.sourceType,
    };
  }
}

export class CompositeTrackResolver {
  constructor(
    private readonly adapters: AudioSourceAdapter[] = [
      new LocalSourceAdapter(),
      new StreamSourceAdapter(),
    ]
  ) {}

  registerAdapter(adapter: AudioSourceAdapter): void {
    this.adapters.unshift(adapter);
  }

  canResolve(track: Track): boolean {
    return this.adapters.some((adapter) => adapter.canResolve(track));
  }

  async resolve(track: Track): Promise<ResolvedAudioSource> {
    if (!track.isPlayable) {
      throw new Error(track.availabilityReason ?? `Track "${track.title}" is not playable.`);
    }
    const adapter = this.adapters.find((a) => a.canResolve(track));
    if (!adapter) {
      throw new Error(`No audio source adapter registered for source type "${track.sourceType}".`);
    }
    return adapter.resolve(track);
  }
}
