import type { Track } from '@relax/shared-types';

export type PlaybackSupportMode = 'native_background' | 'foreground_only' | 'external_only';

export interface SourceCapabilities {
  mode: PlaybackSupportMode;
  isPlayableInForeground: boolean;
  isPlayableInBackground: boolean;
  isNativeMedia3Compatible: boolean;
  isOfflinePlayable: boolean;
  supportsBackground: boolean;
  supportsMediaNotification: boolean;
  requiresForeground: boolean;
  officialExternalUrl: string | null;
  limitationNote: string | null;
}

export function getOfficialYouTubeUrl(track: Track | null | undefined): string | null {
  if (!track) return null;
  if (track.providerId !== 'youtube' && track.audioFormat !== 'youtube_iframe') {
    return null;
  }
  const raw = (track.providerTrackId ?? track.id).replace(/^youtube:/, '');
  if (raw.startsWith('playlist:')) {
    const listId = raw.replace(/^playlist:/, '');
    return `https://www.youtube.com/playlist?list=${encodeURIComponent(listId)}`;
  }
  return `https://www.youtube.com/watch?v=${encodeURIComponent(raw)}`;
}

export function getSourceCapabilities(track: Track | null | undefined): SourceCapabilities {
  if (!track) {
    return {
      mode: 'native_background',
      isPlayableInForeground: false,
      isPlayableInBackground: false,
      isNativeMedia3Compatible: false,
      isOfflinePlayable: false,
      supportsBackground: false,
      supportsMediaNotification: false,
      requiresForeground: false,
      officialExternalUrl: null,
      limitationNote: null,
    };
  }

  if (track.providerId === 'youtube' || track.audioFormat === 'youtube_iframe') {
    return {
      mode: 'foreground_only',
      isPlayableInForeground: track.isPlayable,
      isPlayableInBackground: false,
      isNativeMedia3Compatible: false,
      isOfflinePlayable: false,
      supportsBackground: false,
      supportsMediaNotification: true,
      requiresForeground: true,
      officialExternalUrl: getOfficialYouTubeUrl(track),
      limitationNote:
        'YouTube embedded playback requires RELAX to remain open on mobile browsers. Position is saved if backgrounded.',
    };
  }

  if (!track.isPlayable) {
    return {
      mode: 'external_only',
      isPlayableInForeground: false,
      isPlayableInBackground: false,
      isNativeMedia3Compatible: false,
      isOfflinePlayable: false,
      supportsBackground: false,
      supportsMediaNotification: false,
      requiresForeground: false,
      officialExternalUrl: track.sourceUri ?? null,
      limitationNote: 'This track is only available via its official external link.',
    };
  }

  const hasNativeStreamOrUri = Boolean(
    track.sourceUri || (track.sourceType === 'stream' && track.providerId),
  );
  const isOffline = track.sourceType === 'local' || track.sourceType === 'offline_licensed';

  return {
    mode: 'native_background',
    isPlayableInForeground: true,
    isPlayableInBackground: hasNativeStreamOrUri,
    isNativeMedia3Compatible: hasNativeStreamOrUri,
    isOfflinePlayable: isOffline,
    supportsBackground: hasNativeStreamOrUri,
    supportsMediaNotification: true,
    requiresForeground: false,
    officialExternalUrl: null,
    limitationNote: hasNativeStreamOrUri
      ? null
      : 'Track is missing a playable local URI or stream provider.',
  };
}
