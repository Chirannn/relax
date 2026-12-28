import { create } from 'zustand';
import { toSharedTrack } from '@relax/local-music';
import {
  BehaviorAnalyzer,
  HybridRanker,
  MixAndRadioGenerator,
  createEmptyTasteProfile,
} from '@relax/recommendation-engine';
import type {
  DailyMixCollection,
  ExplorationMode,
  ListeningBehaviorEvent,
  RecommendationItem,
  Track,
  UserTasteProfile,
} from '@relax/shared-types';
import { useDiscoveryStore } from './useDiscoveryStore';
import { useLibraryStore } from './useLibraryStore';
import { useLocalMusicStore } from './useLocalMusicStore';
import { playbackController } from './usePlayerShellStore';
import { streamingApiClient } from './useStreamingStore';
import { catalogService } from '../services/catalogService';
import { isRelaxMusicSource, classifyTrackLanguage, filterTracksByLanguage } from '../services/languageClassifier';

const PROFILE_KEY = 'relax.recommendation.profile.v1';
const AUTOPLAY_KEY = 'relax.recommendation.autoplay.v1';
const PLAYED_TRACKS_KEY = 'relax.recommendation.playedTracks.v1';
const PREFS_KEY = 'relax.preferences.v2';
const CACHE_KEY = 'relax.recommendation.cache.v1';
const LEGACY_MIGRATED_KEY = 'relax.legacyMigrated.v1';
const RECOMMENDATION_CACHE_TTL_MS = 15 * 60 * 1000;

function getProfileStorageSuffix(): string {
  if (typeof localStorage === 'undefined') return 'guest';
  return localStorage.getItem('relax.activeProfileId.v1') || 'guest';
}

interface UserMusicPreferences {
  preferredLanguages: string[];
  favoriteArtists: string[];
  preferredGenres: string[];
  strictLanguageFiltering: boolean;
  onboardingCompleted: boolean;
  onboardingCurrentStep: 1 | 2 | 3;
}

const DEFAULT_MUSIC_PREFS: UserMusicPreferences = {
  preferredLanguages: [],
  favoriteArtists: [],
  preferredGenres: [],
  strictLanguageFiltering: true,
  onboardingCompleted: false,
  onboardingCurrentStep: 1,
};

function loadMusicPrefs(profileId = getProfileStorageSuffix()): UserMusicPreferences {
  if (typeof localStorage === 'undefined') return DEFAULT_MUSIC_PREFS;
  try {
    const scopedRaw = localStorage.getItem(`${PREFS_KEY}.${profileId}`);
    if (scopedRaw) {
      return { ...DEFAULT_MUSIC_PREFS, ...(JSON.parse(scopedRaw) as Partial<UserMusicPreferences>) };
    }
    if (localStorage.getItem(LEGACY_MIGRATED_KEY) !== 'true') {
      const legacyRaw = localStorage.getItem(PREFS_KEY);
      if (legacyRaw) {
        localStorage.setItem(LEGACY_MIGRATED_KEY, 'true');
        const parsed = JSON.parse(legacyRaw) as Partial<UserMusicPreferences>;
        const merged: UserMusicPreferences = { ...DEFAULT_MUSIC_PREFS, ...parsed };
        if (!merged.onboardingCompleted && merged.preferredLanguages.length > 0) {
          merged.onboardingCompleted = true;
        }
        localStorage.setItem(`${PREFS_KEY}.${profileId}`, JSON.stringify(merged));
        return merged;
      }
    }
    return DEFAULT_MUSIC_PREFS;
  } catch {
    return DEFAULT_MUSIC_PREFS;
  }
}

function saveMusicPrefs(prefs: UserMusicPreferences, profileId = getProfileStorageSuffix()): void {
  if (typeof localStorage === 'undefined') return;
  try {
    localStorage.setItem(`${PREFS_KEY}.${profileId}`, JSON.stringify(prefs));
  } catch {
    // ignore storage quota errors
  }
}

const behaviorAnalyzer = new BehaviorAnalyzer();
const hybridRanker = new HybridRanker();
const mixGenerator = new MixAndRadioGenerator();

