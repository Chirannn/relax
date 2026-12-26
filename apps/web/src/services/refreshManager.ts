import { useDiscoveryStore } from '../store/useDiscoveryStore';
import { useLocalMusicStore } from '../store/useLocalMusicStore';
import { useRecommendationStore } from '../store/useRecommendationStore';

/**
 * Targeted, non-interrupting content refresh for the currently visible route.
 * Never reloads the page, never clears the queue, and never touches active playback.
 */
export async function refreshActiveRoute(pathname: string): Promise<void> {
  if (pathname === '/' || pathname === '') {
    await useDiscoveryStore.getState().loadHomeDiscovery(true);
    useRecommendationStore.getState().refreshRecommendations();
    return;
  }

  if (pathname.startsWith('/explore')) {
    await useDiscoveryStore.getState().loadExploreData();
    return;
  }

  if (pathname.startsWith('/library')) {
    await useLocalMusicStore.getState().init();
    return;
  }

  if (pathname.startsWith('/search')) {
    useRecommendationStore.getState().refreshRecommendations();
  }
}
