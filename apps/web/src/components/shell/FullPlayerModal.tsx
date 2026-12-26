import { useNavigate } from 'react-router-dom';
import { Heart, ListMusic, Mic2, SlidersHorizontal } from 'lucide-react';
import {
  AlbumArtwork,
  IconButton,
  Modal,
  PlaybackControl,
  ProgressControl,
  VolumeControl,
} from '@relax/ui';
import { useLibraryStore } from '../../store/useLibraryStore';
import { useLyricsStore } from '../../store/useLyricsStore';
import { usePlayerShellStore } from '../../store/usePlayerShellStore';
import { YouTubeEmbedPlayer } from '../player/YouTubeEmbedPlayer';

export function FullPlayerModal() {
  const navigate = useNavigate();
  const { isTrackLiked, toggleLikeTrack } = useLibraryStore();
  const { setFullScreenOpen: setLyricsFullScreenOpen } = useLyricsStore();
  const {
    currentTrack,
    isPlaying,
    positionMs,
    durationMs,
    volume,
    isMuted,
    shuffle,
    repeatMode,
    isFullPlayerOpen,
    setFullPlayerOpen,
    setQueueOpen,
    togglePlayPause,
    nextTrack,
    previousTrack,
    seek,
    setVolume,
    toggleMute,
    toggleShuffle,
    cycleRepeat,
  } = usePlayerShellStore();

  const artistNames = currentTrack?.artists.map((a) => a.name).join(', ') ?? 'No artist';
  const liked = currentTrack ? isTrackLiked(currentTrack.id) : false;

  return (
    <Modal
      open={isFullPlayerOpen}
      onClose={() => setFullPlayerOpen(false)}
      title="Now Playing"
      className="max-w-sm"
    >
      <div className="w-full rounded-2xl border border-[#242424] bg-[#0a0a0a] p-5 space-y-5">
        <AlbumArtwork
          src={currentTrack?.artworkUrl ?? currentTrack?.album?.artworkUrl}
          alt={currentTrack?.title ?? 'No track selected'}
          className="w-full aspect-square rounded-xl grayscale"
          priority
        />

        <div className="flex items-center justify-between gap-3 text-left">
          <div className="min-w-0 flex-1">
            <h3 className="text-base font-semibold text-white truncate">
              {currentTrack?.title ?? 'No track selected'}
            </h3>
            <p className="text-xs text-[#8a8a8a] truncate mt-0.5">{artistNames}</p>
          </div>
          {currentTrack && (
            <IconButton
              aria-label={liked ? 'Unlike track' : 'Like track'}
              onClick={() => void toggleLikeTrack(currentTrack)}
              icon={
                <Heart
                  className={`h-4 w-4 ${liked ? 'fill-white text-white' : 'text-[#8a8a8a]'}`}
                />
              }
            />
          )}
        </div>

        {currentTrack?.providerId === 'spotify' && <YouTubeEmbedPlayer track={currentTrack} />}

        <ProgressControl
          positionMs={positionMs}
          durationMs={durationMs}
          onSeek={seek}
          disabled={!currentTrack}
        />

        <div className="flex justify-center">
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
        </div>

        <div className="flex items-center justify-between gap-2 pt-3 border-t border-[#1e1e1e]">
          <VolumeControl
            volume={volume}
            isMuted={isMuted}
            onVolumeChange={setVolume}
            onToggleMute={toggleMute}
          />
          <div className="flex items-center gap-1">
            <IconButton
              aria-label="Audio & EQ"
              size="sm"
              onClick={() => {
                setFullPlayerOpen(false);
                navigate('/settings');
              }}
              icon={<SlidersHorizontal className="h-4 w-4" />}
            />
            <IconButton
              aria-label="Lyrics"
              size="sm"
              onClick={() => {
                setFullPlayerOpen(false);
                setLyricsFullScreenOpen(true);
              }}
              icon={<Mic2 className="h-4 w-4" />}
            />
            <IconButton
              aria-label="Queue"
              size="sm"
              onClick={() => {
                setFullPlayerOpen(false);
                setQueueOpen(true);
              }}
              icon={<ListMusic className="h-4 w-4" />}
            />
          </div>
        </div>
      </div>
    </Modal>
  );
}
