import { ListMusic, Maximize2, Mic2, MonitorSpeaker } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import {
  AlbumCover,
  IconButton,
  MiniPlayer,
  PlaybackControl,
  ProgressControl,
  VolumeControl,
} from '@relax/ui';
import { useLyricsStore } from '../../store/useLyricsStore';
import { usePlayerShellStore } from '../../store/usePlayerShellStore';

export function PlayerBar() {
  const {
    currentTrack,
    isPlaying,
    positionMs,
    durationMs,
    volume,
    isMuted,
    shuffle,
    repeatMode,
    isQueueOpen,
    togglePlayPause,
    nextTrack,
    previousTrack,
    seek,
    setVolume,
    toggleMute,
    toggleShuffle,
    cycleRepeat,
    setFullPlayerOpen,
    setQueueOpen,
  } = usePlayerShellStore();

  const navigate = useNavigate();
  const { isPanelOpen: isLyricsOpen, setPanelOpen: setLyricsOpen } = useLyricsStore();
  const artistNames = currentTrack?.artists.map((a) => a.name).join(', ') ?? 'Ready for playback';

  return (
    <div data-testid="persistent-player" className="relax-brushed-bar w-full shrink-0 bg-[#0d0d0d]/95 border-t border-white/[0.09] backdrop-blur-md">
      {/* Mobile compact player */}
      <div className="md:hidden">
        {currentTrack ? (
          <MiniPlayer
            track={currentTrack}
            isPlaying={isPlaying}
            positionMs={positionMs}
            onPlayPause={togglePlayPause}
            onNext={nextTrack}
            onExpand={() => setFullPlayerOpen(true)}
          />
        ) : (
          <div className="flex items-center justify-between px-4 py-2.5 text-xs text-relax-text-secondary">
            <span>RELAX Player Shell — No track loaded</span>
            <div className="flex items-center gap-1">
              <IconButton
                aria-label="Open queue"
                size="sm"
                onClick={() => setQueueOpen(!isQueueOpen)}
                icon={<ListMusic className="h-4 w-4" />}
              />
              <IconButton
                aria-label="Expand player"
                size="sm"
                onClick={() => setFullPlayerOpen(true)}
                icon={<Maximize2 className="h-4 w-4" />}
              />
            </div>
          </div>
        )}
      </div>

      {/* Desktop & Tablet full player bar */}
      <div className="hidden md:grid grid-cols-3 items-center gap-4 px-4 py-2.5 h-20">
        <button
          type="button"
          onClick={() => {
            if (currentTrack) setFullPlayerOpen(true);
          }}
          disabled={!currentTrack}
          aria-label={currentTrack ? `Open Now Playing for ${currentTrack.title}` : 'No track selected'}
          className="flex items-center gap-3 min-w-0 text-left hover:opacity-85 transition-opacity disabled:opacity-100 disabled:cursor-default cursor-pointer"
        >
          <AlbumCover
            src={currentTrack?.artworkUrl ?? currentTrack?.album?.artworkUrl}
            albumTitle={currentTrack?.title ?? 'RELAX'}
            size="sm"
          />
          <div className="min-w-0">
            <p className="text-sm font-medium text-relax-text truncate">
              {currentTrack?.title ?? 'No track selected'}
            </p>
            <p className="text-xs text-relax-text-secondary truncate">{artistNames}</p>
          </div>
        </button>

        <div className="flex flex-col items-center gap-1 max-w-md w-full mx-auto">
          <PlaybackControl
            isPlaying={isPlaying}
            shuffle={shuffle}
            repeatMode={repeatMode}
            onPlayPause={togglePlayPause}
            onNext={nextTrack}
            onPrevious={previousTrack}
            onToggleShuffle={toggleShuffle}
            onCycleRepeat={cycleRepeat}
          />
          <ProgressControl
            positionMs={positionMs}
            durationMs={durationMs}
            onSeek={seek}
            disabled={!currentTrack}
          />
        </div>

        <div className="flex items-center justify-end gap-2">
          <VolumeControl
            volume={volume}
            isMuted={isMuted}
            onVolumeChange={setVolume}
            onToggleMute={toggleMute}
          />
          <IconButton
            aria-label="Open RELAX Connect"
            size="sm"
            onClick={() => {
              setQueueOpen(false);
              setLyricsOpen(false);
              navigate('/connect');
            }}
            icon={<MonitorSpeaker className="h-4 w-4" />}
          />
          <IconButton
            aria-label="Toggle lyrics panel"
            aria-pressed={isLyricsOpen}
            size="sm"
            onClick={() => {
              const next = !isLyricsOpen;
              if (next) setQueueOpen(false);
              setLyricsOpen(next);
            }}
            icon={<Mic2 className="h-4 w-4" />}
          />
          <IconButton
            aria-label="Toggle queue panel"
            aria-pressed={isQueueOpen}
            size="sm"
            onClick={() => {
              const next = !isQueueOpen;
              if (next) setLyricsOpen(false);
              setQueueOpen(next);
            }}
            icon={<ListMusic className="h-4 w-4" />}
          />
          <IconButton
            aria-label="Open full player"
            size="sm"
            onClick={() => {
              setQueueOpen(false);
              setLyricsOpen(false);
              setFullPlayerOpen(true);
            }}
            icon={<Maximize2 className="h-4 w-4" />}
          />
        </div>
      </div>
    </div>
  );
}
