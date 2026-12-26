import type { Track, UnifiedPlaylist } from '@relax/shared-types';
import { streamingApiClient } from '../store/useStreamingStore';
import { useAppShellStore } from '../store/useAppShellStore';
import { useLibraryStore } from '../store/useLibraryStore';
import { useLocalMusicStore } from '../store/useLocalMusicStore';
import { playbackController, usePlayerShellStore } from '../store/usePlayerShellStore';
import { useRecommendationStore } from '../store/useRecommendationStore';

export interface GuestMigrationSummary {
  guestId: string;
  playlistsCount: number;
  likedTracksCount: number;
  savedAlbumsCount: number;
  followedArtistsCount: number;
  listeningHistoryCount: number;
  searchHistoryCount: number;
  preferredLanguages: string[];
  favoriteArtists: string[];
  preferredGenres: string[];
  onboardingCompleted: boolean;
  localMusicCount: number;
  hasAnyData: boolean;
}

export interface GuestMigrationSnapshot {
  version: 1;
  guestId: string;
  createdAt: string;
  playlists: UnifiedPlaylist[];
  likedTracks: Track[];
  searchHistory: string[];
  preferredLanguages: string[];
  primaryLanguage: string | null;
  favoriteArtists: string[];
  preferredGenres: string[];
  onboardingCompleted: boolean;
  onboardingCurrentStep: number;
  strictLanguageFiltering: boolean;
  hiddenTrackIds: string[];
  blockedArtistNames: string[];
}

export interface MigrationResult {
  status: 'migrated' | 'already_migrated' | 'nothing_to_migrate' | 'failed';
  migratedCounts: {
    playlists: number;
    likedTracks: number;
    languages: number;
    artists: number;
    genres: number;
    searchHistory: number;
  };
  error?: string;
}

const SNAPSHOT_PREFIX = 'relax.guestMigration.snapshot.v1.';
const COMPLETED_PREFIX = 'relax.guestMigration.completed.v1.';
const DISMISSED_PREFIX = 'relax.guestMigration.dismissed.v1.';

function uniqueStrings(items: string[]): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const item of items) {
    const clean = item.trim();
    if (!clean) continue;
    const key = clean.toLowerCase();
    if (!seen.has(key)) {
      seen.add(key);
      out.push(clean);
    }
  }
  return out;
}

