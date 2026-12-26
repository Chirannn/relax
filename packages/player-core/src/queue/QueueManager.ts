import type { QueueEntry, RepeatMode, Track } from '@relax/shared-types';

let entryCounter = 0;

function createQueueEntry(track: Track): QueueEntry {
  entryCounter += 1;
  return {
    queueEntryId: `qe-${Date.now()}-${entryCounter}`,
    track,
    addedAt: Date.now(),
  };
}

function shuffleArray<T>(items: T[]): T[] {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

export class QueueManager {
  private currentEntry: QueueEntry | null = null;
  private originalUpcoming: QueueEntry[] = [];
  private upcoming: QueueEntry[] = [];
  private history: QueueEntry[] = [];
  private shuffle = false;
  private repeatMode: RepeatMode = 'off';

  getCurrentEntry(): QueueEntry | null {
    return this.currentEntry;
  }

  getUpcoming(): QueueEntry[] {
    return [...this.upcoming];
  }

  getHistory(): QueueEntry[] {
    return [...this.history];
  }

  isShuffleEnabled(): boolean {
    return this.shuffle;
  }

  getRepeatMode(): RepeatMode {
    return this.repeatMode;
  }

  playSelected(track: Track): QueueEntry {
    if (this.currentEntry) {
      this.history.unshift(this.currentEntry);
    }
    this.currentEntry = createQueueEntry(track);
    return this.currentEntry;
  }

  playCollection(tracks: Track[], startIndex = 0): QueueEntry | null {
    if (tracks.length === 0) return null;
    const safeIdx = Math.min(Math.max(startIndex, 0), tracks.length - 1);
    const entries = tracks.map(createQueueEntry);
    this.history = [];
    this.currentEntry = entries[safeIdx];
    const rest = entries.filter((_, idx) => idx !== safeIdx);
    this.originalUpcoming = [...rest];
    this.upcoming = this.shuffle ? shuffleArray(rest) : [...rest];
    return this.currentEntry;
  }

  enqueue(track: Track): QueueEntry {
    const entry = createQueueEntry(track);
    this.originalUpcoming.push(entry);
    this.upcoming.push(entry);
    return entry;
  }

  playNext(track: Track): QueueEntry {
    const entry = createQueueEntry(track);
    this.originalUpcoming.unshift(entry);
    this.upcoming.unshift(entry);
    return entry;
  }

  insertAt(track: Track, index: number): QueueEntry {
    const entry = createQueueEntry(track);
    const clamped = Math.min(Math.max(index, 0), this.upcoming.length);
    this.originalUpcoming.splice(clamped, 0, entry);
    this.upcoming.splice(clamped, 0, entry);
    return entry;
  }

  removeByEntryId(queueEntryId: string): boolean {
    const before = this.upcoming.length;
    this.upcoming = this.upcoming.filter((e) => e.queueEntryId !== queueEntryId);
    this.originalUpcoming = this.originalUpcoming.filter((e) => e.queueEntryId !== queueEntryId);
    return this.upcoming.length < before;
  }

  reorder(fromIndex: number, toIndex: number): boolean {
    if (
      fromIndex < 0 ||
      toIndex < 0 ||
      fromIndex >= this.upcoming.length ||
      toIndex >= this.upcoming.length
    ) {
      return false;
    }
    const [moved] = this.upcoming.splice(fromIndex, 1);
    this.upcoming.splice(toIndex, 0, moved);
    if (!this.shuffle) {
      this.originalUpcoming = [...this.upcoming];
    }
    return true;
  }

  replaceQueue(tracks: Track[]): void {
    const entries = tracks.map(createQueueEntry);
    this.originalUpcoming = [...entries];
    this.upcoming = this.shuffle ? shuffleArray(entries) : [...entries];
  }

  clear(): void {
    this.upcoming = [];
    this.originalUpcoming = [];
  }

  setShuffle(enabled: boolean): void {
    if (this.shuffle === enabled) return;
    this.shuffle = enabled;
    if (enabled) {
      this.upcoming = shuffleArray(this.originalUpcoming);
    } else {
      const remainingIds = new Set(this.upcoming.map((e) => e.queueEntryId));
      this.upcoming = this.originalUpcoming.filter((e) => remainingIds.has(e.queueEntryId));
    }
  }

  setRepeatMode(mode: RepeatMode): void {
    this.repeatMode = mode;
  }

  cycleRepeatMode(): RepeatMode {
    const order: RepeatMode[] = ['off', 'all', 'one'];
    this.repeatMode = order[(order.indexOf(this.repeatMode) + 1) % order.length];
    return this.repeatMode;
  }

  advance(manual = false): QueueEntry | null {
    if (!manual && this.repeatMode === 'one' && this.currentEntry) {
      return this.currentEntry;
    }

    if (this.upcoming.length > 0) {
      if (this.currentEntry) {
        this.history.unshift(this.currentEntry);
      }
      const [next, ...rest] = this.upcoming;
      this.currentEntry = next;
      this.upcoming = rest;
      return next;
    }

    if (this.repeatMode === 'all' && (this.history.length > 0 || this.currentEntry)) {
      const cycle = [...this.history].reverse();
      if (this.currentEntry) cycle.push(this.currentEntry);
      this.history = [];
      const [first, ...rest] = cycle;
      this.currentEntry = first ?? null;
      this.originalUpcoming = [...rest];
      this.upcoming = this.shuffle ? shuffleArray(rest) : [...rest];
      return this.currentEntry;
    }

    return null;
  }

  previous(): QueueEntry | null {
    if (this.history.length === 0) return null;
    const [prev, ...rest] = this.history;
    if (this.currentEntry) {
      this.upcoming.unshift(this.currentEntry);
    }
    this.currentEntry = prev;
    this.history = rest;
    return prev;
  }

  restore(currentTrack: Track | null, upcomingTracks: Track[]): void {
    this.currentEntry = currentTrack ? createQueueEntry(currentTrack) : null;
    const entries = upcomingTracks.map(createQueueEntry);
    this.originalUpcoming = [...entries];
    this.upcoming = this.shuffle ? shuffleArray(entries) : [...entries];
  }
}