function loadPlayedTracks(profileId = getProfileStorageSuffix()): Track[] {
  if (typeof localStorage === 'undefined') return [];
  try {
    const raw = localStorage.getItem(`${PLAYED_TRACKS_KEY}.${profileId}`);
    return raw ? (JSON.parse(raw) as Track[]) : [];
  } catch {
    return [];
  }
}

function savePlayedTracks(tracks: Track[], profileId = getProfileStorageSuffix()): void {
  if (typeof localStorage === 'undefined') return;
  try {
    localStorage.setItem(`${PLAYED_TRACKS_KEY}.${profileId}`, JSON.stringify(tracks.slice(0, 60)));
  } catch {
    // ignore storage quota errors
  }
}

function loadProfile(profileId = getProfileStorageSuffix()): UserTasteProfile {
  if (typeof localStorage === 'undefined') return createEmptyTasteProfile();
  try {
    const raw = localStorage.getItem(`${PROFILE_KEY}.${profileId}`);
    return raw
      ? { ...createEmptyTasteProfile(), ...(JSON.parse(raw) as Partial<UserTasteProfile>) }
      : createEmptyTasteProfile();
  } catch {
    return createEmptyTasteProfile();
  }
}

function saveProfile(profile: UserTasteProfile, profileId = getProfileStorageSuffix()): void {
  if (typeof localStorage === 'undefined') return;
  try {
    localStorage.setItem(`${PROFILE_KEY}.${profileId}`, JSON.stringify(profile));
  } catch {
    // ignore storage quota errors
  }
}

function loadAutoplay(profileId = getProfileStorageSuffix()): boolean {
  if (typeof localStorage === 'undefined') return true;
  return localStorage.getItem(`${AUTOPLAY_KEY}.${profileId}`) !== 'false';
}

function saveAutoplay(enabled: boolean, profileId = getProfileStorageSuffix()): void {
  if (typeof localStorage === 'undefined') return;
  try {
    localStorage.setItem(`${AUTOPLAY_KEY}.${profileId}`, String(enabled));
  } catch {
    // ignore storage quota errors
  }
}

function loadCachedRecommendations(profileId: string): Track[] | null {
  if (typeof localStorage === 'undefined') return null;
  try {
    const raw = localStorage.getItem(`${CACHE_KEY}.${profileId}`);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as { tracks: Track[]; cachedAt: number };
    if (!Array.isArray(parsed.tracks) || Date.now() - parsed.cachedAt > RECOMMENDATION_CACHE_TTL_MS) {
      return null;
    }
    const permitted = parsed.tracks.filter(isRelaxMusicSource);
    return permitted.length ? permitted : null;
  } catch {
    return null;
  }
}

function saveCachedRecommendations(profileId: string, tracks: Track[]): void {
  if (typeof localStorage === 'undefined') return;
  try {
    localStorage.setItem(`${CACHE_KEY}.${profileId}`, JSON.stringify({ tracks, cachedAt: Date.now() }));
  } catch {
    // ignore storage quota errors
  }
}

interface RecommendationState {
  profile: UserTasteProfile;
  playedTracks: Track[];
  autoplayEnabled: boolean;
  preferredLanguages: string[];
  favoriteArtists: string[];
  preferredGenres: string[];
  strictLanguageFiltering: boolean;
  onboardingCompleted: boolean;
  onboardingCurrentStep: 1 | 2 | 3;
  activeProfileId: string;
  personalizedTracks: Track[];
  personalizedLoading: boolean;
  dailyMixes: DailyMixCollection[];
  weeklyDiscovery: RecommendationItem[];
  madeForYou: RecommendationItem[];

  recordEvent: (event: ListeningBehaviorEvent) => void;
  recordTrackPlay: (track: Track) => void;
  refreshRecommendations: () => void;
  fetchPersonalizedForPreferences: () => Promise<void>;
  loadForProfile: (profileId: string, isAuthenticated: boolean) => Promise<void>;
  getSimilarTracks: (seed: Track, limit?: number) => Track[];
  setPersonalizationEnabled: (enabled: boolean) => void;
  setExplorationMode: (mode: ExplorationMode) => void;
  setAutoplayEnabled: (enabled: boolean) => void;
  setPreferredLanguages: (languages: string[]) => void;
  setFavoriteArtists: (artists: string[]) => void;
  setPreferredGenres: (genres: string[]) => void;
  setStrictLanguageFiltering: (strict: boolean) => void;
  setOnboardingStep: (step: 1 | 2 | 3) => void;
  completeOnboarding: () => void;
  resetMusicPreferences: () => void;
  hideTrack: (trackId: string) => void;
  hideArtist: (artistName: string) => void;
  resetTasteProfile: () => void;
  triggerAutoplayIfNeeded: () => void;
}

