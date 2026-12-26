import type { LyricsDocument, LyricsLine, LyricsWord } from '@relax/shared-types';

export interface ActiveLyricsState {
  activeLineIndex: number;
  activeLine: LyricsLine | null;
  activeWordIndex: number;
  activeWord: LyricsWord | null;
  effectivePositionMs: number;
}

export class LyricsSyncEngine {
  /**
   * Binary-search active line lookup in O(log n) using the authoritative AudioEngine position
   * plus the user's persisted per-track timing offset (-10s to +10s).
   */
  resolveActiveState(doc: LyricsDocument | null, playbackPositionMs: number): ActiveLyricsState {
    if (!doc || doc.syncType === 'plain' || doc.syncType === 'none' || doc.lines.length === 0) {
      return {
        activeLineIndex: -1,
        activeLine: null,
        activeWordIndex: -1,
        activeWord: null,
        effectivePositionMs: playbackPositionMs,
      };
    }

    const offset = Math.max(-10000, Math.min(10000, doc.timingOffsetMs || 0));
    // Positive offset means lyrics appear later -> subtract offset from playback position
    const effectivePos = Math.max(0, playbackPositionMs - offset);

    let low = 0;
    let high = doc.lines.length - 1;
    let activeIdx = -1;

    while (low <= high) {
      const mid = (low + high) >>> 1;
      const start = doc.lines[mid]?.startMs;
      if (start === null || start === undefined) {
        low = mid + 1;
        continue;
      }
      if (start <= effectivePos) {
        activeIdx = mid;
        low = mid + 1;
      } else {
        high = mid - 1;
      }
    }

    const activeLine = activeIdx >= 0 ? doc.lines[activeIdx] : null;
    let activeWordIndex = -1;
    let activeWord: LyricsWord | null = null;

    if (activeLine?.words && activeLine.words.length > 0) {
      let wLow = 0;
      let wHigh = activeLine.words.length - 1;
      while (wLow <= wHigh) {
        const wMid = (wLow + wHigh) >>> 1;
        const wStart = activeLine.words[wMid].startMs;
        if (wStart <= effectivePos) {
          activeWordIndex = wMid;
          wLow = wMid + 1;
        } else {
          wHigh = wMid - 1;
        }
      }
      if (activeWordIndex >= 0) {
        activeWord = activeLine.words[activeWordIndex];
      }
    }

    return {
      activeLineIndex: activeIdx,
      activeLine,
      activeWordIndex,
      activeWord,
      effectivePositionMs: effectivePos,
    };
  }
}
