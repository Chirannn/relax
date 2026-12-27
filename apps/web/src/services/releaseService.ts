import { getApiBaseUrl } from '../config/apiBaseUrl';

export interface AppReleaseInfo {
  latestVersion: string;
  versionCode: number;
  releaseNotes: string;
  apkDownloadUrl: string | null;
  apkSizeBytes: number | null;
  sha256: string | null;
  releaseUrl: string | null;
  publishedAt: string | null;
  otaChannel: string;
}

const RELEASE_CACHE_TTL_MS = 5 * 60 * 1000;
let cachedRelease: { data: AppReleaseInfo; expiresAt: number } | null = null;
let inFlightFetch: Promise<AppReleaseInfo> | null = null;

export function clearReleaseCache(): void {
  cachedRelease = null;
  inFlightFetch = null;
}

export async function fetchLatestAppRelease(force = false): Promise<AppReleaseInfo> {
  const now = Date.now();
  if (!force && cachedRelease && now < cachedRelease.expiresAt) {
    return cachedRelease.data;
  }
  if (!force && inFlightFetch) {
    return inFlightFetch;
  }

  inFlightFetch = (async () => {
    const res = await fetch(`${getApiBaseUrl()}/health/app-release`);
    if (!res.ok) {
      throw new Error(`Unable to fetch release info (${res.status})`);
    }
    const contentType = res.headers.get('content-type') ?? '';
    const text = await res.text();
    if (!text.trim() || contentType.includes('text/html') || text.trimStart().startsWith('<')) {
      throw new Error('Unexpected response while checking release availability.');
    }
    const data = JSON.parse(text) as AppReleaseInfo;
    cachedRelease = { data, expiresAt: Date.now() + RELEASE_CACHE_TTL_MS };
    return data;
  })();

  try {
    return await inFlightFetch;
  } finally {
    inFlightFetch = null;
  }
}
