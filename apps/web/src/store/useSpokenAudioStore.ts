import { create } from 'zustand';
import type {
  AudiobookItem,
  PodcastEpisode,
  PodcastShow,
  SleepTimerState,
  SpokenAudioBookmark,
  SpokenAudioProgress,
  Track,
} from '@relax/shared-types';
import {
  ChapterManager,
  ProgressAndBookmarkManager,
  SleepTimerManager,
} from '@relax/spoken-audio-core';
import { playbackController } from './usePlayerShellStore';
import { streamingApiClient } from './useStreamingStore';

const BOOKS_KEY = 'relax.spoken.audiobooks.v1';
const BOOKMARKS_KEY = 'relax.spoken.bookmarks.v1';
const PROGRESS_KEY = 'relax.spoken.progress.v1';

const chapterMgr = new ChapterManager();
const progressMgr = new ProgressAndBookmarkManager();
const sleepTimer = new SleepTimerManager();

function loadJson<T>(key: string, fallback: T): T {
  if (typeof localStorage === 'undefined') return fallback;
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

function saveJson(key: string, val: unknown): void {
  if (typeof localStorage === 'undefined') return;
  try {
    localStorage.setItem(key, JSON.stringify(val));
  } catch {
    // ignore storage quota errors
  }
}

interface SpokenAudioState {
  discoveredPodcasts: PodcastShow[];
  subscriptions: PodcastShow[];
  discoveredAudiobooks: AudiobookItem[];
  localAudiobooks: AudiobookItem[];
  progressMap: Record<string, SpokenAudioProgress>;
  bookmarks: SpokenAudioBookmark[];
  sleepTimer: SleepTimerState;
  loading: boolean;
  error: string | null;

  discoverPodcasts: (q?: string) => Promise<void>;
  loadSubscriptions: () => Promise<void>;
  subscribeFeed: (feedUrl: string) => Promise<void>;
  discoverAudiobooks: (q?: string) => Promise<void>;
  importLocalAudiobook: (params: {
    title: string;
    author?: string;
    narrator?: string;
    files: Array<{ title: string; durationMs: number; sourceUri: string }>;
  }) => AudiobookItem;
  playEpisode: (episode: PodcastEpisode, showTitle: string) => void;
  playAudiobookChapter: (book: AudiobookItem, chapterIndex: number) => void;
  addBookmarkAtCurrentPosition: (title?: string, note?: string) => void;
  deleteBookmark: (bookmarkId: string) => void;
  startSleepTimerMinutes: (minutes: number) => void;
  startSleepTimerEndOfTrack: () => void;
  cancelSleepTimer: () => void;
}

export const useSpokenAudioStore = create<SpokenAudioState>((set, get) => {
  sleepTimer.setOnExpire(() => {
    playbackController.engine.pause();
    set({ sleepTimer: sleepTimer.getState() });
  });

  return {
    discoveredPodcasts: [],
    subscriptions: [],
    discoveredAudiobooks: [],
    localAudiobooks: loadJson<AudiobookItem[]>(BOOKS_KEY, []),
    progressMap: loadJson<Record<string, SpokenAudioProgress>>(PROGRESS_KEY, {}),
    bookmarks: loadJson<SpokenAudioBookmark[]>(BOOKMARKS_KEY, []),
    sleepTimer: sleepTimer.getState(),
    loading: false,
    error: null,

    discoverPodcasts: async (q = 'technology') => {
      set({ loading: true, error: null });
      try {
        const res = (await streamingApiClient.discoverPodcasts(q)) as PodcastShow[];
        set({ discoveredPodcasts: res, loading: false });
      } catch (err) {
        set({ loading: false, error: err instanceof Error ? err.message : 'Failed to discover podcasts' });
      }
    },

    loadSubscriptions: async () => {
      try {
        const subs = (await streamingApiClient.listPodcastSubscriptions()) as PodcastShow[];
        set({ subscriptions: subs });
      } catch {
        // Offline fallback preserves existing subscriptions
      }
    },

    subscribeFeed: async (feedUrl) => {
      set({ loading: true, error: null });
      try {
        await streamingApiClient.subscribePodcastFeed(feedUrl);
        await get().loadSubscriptions();
        set({ loading: false });
      } catch (err) {
        set({ loading: false, error: err instanceof Error ? err.message : 'Subscription failed' });
        throw err;
      }
    },

    discoverAudiobooks: async (q = '') => {
      set({ loading: true, error: null });
      try {
        const res = (await streamingApiClient.discoverAudiobooks(q)) as AudiobookItem[];
        set({ discoveredAudiobooks: res, loading: false });
      } catch (err) {
        set({ loading: false, error: err instanceof Error ? err.message : 'Failed to discover audiobooks' });
      }
    },

    importLocalAudiobook: ({ title, author, narrator, files }) => {
      const bookId = `book-${Date.now()}`;
      const chapters = chapterMgr.buildChaptersFromFiles(bookId, files);
      const totalDurationMs = chapters.reduce((acc, c) => acc + c.durationMs, 0);
      const book: AudiobookItem = {
        id: bookId,
        title: title.trim() || 'Local Audiobook',
        author: author?.trim() || undefined,
        narrator: narrator?.trim() || undefined,
        totalDurationMs,
        chapters,
        sourceType: 'local',
      };
      const next = [book, ...get().localAudiobooks];
      saveJson(BOOKS_KEY, next);
      set({ localAudiobooks: next });
      return book;
    },

    playEpisode: (episode, showTitle) => {
      const track: Track = {
        id: episode.id,
        title: episode.title,
        artists: [{ id: episode.podcastId, name: showTitle }],
        durationMs: episode.durationMs,
        artworkUrl: episode.artworkUrl,
        sourceType: 'podcast',
        providerId: 'rss',
        sourceUri: episode.audioUrl,
        isPlayable: true,
      };
      const saved = get().progressMap[episode.id];
      void playbackController.playTrack(track).then(() => {
        if (saved && !saved.completed && saved.positionMs > 0) {
          playbackController.seek(progressMgr.computeResumePositionMs(saved.positionMs, 5));
        }
      });
    },

    playAudiobookChapter: (book, chapterIndex) => {
      const tracks: Track[] = book.chapters.map((ch) => ({
        id: ch.id,
        title: `${book.title} — ${ch.title}`,
        artists: [{ id: book.id, name: book.author ?? 'Audiobook' }],
        durationMs: ch.durationMs,
        artworkUrl: book.artworkUrl,
        sourceType: 'audiobook',
        providerId: book.sourceType,
        sourceUri: ch.sourceUri,
        isPlayable: true,
      }));
      if (tracks.length > 0) {
        void playbackController.playCollection(tracks, Math.max(0, Math.min(chapterIndex, tracks.length - 1)));
      }
    },

    addBookmarkAtCurrentPosition: (title, note) => {
      const st = playbackController.getState();
      if (!st.currentTrack) return;
      const bm = progressMgr.createBookmark({
        contentId: st.currentTrack.id,
        positionMs: st.positionMs,
        title: title ?? st.currentTrack.title,
        note,
      });
      const next = [bm, ...get().bookmarks];
      saveJson(BOOKMARKS_KEY, next);
      set({ bookmarks: next });
    },

    deleteBookmark: (bookmarkId) => {
      const next = get().bookmarks.filter((b) => b.id !== bookmarkId);
      saveJson(BOOKMARKS_KEY, next);
      set({ bookmarks: next });
    },

    startSleepTimerMinutes: (minutes) => {
      const st = sleepTimer.startDuration(minutes);
      set({ sleepTimer: st });
    },

    startSleepTimerEndOfTrack: () => {
      const st = sleepTimer.startEndOf('end_of_track');
      set({ sleepTimer: st });
    },

    cancelSleepTimer: () => {
      sleepTimer.stop();
      set({ sleepTimer: sleepTimer.getState() });
    },
  };
});

playbackController.events.on('PLAYBACK_ENDED', () => {
  sleepTimer.handleBoundaryReached('end_of_track');
  useSpokenAudioStore.setState({ sleepTimer: sleepTimer.getState() });
});
