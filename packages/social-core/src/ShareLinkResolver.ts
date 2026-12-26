import type { Track } from '@relax/shared-types';

export interface SanitizedSharePayload {
  resourceType: 'track' | 'album' | 'artist' | 'playlist' | 'room';
  resourceId: string;
  title: string;
  subtitle?: string;
  providerId?: string;
  durationMs?: number;
}

export class ShareLinkResolver {
  /**
   * Builds a safe metadata-only share payload, stripping private local file paths
   * and temporary signed streaming URLs.
   */
  sanitizeTrackShare(track: Track): SanitizedSharePayload {
    return {
      resourceType: 'track',
      resourceId: track.id,
      title: track.title,
      subtitle: track.artists.map((a) => a.name).join(', '),
      providerId: track.sourceType === 'local' ? 'local' : track.providerId,
      durationMs: track.durationMs,
    };
  }
}
