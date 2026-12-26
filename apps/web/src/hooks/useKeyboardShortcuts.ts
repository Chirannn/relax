import { useEffect } from 'react';
import { usePlayerShellStore } from '../store/usePlayerShellStore';
import { useLibraryStore } from '../store/useLibraryStore';

function isEditableElement(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  const tag = target.tagName.toLowerCase();
  return tag === 'input' || tag === 'textarea' || tag === 'select' || target.isContentEditable;
}

export function useKeyboardShortcuts(): void {
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        const searchEl = document.querySelector<HTMLInputElement>('input[type="search"]');
        searchEl?.focus();
        return;
      }

      if ((e.ctrlKey || e.metaKey) && e.shiftKey && e.key.toLowerCase() === 'l') {
        e.preventDefault();
        const track = usePlayerShellStore.getState().currentTrack;
        if (track) {
          void useLibraryStore.getState().toggleLikeTrack(track);
        }
        return;
      }

      if (e.key === 'Escape') {
        usePlayerShellStore.getState().setFullPlayerOpen(false);
        usePlayerShellStore.getState().setQueueOpen(false);
        return;
      }

      if (isEditableElement(e.target)) return;

      const state = usePlayerShellStore.getState();

      if (e.code === 'Space') {
        e.preventDefault();
        state.togglePlayPause();
        return;
      }

      if ((e.ctrlKey || e.metaKey) && e.code === 'ArrowRight') {
        e.preventDefault();
        state.nextTrack();
        return;
      }

      if ((e.ctrlKey || e.metaKey) && e.code === 'ArrowLeft') {
        e.preventDefault();
        state.previousTrack();
        return;
      }

      if (e.code === 'ArrowRight' && !e.ctrlKey && !e.metaKey && !e.altKey) {
        e.preventDefault();
        state.seek(state.positionMs + 5000);
        return;
      }

      if (e.code === 'ArrowLeft' && !e.ctrlKey && !e.metaKey && !e.altKey) {
        e.preventDefault();
        state.seek(Math.max(0, state.positionMs - 5000));
        return;
      }

      if (e.code === 'ArrowUp' && !e.ctrlKey && !e.metaKey && !e.altKey) {
        e.preventDefault();
        state.setVolume(Math.min(1, state.volume + 0.05));
        return;
      }

      if (e.code === 'ArrowDown' && !e.ctrlKey && !e.metaKey && !e.altKey) {
        e.preventDefault();
        state.setVolume(Math.max(0, state.volume - 0.05));
        return;
      }

      if (e.key.toLowerCase() === 'm' && !e.ctrlKey && !e.metaKey && !e.altKey) {
        e.preventDefault();
        state.toggleMute();
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);
}
