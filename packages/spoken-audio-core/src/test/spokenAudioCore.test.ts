import { describe, expect, it, vi } from 'vitest';
import {
  ChapterManager,
  ProgressAndBookmarkManager,
  SleepTimerManager,
} from '../index';

describe('Phase 15 Spoken Audio Core', () => {
  it('orders multi-file chapters naturally (Chapter 1, Chapter 2, Chapter 10)', () => {
    const mgr = new ChapterManager();
    const chapters = mgr.buildChaptersFromFiles('book-1', [
      { title: 'Chapter 10', durationMs: 60000, sourceUri: 'c10.mp3' },
      { title: 'Chapter 2', durationMs: 60000, sourceUri: 'c2.mp3' },
      { title: 'Chapter 1', durationMs: 60000, sourceUri: 'c1.mp3' },
    ]);
    expect(chapters.map((c) => c.title)).toEqual(['Chapter 1', 'Chapter 2', 'Chapter 10']);
    expect(chapters[1].startMs).toBe(60000);
    expect(chapters[2].startMs).toBe(120000);
  });

  it('triggers sleep timer on track boundary and supports resume rewind + bookmarks', () => {
    const timer = new SleepTimerManager();
    const onExpire = vi.fn();
    timer.setOnExpire(onExpire);

    timer.startEndOf('end_of_track');
    expect(timer.handleBoundaryReached('end_of_track')).toBe(true);
    expect(onExpire).toHaveBeenCalledTimes(1);
    expect(timer.getState().mode).toBe('off');

    const progress = new ProgressAndBookmarkManager();
    expect(progress.computeResumePositionMs(35000, 5)).toBe(30000);
    expect(progress.isCompletedByListening(93000, 100000)).toBe(true);
    expect(progress.isCompletedByListening(50000, 100000)).toBe(false);

    const bm = progress.createBookmark({
      contentId: 'ep-1',
      positionMs: 42000,
      title: 'Key Quote',
    });
    expect(bm.positionMs).toBe(42000);
    expect(bm.title).toBe('Key Quote');
  });
});
