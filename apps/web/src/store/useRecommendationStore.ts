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

const PROFILE_KEY = 'relax.recommendation.profile.v1';
const AUTOPLAY_KEY = 'relax.recommendation.autoplay.v1';
const PLAYED_TRACKS_KEY = 'relax.recommendation.playedTracks.v1';

const behaviorAnalyzer = new BehaviorAnalyzer();
const hybridRanker = new HybridRanker();
const mixGenerator = new MixAndRadioGenerator();

function loadPlayedTracks(): Track[] {
  if (typeof localStorage === 'undefined') return [];
  try {
    const raw = localStorage.getItem(PLAYED_TRACKS_KEY);
    return raw ? (JSON.parse(raw) as Track[]) : [];
  } catch {
    return [];
  }
}

function savePlayedTracks(tracks: Track[]): void {
  if (typeof localStorage === 'undefined') return;
  try {
    localStorage.setItem(PLAYED_TRACKS_KEY, JSON.stringify(tracks.slice(0, 60)));
  } catch {
    // ignore storage quota errors
  }
}

function loadProfile(): UserTasteProfile {
  if (typeof localStorage === 'undefined') return createEmptyTasteProfile();
  try {
    const raw = localStorage.getItem(PROFILE_KEY);
    return raw ? { ...createEmptyTasteProfile(), ...(JSON.parse(raw) as Partial<UserTasteProfile>) } : createEmptyTasteProfile();
  } catch {
    return createEmptyTasteProfile();
  }
}

function saveProfile(profile: UserTasteProfile): void {
  if (typeof localStorage === 'undefined') return;
  try {
    localStorage.setItem(PROFILE_KEY, JSON.stringify(profile));
  } catch {
    // ignore storage quota errors
  }
}

function loadAutoplay(): boolean {
  if (typeof localStorage === 'undefined') return true;
  return localStorage.getItem(AUTOPLAY_KEY) !== 'false';
}

interface RecommendationState {
  profile: UserTasteProfile;
  playedTracks: Track[];
  autoplayEnabled: boolean;
  dailyMixes: DailyMixCollection[];
  weeklyDiscovery: RecommendationItem[];
  madeForYou: RecommendationItem[];

  recordEvent: (event: ListeningBehaviorEvent) => void;
  recordTrackPlay: (track: Track) => void;
  refreshRecommendations: () => void;
  getSimilarTracks: (seed: Track, limit?: number) => Track[];
  setPersonalizationEnabled: (enabled: boolean) => void;
  setExplorationMode: (mode: ExplorationMode) => void;
  setAutoplayEnabled: (enabled: boolean) => void;
  hideTrack: (trackId: string) => void;
  hideArtist: (artistName: string) => void;
  resetTasteProfile: () => void;
  triggerAutoplayIfNeeded: () => void;
}

export const useRecommendationStore = create<RecommendationState>((set, get) => ({
  profile: loadProfile(),
  playedTracks: loadPlayedTracks(),
  autoplayEnabled: loadAutoplay(),
  dailyMixes: [],
  weeklyDiscovery: [],
  madeForYou: [],

  recordTrackPlay: (track) => {
    const existing = get().playedTracks.filter((t) => t.id !== track.id);
    const updatedPlayed = [track, ...existing].slice(0, 60);
    savePlayedTracks(updatedPlayed);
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
    saveProfile(next);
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
    const profile = get().profile;

    const hasUserSignals =
      likedPool.length > 0 ||
      playedPool.length > 0 ||
      localPool.length > 0 ||
      Object.keys(profile.artistAffinities).length > 0 ||
      Object.keys(profile.genreAffinities).length > 0;

    if (!profile.personalizationEnabled || !hasUserSignals) {
      set({ dailyMixes: [], weeklyDiscovery: [], madeForYou: [] });
      return;
    }

    const affinityArtists = new Set(
      Object.keys(profile.artistAffinities).map((a) => a.toLowerCase()),
    );
    const affinityGenres = new Set(
      Object.keys(profile.genreAffinities).map((g) => g.toLowerCase()),
    );
    const discoveryPool = useDiscoveryStore
      .getState()
      .homeSections.flatMap((s) => s.tracks)
      .filter((t) => {
        const artistMatch = t.artists.some((a) => affinityArtists.has(a.name.toLowerCase()));
        const genreMatch = Boolean(t.genre && affinityGenres.has(t.genre.toLowerCase()));
        return artistMatch || genreMatch;
      });

    const poolMap = new Map<string, Track>();
    for (const t of [...likedPool, ...playedPool, ...localPool, ...discoveryPool]) {
      if (!poolMap.has(t.id)) poolMap.set(t.id, t);
    }
    const pool = Array.from(poolMap.values());
    if (pool.length === 0) {
      set({ dailyMixes: [], weeklyDiscovery: [], madeForYou: [] });
      return;
    }

    const recentIds = new Set(playbackController.history.getEntries().map((e) => e.track.id));

    const madeForYou = hybridRanker.rankCandidates(pool, profile, {
      limit: 12,
      recentTrackIds: recentIds,
    });

    const weeklyDiscovery = hybridRanker.rankCandidates(
      pool.filter((t) => !recentIds.has(t.id)),
      { ...profile, explorationMode: 'discover_new' },
      { limit: 12, recentTrackIds: recentIds },
    );

    const dailyMixes = mixGenerator.generateDailyMixes(
      pool,
      profile,
      recentIds,
      localPool.length > 0,
    );

    set({ madeForYou, weeklyDiscovery, dailyMixes });
  },

  getSimilarTracks: (seed, limit = 10) => {
    const localPool = useLocalMusicStore.getState().tracks.map((t) => toSharedTrack(t));
    const discoveryPool = useDiscoveryStore
      .getState()
      .homeSections.flatMap((s) => s.tracks);
    const pool = [...localPool, ...discoveryPool];
    return mixGenerator.generateSimilarTracks(seed, pool, get().profile, limit);
  },

  setPersonalizationEnabled: (enabled) => {
    const next = { ...get().profile, personalizationEnabled: enabled, updatedAt: Date.now() };
    saveProfile(next);
    set({ profile: next });
    get().refreshRecommendations();
  },

  setExplorationMode: (mode) => {
    const next = { ...get().profile, explorationMode: mode, updatedAt: Date.now() };
    saveProfile(next);
    set({ profile: next });
    get().refreshRecommendations();
  },

  setAutoplayEnabled: (enabled) => {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(AUTOPLAY_KEY, String(enabled));
    }
    set({ autoplayEnabled: enabled });
  },

  hideTrack: (trackId) => {
    const p = get().profile;
    if (p.dislikedTrackIds.includes(trackId)) return;
    const next = {
      ...p,
      dislikedTrackIds: [...p.dislikedTrackIds, trackId],
      updatedAt: Date.now(),
    };
    saveProfile(next);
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
    saveProfile(next);
    set({ profile: next });
    get().refreshRecommendations();
  },

  resetTasteProfile: () => {
    const empty = createEmptyTasteProfile();
    saveProfile(empty);
    savePlayedTracks([]);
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
