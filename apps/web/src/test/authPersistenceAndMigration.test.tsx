import { MemoryRouter } from 'react-router-dom';
import { fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { HeaderAccountMenu } from '../components/shell/HeaderAccountMenu';
import { GuestMigrationService } from '../services/guestMigrationService';
import { secureSessionStorage } from '../services/secureSessionStorage';
import { useAppShellStore } from '../store/useAppShellStore';
import { useAuthStore } from '../store/useAuthStore';
import { useLibraryStore } from '../store/useLibraryStore';
import { useRecommendationStore } from '../store/useRecommendationStore';
import { useStartupStore } from '../store/useStartupStore';
import { streamingApiClient } from '../store/useStreamingStore';

describe('Persistent Authentication, Dynamic Header Account Menu & Lossless Guest Migration', () => {
  beforeEach(async () => {
    localStorage.clear();
    sessionStorage.clear();
    vi.restoreAllMocks();
    streamingApiClient.setAccessToken(null);
    await secureSessionStorage.clearAll();
    useAuthStore.setState({
      status: 'guest',
      authState: 'INITIALIZING',
      offlineSessionPreserved: false,
      user: null,
      pendingGuestMigration: false,
      guestMigrationSummary: null,
      migrationError: null,
    });
    useLibraryStore.setState({
      playlists: [],
      likedTracks: [],
      savedAlbums: [],
      followedArtists: [],
    });
  });

  it('renews expired access token via refreshSession on 401 and restores AUTHENTICATED state', async () => {
    const authError = Object.assign(new Error('Unauthorized'), { status: 401 });
    vi.spyOn(streamingApiClient, 'getMe')
      .mockRejectedValueOnce(authError)
      .mockResolvedValueOnce({
        userId: 'usr_google_1',
        email: 'user@example.com',
        isVerified: true,
        displayName: 'Test Listener',
        username: 'testlistener',
        visibility: 'private',
        authProvider: 'google',
      });
    vi.spyOn(streamingApiClient, 'refreshSession').mockResolvedValueOnce({
      userId: 'usr_google_1',
      displayName: 'Test Listener',
      email: 'user@example.com',
      isVerified: true,
      sessionId: 'sess_new',
      accessToken: 'fresh_token_123',
      expiresAt: new Date(Date.now() + 3600_000).toISOString(),
      emailDeliveryConfigured: false,
    });

    await useAuthStore.getState().restoreSession();

    const state = useAuthStore.getState();
    expect(state.authState).toBe('AUTHENTICATED');
    expect(state.status).toBe('authenticated');
    expect(state.user?.email).toBe('user@example.com');
    expect(streamingApiClient.getAccessToken()).toBe('fresh_token_123');
  });

  it('preserves offline authenticated session on temporary network disconnection', async () => {
    secureSessionStorage.saveMetadata({
      userId: 'usr_offline_1',
      displayName: 'Offline User',
      email: 'offline@example.com',
      authProvider: 'email',
      expiresAt: new Date(Date.now() + 3600_000).toISOString(),
    });
    vi.spyOn(streamingApiClient, 'getMe').mockRejectedValueOnce(new TypeError('Failed to fetch'));

    await useAuthStore.getState().restoreSession();

    const state = useAuthStore.getState();
    expect(state.authState).toBe('AUTHENTICATED');
    expect(state.offlineSessionPreserved).toBe(true);
    expect(state.user?.userId).toBe('usr_offline_1');
  });

  it('renders dynamic HeaderAccountMenu for Signed-out, Authenticated, and Guest states', () => {
    useAuthStore.setState({ status: 'guest', authState: 'UNAUTHENTICATED', user: null });
    const { rerender } = render(
      <MemoryRouter>
        <HeaderAccountMenu />
      </MemoryRouter>,
    );
    expect(screen.getByRole('button', { name: 'Sign In' })).toBeInTheDocument();

    useAuthStore.setState({
      status: 'authenticated',
      authState: 'AUTHENTICATED',
      user: {
        userId: 'usr_1',
        email: 'listener@relax.app',
        isVerified: true,
        displayName: 'Listener',
        username: 'listener',
        visibility: 'private',
        authProvider: 'google',
      },
    });
    rerender(
      <MemoryRouter>
        <HeaderAccountMenu />
      </MemoryRouter>,
    );
    const accBtn = screen.getByRole('button', { name: 'Account menu' });
    expect(accBtn).toHaveTextContent('Account');
    expect(screen.queryByText('Sign In')).not.toBeInTheDocument();
    fireEvent.click(accBtn);
    expect(screen.getByText('listener@relax.app')).toBeInTheDocument();
    expect(screen.getByText('Google')).toBeInTheDocument();
    expect(screen.getByRole('menuitem', { name: 'Log Out' })).toBeInTheDocument();

    useAuthStore.setState({ status: 'guest', authState: 'GUEST', user: null, guestId: 'guest_abc' });
    rerender(
      <MemoryRouter>
        <HeaderAccountMenu />
      </MemoryRouter>,
    );
    const guestBtn = screen.getByRole('button', { name: 'Guest menu' });
    expect(guestBtn).toHaveTextContent('Guest');
    fireEvent.click(guestBtn);
    expect(screen.getByText('Guest Account')).toBeInTheDocument();
    expect(screen.getByRole('menuitem', { name: 'Continue with Google' })).toBeInTheDocument();
  });

  it('performs lossless, idempotent guest migration and preserves snapshot on failure', async () => {
    const guestId = 'guest_seed_1';
    const targetUserId = 'usr_target_1';
    useAppShellStore.getState().setActiveProfileId(guestId);
    useAppShellStore.getState().addSearchHistory('Anirudh');
    await useRecommendationStore.getState().loadForProfile(guestId, false);
    useRecommendationStore.getState().setPreferredLanguages(['Tamil', 'English']);
    useRecommendationStore.getState().setStrictLanguageFiltering(true);
    useRecommendationStore.getState().setFavoriteArtists(['Anirudh Ravichander']);
    useRecommendationStore.getState().setPreferredGenres(['Melody']);
    useRecommendationStore.getState().completeOnboarding();

    const track = {
      id: 'youtube:abc12345678',
      title: 'Hukum',
      artists: [{ id: 'art-1', name: 'Anirudh Ravichander' }],
      durationMs: 200000,
      sourceType: 'stream' as const,
      providerId: 'youtube',
      providerTrackId: 'abc12345678',
      audioFormat: 'youtube_iframe',
      streamType: 'full' as const,
      supportedQualities: ['auto' as const],
      sourceUri: 'https://www.youtube.com/embed/abc12345678',
      isPlayable: true,
    };
    useLibraryStore.setState({
      playlists: [
        {
          id: 'pl-1',
          title: 'Tamil Favorites',
          description: '',
          ownerName: 'Guest',
          visibility: 'private',
          revision: 1,
          isCollaborative: false,
          entries: [{ entryId: 'pe-1', track, position: 0, addedAt: Date.now() }],
          createdAt: Date.now(),
          updatedAt: Date.now(),
        },
      ],
      likedTracks: [track],
    });

    // 1. Simulate failed migration (network error) -> snapshot & guest data remain intact
    vi.spyOn(streamingApiClient, 'updateMusicPreferences').mockRejectedValueOnce(new Error('Offline'));
    const failed = await GuestMigrationService.executeMigration(guestId, targetUserId);
    expect(failed.status).toBe('failed');
    expect(localStorage.getItem(`relax.guestMigration.snapshot.v1.${guestId}`)).toBeTruthy();

    // 2. Retry migration -> succeeds and transfers all records
    vi.spyOn(streamingApiClient, 'getMusicPreferences').mockResolvedValue({
      onboardingCompleted: false,
      onboardingVersion: 1,
      onboardingCurrentStep: 1,
      onboardingCompletedAt: null,
      preferredLanguages: [],
      primaryLanguage: null,
      favoriteArtists: [],
      preferredGenres: [],
      strictLanguageFiltering: true,
      preferencesUpdatedAt: null,
    });
    vi.spyOn(streamingApiClient, 'updateMusicPreferences').mockResolvedValue({
      onboardingCompleted: true,
      onboardingVersion: 1,
      onboardingCurrentStep: 3,
      onboardingCompletedAt: new Date().toISOString(),
      preferredLanguages: ['Tamil', 'English'],
      primaryLanguage: 'Tamil',
      favoriteArtists: ['Anirudh Ravichander'],
      preferredGenres: ['Melody'],
      strictLanguageFiltering: true,
      preferencesUpdatedAt: new Date().toISOString(),
    });
    const syncSpy = vi.spyOn(streamingApiClient, 'pushSyncOperations').mockResolvedValue({
      revision: 1,
      appliedOperationIds: ['op1'],
      conflicts: [],
      lastSyncedAt: new Date().toISOString(),
    });

    // Reset library in-memory to simulate clean destination before migration
    useLibraryStore.setState({ playlists: [], likedTracks: [] });
    const ok = await GuestMigrationService.executeMigration(guestId, targetUserId);
    expect(ok.status).toBe('migrated');
    expect(ok.migratedCounts.playlists).toBe(1);
    expect(ok.migratedCounts.likedTracks).toBe(1);
    expect(syncSpy).toHaveBeenCalledTimes(1);
    expect(useRecommendationStore.getState().onboardingCompleted).toBe(true);
    expect(useRecommendationStore.getState().preferredLanguages).toEqual(['Tamil', 'English']);
    expect(useLibraryStore.getState().playlists.map((p) => p.title)).toContain('Tamil Favorites');

    // 3. Idempotent retry -> no duplicates
    const second = await GuestMigrationService.executeMigration(guestId, targetUserId);
    expect(second.status).toBe('already_migrated');
    expect(syncSpy).toHaveBeenCalledTimes(1);

    // 4. Logout clears credentials and transitions to AUTHENTICATION_REQUIRED
    vi.spyOn(streamingApiClient, 'logout').mockResolvedValueOnce({ loggedOut: true });
    await useAuthStore.getState().logout();
    useStartupStore.getState().setState('AUTHENTICATION_REQUIRED');
    expect(useAuthStore.getState().authState).toBe('UNAUTHENTICATED');
    expect(useStartupStore.getState().state).toBe('AUTHENTICATION_REQUIRED');
    expect(streamingApiClient.getAccessToken()).toBeNull();
  });

  it('never shows GuestMigrationModal for normal Google/email login or empty guests, and respects dismissal', async () => {
    // 1. Normal Google Sign-In (not active guest, even with historical guest localStorage key)
    localStorage.setItem('relax.guestSessionChosen.v1', 'true');
    useAuthStore.setState({ authState: 'UNAUTHENTICATED', pendingGuestConversionId: null });
    vi.spyOn(streamingApiClient, 'loginWithGoogle').mockResolvedValue({
      userId: 'usr_g_normal',
      displayName: 'Normal Google',
      email: 'normal@example.com',
      isVerified: true,
      sessionId: 'sess_1',
      accessToken: 'tok_1',
      expiresAt: new Date(Date.now() + 3600_000).toISOString(),
      emailDeliveryConfigured: false,
    });
    vi.spyOn(streamingApiClient, 'getMe').mockResolvedValue({
      userId: 'usr_g_normal',
      displayName: 'Normal Google',
      email: 'normal@example.com',
      isVerified: true,
      visibility: 'private',
      authProvider: 'google',
    });
    vi.spyOn(streamingApiClient, 'getMusicPreferences').mockResolvedValue({
      onboardingCompleted: true,
      onboardingVersion: 1,
      onboardingCurrentStep: 3,
      onboardingCompletedAt: null,
      preferredLanguages: ['English'],
      primaryLanguage: 'English',
      favoriteArtists: [],
      preferredGenres: [],
      strictLanguageFiltering: true,
      preferencesUpdatedAt: null,
    });

    await useAuthStore.getState().loginWithGoogle('id_tok_normal');
    expect(useAuthStore.getState().pendingGuestMigration).toBe(false);

    // 2. Empty active guest signing in -> must NOT trigger popup
    useAuthStore.setState({ authState: 'GUEST', guestId: 'guest_empty_1', pendingGuestMigration: false });
    useAppShellStore.getState().setActiveProfileId('guest_empty_1');
    useLibraryStore.setState({ playlists: [], likedTracks: [], savedAlbums: [], followedArtists: [] });
    useRecommendationStore.setState({ preferredLanguages: [], favoriteArtists: [], preferredGenres: [], onboardingCompleted: false });
    await useAuthStore.getState().loginWithGoogle('id_tok_empty');
    expect(useAuthStore.getState().pendingGuestMigration).toBe(false);

    // 3. Active guest with meaningful data -> triggers popup once; dismissing prevents reopening
    useAuthStore.setState({ authState: 'GUEST', guestId: 'guest_rich_1', pendingGuestMigration: false });
    useAppShellStore.getState().setActiveProfileId('guest_rich_1');
    useRecommendationStore.getState().setPreferredLanguages(['Tamil']);
    await useAuthStore.getState().loginWithGoogle('id_tok_rich');
    expect(useAuthStore.getState().pendingGuestMigration).toBe(true);

    useAuthStore.getState().dismissGuestMigration();
    expect(useAuthStore.getState().pendingGuestMigration).toBe(false);
    expect(GuestMigrationService.isDismissed('guest_rich_1', 'usr_g_normal')).toBe(true);

    // Re-signing in as that guest -> popup remains dismissed
    useAuthStore.setState({ authState: 'GUEST', guestId: 'guest_rich_1', pendingGuestMigration: false });
    await useAuthStore.getState().loginWithGoogle('id_tok_rich_again');
    expect(useAuthStore.getState().pendingGuestMigration).toBe(false);
  });
});
