import type { DeepLinkRoute } from '@relax/shared-types';

const ALLOWED_KINDS = new Set<DeepLinkRoute['kind']>([
  'track',
  'album',
  'artist',
  'playlist',
  'podcast',
  'episode',
  'audiobook',
  'profile',
  'pairing',
  'auth_callback',
]);

const SAFE_ID_PATTERN = /^[a-zA-Z0-9._:-]{1,128}$/;

export class DeepLinkValidator {
  parse(rawUrl: string): DeepLinkRoute | null {
    let parsed: URL;
    try {
      parsed = new URL(rawUrl);
    } catch {
      return null;
    }

    const scheme = parsed.protocol.replace(':', '').toLowerCase();
    if (scheme !== 'relax' && scheme !== 'https' && scheme !== 'http') {
      return null;
    }

    // Reject URLs containing credentials or query tokens
    if (parsed.username || parsed.password) {
      return null;
    }
    if (
      parsed.searchParams.has('token') ||
      parsed.searchParams.has('access_token') ||
      parsed.searchParams.has('refresh_token')
    ) {
      return null;
    }

    const segments =
      scheme === 'relax'
        ? [parsed.hostname, ...parsed.pathname.split('/').filter(Boolean)]
        : parsed.pathname.split('/').filter(Boolean);

    if (segments.length < 2) {
      return null;
    }

    const kind = segments[0] as DeepLinkRoute['kind'];
    const id = segments[1];

    if (!ALLOWED_KINDS.has(kind) || !SAFE_ID_PATTERN.test(id)) {
      return null;
    }

    return {
      scheme,
      kind,
      id,
      rawUrl,
    };
  }
}
