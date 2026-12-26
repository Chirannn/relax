const loadedArtworkUrls = new Set<string>();
const failedArtworkUrls = new Set<string>();

export function markArtworkLoaded(url: string): void {
  failedArtworkUrls.delete(url);
  loadedArtworkUrls.add(url);
}

export function markArtworkFailed(url: string): void {
  loadedArtworkUrls.delete(url);
  failedArtworkUrls.add(url);
}

export function isArtworkLoaded(url: string): boolean {
  return loadedArtworkUrls.has(url);
}

export function hasArtworkFailed(url: string): boolean {
  return failedArtworkUrls.has(url);
}

export function clearArtworkCache(): void {
  loadedArtworkUrls.clear();
  failedArtworkUrls.clear();
}
