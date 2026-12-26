import type { PlatformEvent, PlatformEventType } from '@relax/shared-types';

export type PlatformEventListener = (event: PlatformEvent) => void;

export class PlatformEventBus {
  private listeners = new Set<PlatformEventListener>();

  subscribe(listener: PlatformEventListener): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  emit(type: PlatformEventType, detail?: Record<string, unknown>): PlatformEvent {
    const event: PlatformEvent = {
      type,
      timestamp: Date.now(),
      detail,
    };
    for (const listener of this.listeners) {
      listener(event);
    }
    return event;
  }
}