export const GuestMigrationService = {
  inspectGuestData(guestId: string): GuestMigrationSummary {
    const rec = useRecommendationStore.getState();
    const lib = useLibraryStore.getState();
    const shell = useAppShellStore.getState();
    const isGuestActive = shell.activeProfileId === guestId;
    const localCount = useLocalMusicStore.getState().tracks.length;
    const historyCount = isGuestActive ? playbackController.history.getEntries().length : 0;

    let preferredLanguages = isGuestActive ? rec.preferredLanguages : [];
    let favoriteArtists = isGuestActive ? rec.favoriteArtists : [];
    let preferredGenres = isGuestActive ? rec.preferredGenres : [];
    let onboardingCompleted = isGuestActive ? rec.onboardingCompleted : false;

    if (typeof localStorage !== 'undefined') {
      try {
        const rawPrefs = localStorage.getItem(`relax.preferences.v2.${guestId}`);
        if (rawPrefs) {
          const parsed = JSON.parse(rawPrefs) as {
            preferredLanguages?: string[];
            favoriteArtists?: string[];
            preferredGenres?: string[];
            onboardingCompleted?: boolean;
          };
          preferredLanguages = parsed.preferredLanguages ?? preferredLanguages;
          favoriteArtists = parsed.favoriteArtists ?? favoriteArtists;
          preferredGenres = parsed.preferredGenres ?? preferredGenres;
          onboardingCompleted = parsed.onboardingCompleted ?? onboardingCompleted;
        }
      } catch {
        // use in-memory values if active
      }
    }

    let searchHistory = isGuestActive ? shell.searchHistory : [];
    if (typeof localStorage !== 'undefined') {
      try {
        const rawSearch = localStorage.getItem(`relax.searchHistory.v1.${guestId}`);
        if (rawSearch) {
          searchHistory = JSON.parse(rawSearch) as string[];
        }
      } catch {
        // ignore
      }
    }

    const playlistsCount = isGuestActive ? lib.playlists.length : 0;
    const likedTracksCount = isGuestActive ? lib.likedTracks.length : 0;
    const savedAlbumsCount = isGuestActive ? lib.savedAlbums.length : 0;
    const followedArtistsCount = isGuestActive ? lib.followedArtists.length : 0;

    const hasAnyData =
      playlistsCount > 0 ||
      likedTracksCount > 0 ||
      savedAlbumsCount > 0 ||
      followedArtistsCount > 0 ||
      historyCount > 0 ||
      searchHistory.length > 0 ||
      preferredLanguages.length > 0 ||
      favoriteArtists.length > 0 ||
      preferredGenres.length > 0 ||
      onboardingCompleted;

    return {
      guestId,
      playlistsCount,
      likedTracksCount,
      savedAlbumsCount,
      followedArtistsCount,
      listeningHistoryCount: historyCount,
      searchHistoryCount: searchHistory.length,
      preferredLanguages,
      favoriteArtists,
      preferredGenres,
      onboardingCompleted,
      localMusicCount: localCount,
      hasAnyData,
    };
  },

  createDurableSnapshot(guestId: string): GuestMigrationSnapshot {
    const summary = this.inspectGuestData(guestId);
    const lib = useLibraryStore.getState();
    const rec = useRecommendationStore.getState();

    let searchHistory = useAppShellStore.getState().searchHistory;
    if (typeof localStorage !== 'undefined') {
      try {
        const rawSearch = localStorage.getItem(`relax.searchHistory.v1.${guestId}`);
        if (rawSearch) searchHistory = JSON.parse(rawSearch) as string[];
      } catch {
        // ignore
      }
    }

    const snapshot: GuestMigrationSnapshot = {
      version: 1,
      guestId,
      createdAt: new Date().toISOString(),
      playlists: lib.playlists,
      likedTracks: lib.likedTracks,
      searchHistory,
      preferredLanguages: summary.preferredLanguages,
      primaryLanguage: summary.preferredLanguages[0] ?? null,
      favoriteArtists: summary.favoriteArtists,
      preferredGenres: summary.preferredGenres,
      onboardingCompleted: summary.onboardingCompleted,
      onboardingCurrentStep: rec.onboardingCurrentStep,
      strictLanguageFiltering: rec.strictLanguageFiltering,
      hiddenTrackIds: rec.profile.dislikedTrackIds,
      blockedArtistNames: rec.profile.blockedArtistNames,
    };

    if (typeof localStorage !== 'undefined') {
      const existingRaw = localStorage.getItem(`${SNAPSHOT_PREFIX}${guestId}`);
      if (existingRaw) {
        try {
          const existing = JSON.parse(existingRaw) as GuestMigrationSnapshot;
          if (
            (existing.playlists.length > 0 || existing.likedTracks.length > 0) &&
            snapshot.playlists.length === 0 &&
            snapshot.likedTracks.length === 0
          ) {
            return existing;
          }
        } catch {
          // ignore corrupt snapshot
        }
      }
      localStorage.setItem(`${SNAPSHOT_PREFIX}${guestId}`, JSON.stringify(snapshot));
    }
    return snapshot;
  },

  isAlreadyMigrated(guestId: string, targetUserId: string): boolean {
    if (typeof localStorage === 'undefined') return false;
    return localStorage.getItem(`${COMPLETED_PREFIX}${guestId}.${targetUserId}`) === 'true';
  },

  isDismissed(guestId: string, targetUserId: string): boolean {
    if (typeof localStorage === 'undefined') return false;
    return localStorage.getItem(`${DISMISSED_PREFIX}${guestId}.${targetUserId}`) === 'true';
  },

  markDismissed(guestId: string, targetUserId: string): void {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(`${DISMISSED_PREFIX}${guestId}.${targetUserId}`, 'true');
    }
  },

  async executeMigration(
    guestId: string,
    targetUserId: string,
    options: { mergeWithExisting?: boolean; preferGuestPlayback?: boolean } = {},
  ): Promise<MigrationResult> {
    if (this.isAlreadyMigrated(guestId, targetUserId)) {
      return {
        status: 'already_migrated',
        migratedCounts: {
          playlists: 0,
          likedTracks: 0,
          languages: 0,
          artists: 0,
          genres: 0,
          searchHistory: 0,
        },
      };
    }

    const snapshot = this.createDurableSnapshot(guestId);
    const hasData =
      snapshot.playlists.length > 0 ||
      snapshot.likedTracks.length > 0 ||
      snapshot.preferredLanguages.length > 0 ||
      snapshot.favoriteArtists.length > 0 ||
      snapshot.preferredGenres.length > 0 ||
      snapshot.searchHistory.length > 0 ||
      snapshot.onboardingCompleted;

    if (!hasData) {
      return {
        status: 'nothing_to_migrate',
        migratedCounts: {
          playlists: 0,
          likedTracks: 0,
          languages: 0,
          artists: 0,
          genres: 0,
          searchHistory: 0,
        },
      };
    }

    try {
      // 1. Switch profile scope to destination account and load its existing preferences
      useAppShellStore.getState().setActiveProfileId(targetUserId);
      const recStore = useRecommendationStore.getState();
      await recStore.loadForProfile(targetUserId, true);
      const destRec = useRecommendationStore.getState();

      // 2. Merge music preferences & onboarding state without overwriting existing account data
      const mergedLanguages = uniqueStrings([
        ...(options.mergeWithExisting === false ? [] : destRec.preferredLanguages),
        ...snapshot.preferredLanguages,
      ]);
      const mergedArtists = uniqueStrings([
        ...destRec.favoriteArtists,
        ...snapshot.favoriteArtists,
      ]);
      const mergedGenres = uniqueStrings([
        ...destRec.preferredGenres,
        ...snapshot.preferredGenres,
      ]);
      const mergedOnboarding = destRec.onboardingCompleted || snapshot.onboardingCompleted;

      recStore.setPreferredLanguages(mergedLanguages);
      recStore.setStrictLanguageFiltering(destRec.strictLanguageFiltering);
      recStore.setFavoriteArtists(mergedArtists);
      recStore.setPreferredGenres(mergedGenres);
      if (mergedOnboarding) {
        recStore.completeOnboarding();
      }

      await streamingApiClient.updateMusicPreferences({
        onboardingCompleted: mergedOnboarding,
        onboardingCurrentStep: mergedOnboarding ? 3 : snapshot.onboardingCurrentStep,
        preferredLanguages: mergedLanguages,
        favoriteArtists: mergedArtists,
        preferredGenres: mergedGenres,
        strictLanguageFiltering: destRec.strictLanguageFiltering,
      });

      // 3. Merge search history without duplicates
      const shellStore = useAppShellStore.getState();
      for (const term of [...snapshot.searchHistory].reverse()) {
        shellStore.addSearchHistory(term);
      }

      // 4. Merge hidden tracks & blocked artists
      for (const tid of snapshot.hiddenTrackIds) {
        recStore.hideTrack(tid);
      }
      for (const artist of snapshot.blockedArtistNames) {
        recStore.hideArtist(artist);
      }

      // 5. Merge playlists & liked tracks idempotently into library + backend sync
      const libStore = useLibraryStore.getState();
      const existingTitles = new Set(libStore.playlists.map((p) => p.title.trim().toLowerCase()));
      const existingLikedIds = new Set(libStore.likedTracks.map((t) => t.id));
      let migratedPlaylists = 0;
      let migratedLikes = 0;

      const syncOps: Array<import('@relax/shared-types').SyncOperation> = [];

      for (const pl of snapshot.playlists) {
        if (!existingTitles.has(pl.title.trim().toLowerCase())) {
          const created = libStore.createPlaylist(pl.title, pl.description);
          for (const entry of pl.entries) {
            libStore.addTrackToPlaylist(created.id, entry.track);
          }
          migratedPlaylists++;
        }
        syncOps.push({
          operationId: `mig-pl-${guestId}-${pl.id}`,
          deviceId: 'web',
          entityType: 'playlist',
          entityId: pl.id,
          action: 'upsert',
          payload: {
            title: pl.title,
            description: pl.description ?? '',
            tracks: pl.entries.map((e) => e.track.id),
          },
          baseRevision: 0,
          clientTimestamp: Date.now(),
          status: 'pending',
          retryCount: 0,
        });
      }

      for (const tr of snapshot.likedTracks) {
        if (!existingLikedIds.has(tr.id)) {
          libStore.toggleLikeTrack(tr);
          migratedLikes++;
        }
        syncOps.push({
          operationId: `mig-like-${guestId}-${tr.id}`,
          deviceId: 'web',
          entityType: 'liked_track',
          entityId: tr.id,
          action: 'upsert',
          payload: { trackId: tr.id, title: tr.title },
          baseRevision: 0,
          clientTimestamp: Date.now(),
          status: 'pending',
          retryCount: 0,
        });
      }

      if (syncOps.length > 0) {
        await streamingApiClient.pushSyncOperations(syncOps);
      }

      // 6. Optionally preserve playback snapshot
      if (options.preferGuestPlayback) {
        usePlayerShellStore.getState().restoreForProfile(targetUserId);
      }

      // 7. Mark migration idempotently complete (while keeping snapshot backup)
      if (typeof localStorage !== 'undefined') {
        localStorage.setItem(`${COMPLETED_PREFIX}${guestId}.${targetUserId}`, 'true');
      }

      return {
        status: 'migrated',
        migratedCounts: {
          playlists: migratedPlaylists,
          likedTracks: migratedLikes,
          languages: snapshot.preferredLanguages.length,
          artists: snapshot.favoriteArtists.length,
          genres: snapshot.preferredGenres.length,
          searchHistory: snapshot.searchHistory.length,
        },
      };
    } catch (err) {
      return {
        status: 'failed',
        migratedCounts: {
          playlists: 0,
          likedTracks: 0,
          languages: 0,
          artists: 0,
          genres: 0,
          searchHistory: 0,
        },
        error: err instanceof Error ? err.message : 'Migration failed',
      };
    }
  },
};
