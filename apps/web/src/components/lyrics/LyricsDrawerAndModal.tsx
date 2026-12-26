import { useEffect } from 'react';
import { Pause, Play, SkipBack, SkipForward, X } from 'lucide-react';
import { AlbumArtwork, IconButton } from '@relax/ui';
import { useLyricsStore } from '../../store/useLyricsStore';
import { usePlayerShellStore } from '../../store/usePlayerShellStore';
import { LyricsPanel } from './LyricsPanel';

export function LyricsDrawerAndModal() {
  const { isPanelOpen, isFullScreenOpen, setPanelOpen, setFullScreenOpen } = useLyricsStore();
  const { currentTrack, isPlaying, togglePlayPause, previousTrack, nextTrack } =
    usePlayerShellStore();
  const open = isPanelOpen || isFullScreenOpen;

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setPanelOpen(false);
        setFullScreenOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, setPanelOpen, setFullScreenOpen]);

  if (!open) return null;

  const closeAll = () => {
    setPanelOpen(false);
    setFullScreenOpen(false);
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Immersive Lyrics"
      className="fixed inset-0 z-40 bg-[#050505]/95 backdrop-blur-xl flex flex-col pt-safe pb-safe relax-page-enter"
    >
      <header className="flex items-center justify-between gap-3 px-4 sm:px-8 py-4 border-b border-white/[0.08] shrink-0">
        <div className="flex items-center gap-3 min-w-0">
          {currentTrack && (
            <AlbumArtwork
              src={currentTrack.artworkUrl ?? currentTrack.album?.artworkUrl}
              alt={currentTrack.title}
              className="h-11 w-11 rounded-xl shrink-0"
            />
          )}
          <div className="min-w-0">
            <h2 className="text-sm sm:text-base font-semibold text-white truncate">
              {currentTrack?.title ?? 'Lyrics'}
            </h2>
            <p className="text-xs text-relax-text-secondary truncate">
              {currentTrack?.artists.map((a) => a.name).join(', ') || 'Synchronized Lyrics'}
            </p>
          </div>
        </div>
        <IconButton
          aria-label="Close lyrics"
          size="md"
          onClick={closeAll}
          icon={<X className="h-5 w-5" />}
        />
      </header>

      <div className="flex-1 min-h-0 max-w-4xl w-full mx-auto px-4 sm:px-8 py-4 overflow-hidden">
        <LyricsPanel fullScreen />
      </div>

      {currentTrack && (
        <footer className="shrink-0 border-t border-white/[0.08] bg-black/70 px-4 sm:px-8 py-3 flex items-center justify-center gap-4">
          <IconButton
            aria-label="Previous track"
            size="sm"
            onClick={() => void previousTrack()}
            icon={<SkipBack className="h-4 w-4" />}
          />
          <button
            type="button"
            aria-label={isPlaying ? 'Pause' : 'Play'}
            onClick={togglePlayPause}
            className="h-10 w-10 rounded-full bg-white text-black flex items-center justify-center hover:opacity-90 transition-opacity"
          >
            {isPlaying ? (
              <Pause className="h-4 w-4 fill-current" />
            ) : (
              <Play className="h-4 w-4 fill-current ml-0.5" />
            )}
          </button>
          <IconButton
            aria-label="Next track"
            size="sm"
            onClick={() => void nextTrack()}
            icon={<SkipForward className="h-4 w-4" />}
          />
        </footer>
      )}
    </div>
  );
}
