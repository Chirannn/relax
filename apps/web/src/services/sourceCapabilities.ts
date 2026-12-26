import type { Track } from '@relax/shared-types';

export type PlaybackSupportMode = 'native_background' | 'foreground_only' | 'external_only';

export interface SourceCapabilities {
  mode: PlaybackSupportMode;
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
      supportsBackground: false,
      supportsMediaNotification: false,
      requiresForeground: false,
      officialExternalUrl: track.sourceUri ?? null,
      limitationNote: 'This track is only available via its official external link.',
    };
  }

  return {
    mode: 'native_background',
    supportsBackground: true,
    supportsMediaNotification: true,
    requiresForeground: false,
    officialExternalUrl: null,
    limitationNote: null,
  };
}
