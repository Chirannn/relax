import type { PlaybackHistoryEntry, Track } from '@relax/shared-types';

export class PlaybackHistoryManager {
  private entries: PlaybackHistoryEntry[] = [];
  private activeSession: PlaybackHistoryEntry | null = null;

  startTrack(track: Track): PlaybackHistoryEntry {
    if (this.activeSession && this.activeSession.track.id === track.id && !this.activeSession.endedAt) {
      return this.activeSession;
    }
    if (this.activeSession && !this.activeSession.endedAt) {
      this.finishActive(false, true);
    }
    const entry: PlaybackHistoryEntry = {
      historyId: `hist-${Date.now()}-${this.entries.length + 1}`,
      track,
      startedAt: Date.now(),
      listenedMs: 0,
      sourceType: track.sourceType,
      skipped: false,
      completed: false,
    };
    this.activeSession = entry;
    this.entries.unshift(entry);
    if (this.entries.length > 200) {
      this.entries.length = 200;
    }
    return entry;
  }

  updateProgress(listenedMs: number): void {
    if (!this.activeSession) return;
    this.activeSession.listenedMs = Math.max(this.activeSession.listenedMs, listenedMs);
  }

  finishActive(completed: boolean, skipped: boolean): PlaybackHistoryEntry | null {
    if (!this.activeSession || this.activeSession.endedAt) {
      return null;
    }
    this.activeSession.endedAt = Date.now();
    this.activeSession.completed = completed;
    this.activeSession.skipped = skipped;
    const finished = this.activeSession;
    this.activeSession = null;
    return finished;
  }

  getEntries(): PlaybackHistoryEntry[] {
    return [...this.entries];
  }

  clear(): void {
    this.entries = [];
    this.activeSession = null;
  }
}
