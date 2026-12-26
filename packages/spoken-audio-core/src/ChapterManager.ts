import type { AudiobookChapter } from '@relax/shared-types';

const collator = new Intl.Collator(undefined, { numeric: true, sensitivity: 'base' });

export class ChapterManager {
  /**
   * Naturally orders multi-file chapters (e.g., Chapter 1, Chapter 2, Chapter 10).
   */
  sortChaptersNaturally<T extends { title: string }>(items: readonly T[]): T[] {
    return [...items].sort((a, b) => collator.compare(a.title, b.title));
  }

  buildChaptersFromFiles(
    bookId: string,
    files: Array<{ title: string; durationMs: number; sourceUri: string }>
  ): AudiobookChapter[] {
    const sorted = this.sortChaptersNaturally(files);
    let offset = 0;
    return sorted.map((f, idx) => {
      const dur = Math.max(0, f.durationMs);
      const ch: AudiobookChapter = {
        id: `${bookId}-ch-${idx + 1}`,
        bookId,
        title: f.title,
        index: idx,
        startMs: offset,
        durationMs: dur,
        sourceUri: f.sourceUri,
      };
      offset += dur;
      return ch;
    });
  }

  validateChapters(chapters: AudiobookChapter[], totalDurationMs: number): AudiobookChapter[] {
    return chapters.filter(
      (c) =>
        Number.isFinite(c.startMs) &&
        c.startMs >= 0 &&
        (totalDurationMs <= 0 || c.startMs <= totalDurationMs)
    );
  }
}
