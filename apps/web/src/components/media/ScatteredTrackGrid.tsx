import type { ReactNode } from 'react';
import { MoreHorizontal, Pause, Play } from 'lucide-react';
import { useState } from 'react';
import type { Track } from '@relax/shared-types';
import { AlbumArtwork } from '@relax/ui';
import { usePlayerShellStore } from '../../store/usePlayerShellStore';
import { getSourceCapabilities } from '../../services/sourceCapabilities';
import { ScatterAlbumLayout } from './ScatterAlbumLayout';

interface ScatteredTrackGridProps {
  tracks: Track[];
  providerNames?: Record<string, string>;
  renderAction?: (track: Track) => ReactNode;
}

export function ScatteredTrackGrid({ tracks, renderAction, providerNames }: ScatteredTrackGridProps) {
  const { currentTrack, isPlaying, selectTrack, togglePlayPause, setFullPlayerOpen } =
    usePlayerShellStore();
  const [menuTrackId, setMenuTrackId] = useState<string | null>(null);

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
    <ScatterAlbumLayout
      items={tracks}
      getKey={(track) => track.id}
      renderItem={(track) => {
        const isCurrent = currentTrack?.id === track.id;
        const activePlaying = isCurrent && isPlaying;
        const artistNames = track.artists.map((a) => a.name).join(', ') || 'Unknown Artist';
        const menuOpen = menuTrackId === track.id;

        return (
          <article
            className={`group relative rounded-xl border bg-[#0e0e0e]/95 p-2.5 shadow-[0_14px_28px_-12px_rgba(0,0,0,0.95)] transition-colors duration-200 ${
              activePlaying
                ? 'border-white relax-playing-glow'
                : isCurrent
                  ? 'border-relax-text ring-1 ring-relax-text/40'
                  : 'border-white/[0.12] hover:border-white/35'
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
                  className="w-full aspect-square rounded-lg mb-2"
                />
                {activePlaying && (
                  <span
                    aria-label="Playing"
                    className="absolute bottom-3.5 right-1.5 flex items-end gap-0.5 rounded-full bg-black/85 px-1.5 py-1 border border-white/30 backdrop-blur-sm h-5"
                  >
                    <span className="w-0.5 h-2.5 bg-white rounded-full relax-eq-bar-1" />
                    <span className="w-0.5 h-2.5 bg-white rounded-full relax-eq-bar-2" />
                    <span className="w-0.5 h-2.5 bg-white rounded-full relax-eq-bar-3" />
                  </span>
                )}
              </div>
              {providerNames && track.providerId && (
                <span className="block text-[11px] text-relax-text-secondary">
                  {providerNames[track.providerId] ?? track.providerId} · {getSourceCapabilities(track).isNativeMedia3Compatible
                    ? 'Background eligible' : track.isPlayable ? 'Foreground only' : 'External only'}
                </span>
              )}
              <p className="text-xs font-semibold text-relax-text truncate">{track.title}</p>
              <p className="text-[11px] text-relax-text-secondary truncate mt-0.5">{artistNames}</p>
            </button>

            <div className="mt-2 flex items-center justify-between gap-1.5">
              <div className="relative flex items-center">
                {renderAction && (
                  <>
                    <button
                      type="button"
                      aria-label={`More actions for ${track.title}`}
                      onClick={(e) => {
                        e.stopPropagation();
                        setMenuTrackId((prev) => (prev === track.id ? null : track.id));
                      }}
                      className="h-7 w-7 rounded-full flex items-center justify-center text-relax-text-secondary hover:text-white hover:bg-white/[0.08] transition-colors"
                    >
                      <MoreHorizontal className="h-3.5 w-3.5" />
                    </button>
                    {menuOpen && (
                      <div
                        className="absolute bottom-8 left-0 z-40 rounded-xl border border-white/15 bg-[#0b0b0b] p-1 shadow-xl"
                        onClick={() => setMenuTrackId(null)}
                      >
                        {renderAction(track)}
                      </div>
                    )}
                  </>
                )}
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
                className="h-7 w-7 rounded-full bg-relax-text text-relax-bg flex items-center justify-center shrink-0 hover:opacity-90 transition-opacity"
              >
                {activePlaying ? (
                  <Pause className="h-3 w-3 fill-current" />
                ) : (
                  <Play className="h-3 w-3 fill-current ml-0.5" />
                )}
              </button>
            </div>
          </article>
        );
      }}
    />
  );
}
