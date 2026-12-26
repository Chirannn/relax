import type { SpokenAudioBookmark, SpokenAudioProgress } from '@relax/shared-types';

export class ProgressAndBookmarkManager {
  computeResumePositionMs(savedPositionMs: number, rewindSeconds = 5): number {
    return Math.max(0, savedPositionMs - Math.max(0, rewindSeconds) * 1000);
  }

  isCompletedByListening(listenedMs: number, durationMs: number, threshold = 0.92): boolean {
    if (durationMs <= 0) return false;
    return listenedMs / durationMs >= threshold;
  }

  createBookmark(params: {
    contentId: string;
    chapterIndex?: number;
    positionMs: number;
    title: string;
    note?: string;
  }): SpokenAudioBookmark {
    return {
      id: `bm-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      contentId: params.contentId,
      chapterIndex: params.chapterIndex,
      positionMs: Math.max(0, Math.round(params.positionMs)),
      title: params.title.trim() || 'Bookmark',
      note: params.note?.trim() || undefined,
      createdAt: Date.now(),
    };
  }

  mergeProgress(existing: SpokenAudioProgress | undefined, incoming: SpokenAudioProgress): SpokenAudioProgress {
    if (existing && existing.updatedAt > incoming.updatedAt) {
      return existing;
    }
    return incoming;
  }
}