const initialPrefs = loadMusicPrefs();
let profileEpoch = 0;

export const useRecommendationStore = create<RecommendationState>((set, get) => ({
  profile: loadProfile(),
  playedTracks: loadPlayedTracks(),
  autoplayEnabled: loadAutoplay(),
  preferredLanguages: initialPrefs.preferredLanguages,
  favoriteArtists: initialPrefs.favoriteArtists,
  preferredGenres: initialPrefs.preferredGenres,
  strictLanguageFiltering: initialPrefs.strictLanguageFiltering,
  onboardingCompleted: initialPrefs.onboardingCompleted,
  onboardingCurrentStep: initialPrefs.onboardingCurrentStep,
  activeProfileId: getProfileStorageSuffix(),
  personalizedTracks: [],
  personalizedLoading: false,
  dailyMixes: [],
  weeklyDiscovery: [],
  madeForYou: [],

  recordTrackPlay: (track) => {
    const profileId = get().activeProfileId;
    const existing = get().playedTracks.filter((t) => t.id !== track.id);
    const updatedPlayed = [track, ...existing].slice(0, 60);
    savePlayedTracks(updatedPlayed, profileId);
    set({ playedTracks: updatedPlayed });
    get().recordEvent({
      eventId: `ev-play-${track.id}-${Date.now()}`,
      trackId: track.id,
      artistNames: track.artists.map((a) => a.name),
      genres: track.genre ? [track.genre] : [],
      sourceType: track.sourceType,
      eventType: 'TRACK_COMPLETED',
      listenedMs: Math.max(30000, track.durationMs || 180000),
      durationMs: track.durationMs || 180000,
      timestamp: Date.now(),
    });
    get().refreshRecommendations();
  },

  recordEvent: (event) => {
    const next = behaviorAnalyzer.applyEvent(get().profile, event);
    saveProfile(next, get().activeProfileId);
    set({ profile: next });
    // Sync to backend when online; ignore offline failures
    void streamingApiClient.postBehaviorEvent({
      eventId: event.eventId,
      trackId: event.trackId,
      artistNames: event.artistNames,
      genres: event.genres,
      language: event.language,
      eventType: event.eventType,
      listenedMs: event.listenedMs,
      durationMs: event.durationMs,
      isErrorInterruption: event.isErrorInterruption,
    }).catch(() => undefined);
  },

  refreshRecommendations: () => {
    const localPool = useLocalMusicStore.getState().tracks.map((t) => toSharedTrack(t));
    const likedPool = useLibraryStore.getState().likedTracks;
    const playedPool = get().playedTracks;
    const {
      profile,
      preferredLanguages,
      favoriteArtists,
      preferredGenres,
      strictLanguageFiltering,
    } = get();

    const hasUserSignals =
      likedPool.length > 0 ||
      playedPool.length > 0 ||
      localPool.length > 0 ||
      preferredLanguages.length > 0 ||
      favoriteArtists.length > 0 ||
      preferredGenres.length > 0 ||
      Object.keys(profile.artistAffinities).length > 0 ||
      Object.keys(profile.genreAffinities).length > 0;

    if (!profile.personalizationEnabled || !hasUserSignals) {
      set({ dailyMixes: [], weeklyDiscovery: [], madeForYou: [] });
      return;
    }

    const affinityArtists = new Set([
      ...Object.keys(profile.artistAffinities).map((a) => a.toLowerCase()),
      ...favoriteArtists.map((a) => a.toLowerCase()),
    ]);
    const affinityGenres = new Set([
      ...Object.keys(profile.genreAffinities).map((g) => g.toLowerCase()),
      ...preferredGenres.map((g) => g.toLowerCase()),
    ]);
    const discoveryPool = useDiscoveryStore
      .getState()
      .homeSections.flatMap((s) => s.tracks)
      .filter((t) => {
        const artistMatch = t.artists.some((a) => affinityArtists.has(a.name.toLowerCase()));
        const genreMatch = Boolean(t.genre && affinityGenres.has(t.genre.toLowerCase()));
        const langMatch =
          preferredLanguages.length > 0 &&
          preferredLanguages.some(
            (l) => l.toLowerCase() === (classifyTrackLanguage(t).language ?? '').toLowerCase(),
          );
        return artistMatch || genreMatch || langMatch;
      });

    const poolMap = new Map<string, Track>();
    for (const t of [...get().personalizedTracks, ...likedPool, ...playedPool, ...localPool, ...discoveryPool]) {
      if (!poolMap.has(t.id)) poolMap.set(t.id, t);
    }
    const rawPool = Array.from(poolMap.values());
    // Apply strict language filtering and unwanted-provider removal BEFORE ranking
    const pool = filterTracksByLanguage(
      rawPool.filter(isRelaxMusicSource),
      preferredLanguages,
      strictLanguageFiltering,
      profile.dislikedTrackIds,
      profile.blockedArtistNames,
    );
    if (pool.length === 0) {
      set({ dailyMixes: [], weeklyDiscovery: [], madeForYou: [] });
      return;
    }

    const recentIds = new Set(playbackController.history.getEntries().map((e) => e.track.id));
    const favArtistSet = new Set(favoriteArtists.map((a) => a.toLowerCase()));
    const prefGenreSet = new Set(preferredGenres.map((g) => g.toLowerCase()));
    const primaryLang = preferredLanguages[0]?.toLowerCase() ?? '';
    const secondaryLangs = new Set(preferredLanguages.slice(1).map((l) => l.toLowerCase()));

    // Weight priority: 35% language, 25% favorite artist, 20% listening preference, 10% genre, 10% new release
    const applyPriorityWeights = (items: RecommendationItem[]): RecommendationItem[] =>
      items
        .map((item) => {
          const lang = (classifyTrackLanguage(item.track).language ?? '').toLowerCase();
          const langScore = lang && lang === primaryLang ? 1 : secondaryLangs.has(lang) ? 0.75 : 0;
          const artistScore = item.track.artists.some((a) => favArtistSet.has(a.name.toLowerCase())) ? 1 : 0;
          const genreScore = item.track.genre && prefGenreSet.has(item.track.genre.toLowerCase()) ? 1 : 0;
          const listeningScore = Math.min(1, Math.max(0, item.score));
          const newReleaseScore = item.track.album?.releaseDate ? 0.5 : 0;
          const weighted =
            0.35 * langScore +
            0.25 * artistScore +
            0.20 * listeningScore +
            0.10 * genreScore +
            0.10 * newReleaseScore;
          return { ...item, score: Number(weighted.toFixed(4)) };
        })
        .sort((a, b) => b.score - a.score);

    const madeForYou = applyPriorityWeights(
      hybridRanker.rankCandidates(pool, profile, {
        limit: 12,
        recentTrackIds: recentIds,
      }),
    );

    const weeklyDiscovery = applyPriorityWeights(
      hybridRanker.rankCandidates(
        pool.filter((t) => !recentIds.has(t.id)),
        { ...profile, explorationMode: 'discover_new' },
        { limit: 12, recentTrackIds: recentIds },
      ),
    );

    const dailyMixes = mixGenerator.generateDailyMixes(
      pool,
      profile,
      recentIds,
      localPool.length > 0,
      {
        preferredLanguages: get().preferredLanguages,
        favoriteArtists: get().favoriteArtists,
        preferredGenres: get().preferredGenres,
        strictLanguageFiltering: get().strictLanguageFiltering,
        targetSize: 50,
        requireBackgroundCapable: false,
      },
    );

    set({ madeForYou, weeklyDiscovery, dailyMixes });
  },

  getSimilarTracks: (seed, limit = 10) => {
    const localPool = useLocalMusicStore.getState().tracks.map((t) => toSharedTrack(t));
    const discoveryPool = useDiscoveryStore
      .getState()
      .homeSections.flatMap((s) => s.tracks);
    const pool = [...localPool, ...discoveryPool].filter(isRelaxMusicSource);
    return mixGenerator.generateSimilarTracks(seed, pool, get().profile, limit);
  },

  setPersonalizationEnabled: (enabled) => {
    const next = { ...get().profile, personalizationEnabled: enabled, updatedAt: Date.now() };
    saveProfile(next, get().activeProfileId);
    set({ profile: next });
    get().refreshRecommendations();
  },

  setExplorationMode: (mode) => {
    const next = { ...get().profile, explorationMode: mode, updatedAt: Date.now() };
    saveProfile(next, get().activeProfileId);
    set({ profile: next });
    get().refreshRecommendations();
  },

  setAutoplayEnabled: (enabled) => {
    saveAutoplay(enabled, get().activeProfileId);
    set({ autoplayEnabled: enabled });
  },

  setPreferredLanguages: (preferredLanguages) => {
    const profileId = get().activeProfileId;
    const next: UserMusicPreferences = {
      preferredLanguages,
      favoriteArtists: get().favoriteArtists,
      preferredGenres: get().preferredGenres,
      strictLanguageFiltering: get().strictLanguageFiltering,
      onboardingCompleted: get().onboardingCompleted,
      onboardingCurrentStep: get().onboardingCurrentStep,
    };
    saveMusicPrefs(next, profileId);
    set({ preferredLanguages });
    get().refreshRecommendations();
    if (!profileId.startsWith('guest')) {
      void streamingApiClient.updateMusicPreferences({ preferredLanguages }).catch(() => undefined);
    }
  },

  setFavoriteArtists: (favoriteArtists) => {
    const profileId = get().activeProfileId;
    const next: UserMusicPreferences = {
      preferredLanguages: get().preferredLanguages,
      favoriteArtists,
      preferredGenres: get().preferredGenres,
      strictLanguageFiltering: get().strictLanguageFiltering,
      onboardingCompleted: get().onboardingCompleted,
      onboardingCurrentStep: get().onboardingCurrentStep,
    };
    saveMusicPrefs(next, profileId);
    set({ favoriteArtists });
    get().refreshRecommendations();
    if (!profileId.startsWith('guest')) {
      void streamingApiClient.updateMusicPreferences({ favoriteArtists }).catch(() => undefined);
    }
  },

  setPreferredGenres: (preferredGenres) => {
    const profileId = get().activeProfileId;
    const next: UserMusicPreferences = {
      preferredLanguages: get().preferredLanguages,
      favoriteArtists: get().favoriteArtists,
      preferredGenres,
      strictLanguageFiltering: get().strictLanguageFiltering,
      onboardingCompleted: get().onboardingCompleted,
      onboardingCurrentStep: get().onboardingCurrentStep,
    };
    saveMusicPrefs(next, profileId);
    set({ preferredGenres });
    get().refreshRecommendations();
    if (!profileId.startsWith('guest')) {
      void streamingApiClient.updateMusicPreferences({ preferredGenres }).catch(() => undefined);
    }
  },

  setStrictLanguageFiltering: (strictLanguageFiltering) => {
    const profileId = get().activeProfileId;
    const next: UserMusicPreferences = {
      preferredLanguages: get().preferredLanguages,
      favoriteArtists: get().favoriteArtists,
      preferredGenres: get().preferredGenres,
      strictLanguageFiltering,
      onboardingCompleted: get().onboardingCompleted,
      onboardingCurrentStep: get().onboardingCurrentStep,
    };
    saveMusicPrefs(next, profileId);
    set({ strictLanguageFiltering });
    get().refreshRecommendations();
    if (!profileId.startsWith('guest')) {
      void streamingApiClient.updateMusicPreferences({ strictLanguageFiltering }).catch(() => undefined);
    }
  },

  setOnboardingStep: (onboardingCurrentStep) => {
    const profileId = get().activeProfileId;
    const next: UserMusicPreferences = {
      preferredLanguages: get().preferredLanguages,
      favoriteArtists: get().favoriteArtists,
      preferredGenres: get().preferredGenres,
      strictLanguageFiltering: get().strictLanguageFiltering,
      onboardingCompleted: get().onboardingCompleted,
      onboardingCurrentStep,
    };
    saveMusicPrefs(next, profileId);
    set({ onboardingCurrentStep });
    if (!profileId.startsWith('guest')) {
      void streamingApiClient.updateMusicPreferences({ onboardingCurrentStep }).catch(() => undefined);
    }
  },

  completeOnboarding: () => {
    const profileId = get().activeProfileId;
    const next: UserMusicPreferences = {
      preferredLanguages: get().preferredLanguages,
      favoriteArtists: get().favoriteArtists,
      preferredGenres: get().preferredGenres,
      strictLanguageFiltering: get().strictLanguageFiltering,
      onboardingCompleted: true,
      onboardingCurrentStep: 3,
    };
    saveMusicPrefs(next, profileId);
    set({ onboardingCompleted: true, onboardingCurrentStep: 3 });
    get().refreshRecommendations();
    if (!profileId.startsWith('guest')) {
      void streamingApiClient.updateMusicPreferences({
        onboardingCompleted: true,
        onboardingCurrentStep: 3,
        preferredLanguages: next.preferredLanguages,
        favoriteArtists: next.favoriteArtists,
        preferredGenres: next.preferredGenres,
        strictLanguageFiltering: next.strictLanguageFiltering,
      }).catch(() => undefined);
    }
    void get().fetchPersonalizedForPreferences();
  },

  resetMusicPreferences: () => {
    const profileId = get().activeProfileId;
    const reset: UserMusicPreferences = { ...DEFAULT_MUSIC_PREFS };
    saveMusicPrefs(reset, profileId);
    set({
      ...reset,
      personalizedTracks: [],
    });
    get().refreshRecommendations();
    if (!profileId.startsWith('guest')) {
      void streamingApiClient.updateMusicPreferences({
        onboardingCompleted: false,
        onboardingCurrentStep: 1,
        preferredLanguages: [],
        favoriteArtists: [],
        preferredGenres: [],
        strictLanguageFiltering: true,
      }).catch(() => undefined);
    }
  },

  loadForProfile: async (profileId, isAuthenticated) => {
    const epoch = ++profileEpoch;
    const localPrefs = loadMusicPrefs(profileId);
    const scopedProfile = loadProfile(profileId);
    const scopedPlayed = loadPlayedTracks(profileId);
    const scopedAutoplay = loadAutoplay(profileId);
    const scopedCached = loadCachedRecommendations(profileId) ?? [];

    set({
      activeProfileId: profileId,
      profile: scopedProfile,
      playedTracks: scopedPlayed,
      autoplayEnabled: scopedAutoplay,
      preferredLanguages: localPrefs.preferredLanguages,
      favoriteArtists: localPrefs.favoriteArtists,
      preferredGenres: localPrefs.preferredGenres,
      strictLanguageFiltering: localPrefs.strictLanguageFiltering,
      onboardingCompleted: localPrefs.onboardingCompleted,
      onboardingCurrentStep: localPrefs.onboardingCurrentStep,
      personalizedTracks: scopedCached,
    });

    if (isAuthenticated) {
      try {
        const remote = await streamingApiClient.getMusicPreferences();
        if (epoch !== profileEpoch) return;
        const merged: UserMusicPreferences = {
          preferredLanguages:
            remote.preferredLanguages.length > 0 ? remote.preferredLanguages : localPrefs.preferredLanguages,
          favoriteArtists:
            remote.favoriteArtists.length > 0 ? remote.favoriteArtists : localPrefs.favoriteArtists,
          preferredGenres:
            remote.preferredGenres.length > 0 ? remote.preferredGenres : localPrefs.preferredGenres,
          strictLanguageFiltering: remote.strictLanguageFiltering,
          onboardingCompleted: remote.onboardingCompleted || localPrefs.onboardingCompleted,
          onboardingCurrentStep: (remote.onboardingCurrentStep as 1 | 2 | 3) || localPrefs.onboardingCurrentStep,
        };
        saveMusicPrefs(merged, profileId);
        set({
          preferredLanguages: merged.preferredLanguages,
          favoriteArtists: merged.favoriteArtists,
          preferredGenres: merged.preferredGenres,
          strictLanguageFiltering: merged.strictLanguageFiltering,
          onboardingCompleted: merged.onboardingCompleted,
          onboardingCurrentStep: merged.onboardingCurrentStep,
        });
      } catch {
        // Offline or backend unavailable: preserve local preferences
      }
    }
    if (epoch === profileEpoch) {
      get().refreshRecommendations();
    }
  },

  fetchPersonalizedForPreferences: async () => {
    const epoch = profileEpoch;
    const {
      activeProfileId,
      preferredLanguages,
      favoriteArtists,
      preferredGenres,
      strictLanguageFiltering,
      profile,
    } = get();
    if (preferredLanguages.length === 0 && favoriteArtists.length === 0 && preferredGenres.length === 0) {
      return;
    }
    const cached = loadCachedRecommendations(activeProfileId);
    if (cached && cached.length > 0 && get().personalizedTracks.length === 0) {
      set({ personalizedTracks: cached });
      get().refreshRecommendations();
      return;
    }
    set({ personalizedLoading: true });
    try {
      const queries: string[] = [];
      const primaryLang = preferredLanguages[0] ?? '';
      for (const artist of favoriteArtists.slice(0, 3)) {
        queries.push(primaryLang ? `${artist} ${primaryLang} song` : `${artist} official audio`);
      }
      for (const lang of preferredLanguages.slice(0, 2)) {
        queries.push(`${lang} latest music songs`);
      }
      if (queries.length === 0 && preferredGenres.length > 0) {
        queries.push(`${preferredGenres[0]} music`);
      }

      const controller = new AbortController();
      const responses = await Promise.allSettled(
        queries.slice(0, 4).map((q) => catalogService.search(q, controller.signal, 'online')),
      );
      if (epoch !== profileEpoch) return;

      const collected: Track[] = [];
      const seen = new Set<string>();
      for (const res of responses) {
        if (res.status !== 'fulfilled') continue;
        for (const t of res.value.results.tracks) {
          if (!seen.has(t.id)) {
            seen.add(t.id);
            collected.push(t);
          }
        }
      }

      const filtered = filterTracksByLanguage(
        collected,
        preferredLanguages,
        strictLanguageFiltering,
        profile.dislikedTrackIds,
        profile.blockedArtistNames,
      );
      const sliced = filtered.slice(0, 18);
      saveCachedRecommendations(activeProfileId, sliced);
      set({ personalizedTracks: sliced, personalizedLoading: false });
      get().refreshRecommendations();
    } catch {
      if (epoch === profileEpoch) {
        set({ personalizedLoading: false });
      }
    }
  },

  hideTrack: (trackId) => {
    const p = get().profile;
    if (p.dislikedTrackIds.includes(trackId)) return;
    const next = {
      ...p,
      dislikedTrackIds: [...p.dislikedTrackIds, trackId],
      updatedAt: Date.now(),
    };
    saveProfile(next, get().activeProfileId);
    set({ profile: next });
    get().refreshRecommendations();
  },

  hideArtist: (artistName) => {
    const p = get().profile;
    if (p.blockedArtistNames.includes(artistName)) return;
    const next = {
      ...p,
      blockedArtistNames: [...p.blockedArtistNames, artistName],
      updatedAt: Date.now(),
    };
    saveProfile(next, get().activeProfileId);
    set({ profile: next });
    get().refreshRecommendations();
  },

  resetTasteProfile: () => {
    const profileId = get().activeProfileId;
    const empty = createEmptyTasteProfile();
    saveProfile(empty, profileId);
    savePlayedTracks([], profileId);
    set({ profile: empty, playedTracks: [] });
    get().refreshRecommendations();
    void streamingApiClient.resetTasteProfile().catch(() => undefined);
  },

  triggerAutoplayIfNeeded: () => {
    const state = playbackController.getState();
    if (!get().autoplayEnabled || state.repeatMode !== 'off' || state.status !== 'ended') {
      return;
    }
    const upcoming = playbackController.queue.getUpcoming();
    if (upcoming.length > 0 || !state.currentTrack) return;

    const similar = get().getSimilarTracks(state.currentTrack, 3);
    if (similar.length > 0) {
      for (const t of similar) {
        playbackController.enqueue(t);
      }
      void playbackController.playTrack(similar[0]);
    }
  },
}));

playbackController.events.on('PLAYBACK_ENDED', ({ track }) => {
  useRecommendationStore.getState().recordEvent({
    eventId: `ev-end-${track.id}-${Date.now()}`,
    trackId: track.id,
    artistNames: track.artists.map((a) => a.name),
    genres: track.genre ? [track.genre] : [],
    sourceType: track.sourceType,
    eventType: 'TRACK_COMPLETED',
    listenedMs: track.durationMs,
    durationMs: track.durationMs,
    timestamp: Date.now(),
  });
  useRecommendationStore.getState().triggerAutoplayIfNeeded();
});
