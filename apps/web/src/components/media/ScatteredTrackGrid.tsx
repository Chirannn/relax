import type { CSSProperties, ReactNode } from 'react';
import { Pause, Play } from 'lucide-react';
import type { Track } from '@relax/shared-types';
import { AlbumArtwork } from '@relax/ui';
import { usePlayerShellStore } from '../../store/usePlayerShellStore';

interface ScatteredTrackGridProps {
  tracks: Track[];
  renderAction?: (track: Track) => ReactNode;
}

export function ScatteredTrackGrid({ tracks, renderAction }: ScatteredTrackGridProps) {
  const { currentTrack, isPlaying, selectTrack, togglePlayPause, setFullPlayerOpen } =
    usePlayerShellStore();

  const handleOpenAndPlay = (track: Track) => {
    if (currentTrack?.id === track.id) {
      if (!isPlaying) {
        togglePlayPause();
      }
      setFullPlayerOpen(true);
      return;
    }
    selectTrack(track);
    setFullPlayerOpen(true);
  };

  return (
    <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-3 sm:gap-4 py-1">
      {tracks.map((track, idx) => {
        const isCurrent = currentTrack?.id === track.id;
        const activePlaying = isCurrent && isPlaying;
        const artistNames = track.artists.map((a) => a.name).join(', ') || 'Unknown Artist';

        return (
          <article
            key={track.id}
            style={{ '--stagger-index': idx } as CSSProperties}
            className={`relax-stagger-in group relative rounded-2xl border bg-[#0e0e0e]/95 p-3 transition-all duration-200 hover:-translate-y-0.5 active:scale-[0.985] ${
              activePlaying
                ? 'border-white relax-playing-glow'
                : isCurrent
                  ? 'border-relax-text ring-1 ring-relax-text/40'
                  : 'border-white/[0.08] hover:border-white/25'
            }`}
          >
            <button
              type="button"
              onClick={() => handleOpenAndPlay(track)}
              aria-label={`Play ${track.title}`}
              className="w-full text-left focus:outline-none"
            >
              <div className="relative">
                <AlbumArtwork
                  src={track.artworkUrl ?? track.album?.artworkUrl}
                  alt={track.title}
                  className="w-full aspect-square rounded-xl mb-2.5"
                />
                {activePlaying && (
                  <span
                    aria-label="Playing"
                    className="absolute bottom-4 right-2 flex items-end gap-0.5 rounded-full bg-black/80 px-2 py-1 border border-white/25 backdrop-blur-sm h-6"
                  >
                    <span className="w-0.5 h-3 bg-white rounded-full relax-eq-bar-1" />
                    <span className="w-0.5 h-3 bg-white rounded-full relax-eq-bar-2" />
                    <span className="w-0.5 h-3 bg-white rounded-full relax-eq-bar-3" />
                  </span>
                )}
              </div>
              <p className="text-xs sm:text-sm font-semibold text-relax-text truncate">{track.title}</p>
              <p className="text-[11px] text-relax-text-secondary truncate mt-0.5">{artistNames}</p>
            </button>

            <div className="mt-2.5 flex items-center justify-between gap-2">
              <div className="flex items-center gap-1 min-w-0">
                {renderAction?.(track)}
              </div>
              <button
                type="button"
                aria-label={activePlaying ? `Pause ${track.title}` : `Play ${track.title}`}
                onClick={() => {
                  if (isCurrent) {
                    togglePlayPause();
                  } else {
                    handleOpenAndPlay(track);
                  }
                }}
                className="h-8 w-8 rounded-full bg-relax-text text-relax-bg flex items-center justify-center shrink-0 hover:opacity-90 transition-opacity"
              >
                {activePlaying ? (
                  <Pause className="h-3.5 w-3.5 fill-current" />
                ) : (
                  <Play className="h-3.5 w-3.5 fill-current ml-0.5" />
                )}
              </button>
            </div>
          </article>
        );
      })}
    </div>
  );
}
