import { useNavigate } from 'react-router-dom';
import { Bookmark, Heart, ListMusic, Mic2, Moon, RotateCcw, RotateCw, SlidersHorizontal } from 'lucide-react';
import {
  AlbumArtwork,
  Button,
  IconButton,
  Modal,
  PlaybackControl,
  ProgressControl,
  VolumeControl,
} from '@relax/ui';
import { useAudioEnhancementsStore } from '../../store/useAudioEnhancementsStore';
import { useLibraryStore } from '../../store/useLibraryStore';
import { useLyricsStore } from '../../store/useLyricsStore';
import { usePlayerShellStore } from '../../store/usePlayerShellStore';
import { useSpokenAudioStore } from '../../store/useSpokenAudioStore';
import { YouTubeEmbedPlayer } from '../player/YouTubeEmbedPlayer';

export function FullPlayerModal() {
  const navigate = useNavigate();
  const { settings, setPlaybackSpeed } = useAudioEnhancementsStore();
  const { isTrackLiked, toggleLikeTrack } = useLibraryStore();
  const { setFullScreenOpen: setLyricsFullScreenOpen } = useLyricsStore();
  const { sleepTimer, startSleepTimerMinutes, cancelSleepTimer, addBookmarkAtCurrentPosition } =
    useSpokenAudioStore();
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
      className="max-w-md"
    >
      <div className="w-full rounded-2xl border border-[#292929] bg-[#101010] p-5 space-y-5">
        {currentTrack?.providerId === 'youtube' ? (
          <YouTubeEmbedPlayer track={currentTrack} />
        ) : (
          <AlbumArtwork
            src={currentTrack?.artworkUrl ?? currentTrack?.album?.artworkUrl}
            alt={currentTrack?.title ?? 'No track selected'}
            className="w-full aspect-square rounded-xl"
            priority
          />
        )}

        <div className="flex items-center justify-between gap-3 text-left">
          <div className="min-w-0 flex-1">
            <h3 className="text-lg font-bold text-white truncate">
              {currentTrack?.title ?? 'No track selected'}
            </h3>
            <p className="text-sm text-[#A0A0A0] truncate">{artistNames}</p>
          </div>
          {currentTrack && (
            <IconButton
              aria-label={liked ? 'Unlike track' : 'Like track'}
              onClick={() => void toggleLikeTrack(currentTrack)}
              icon={<Heart className={`h-5 w-5 ${liked ? 'fill-white text-white' : 'text-[#A0A0A0]'}`} />}
            />
          )}
        </div>

        {currentTrack && currentTrack.providerId !== 'youtube' && (
          <YouTubeEmbedPlayer track={currentTrack} />
        )}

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

        <div className="w-full flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-[#292929]">
          <VolumeControl
            volume={volume}
            isMuted={isMuted}
            onVolumeChange={setVolume}
            onToggleMute={toggleMute}
          />
          <div className="flex flex-wrap items-center gap-2">
            {(currentTrack?.sourceType === 'podcast' || currentTrack?.sourceType === 'audiobook') && (
              <>
                <Button
                  variant="ghost"
                  size="sm"
                  leftIcon={<RotateCcw className="h-3.5 w-3.5" />}
                  onClick={() => seek(Math.max(0, positionMs - 15000))}
                >
                  -15s
                </Button>
                <Button
                  variant="ghost"
                  size="sm"
                  leftIcon={<RotateCw className="h-3.5 w-3.5" />}
                  onClick={() => seek(positionMs + 30000)}
                >
                  +30s
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  leftIcon={<Bookmark className="h-3.5 w-3.5" />}
                  onClick={() => addBookmarkAtCurrentPosition()}
                >
                  Bookmark
                </Button>
              </>
            )}
            <Button
              variant="outline"
              size="sm"
              leftIcon={<Moon className="h-3.5 w-3.5" />}
              onClick={() =>
                sleepTimer.mode === 'off' ? startSleepTimerMinutes(15) : cancelSleepTimer()
              }
              title="Toggle 15m Sleep Timer"
            >
              {sleepTimer.mode === 'duration'
                ? `Sleep ${Math.ceil(sleepTimer.remainingMs / 60000)}m`
                : 'Sleep 15m'}
            </Button>
            <Button
              variant="outline"
              size="sm"
              onClick={() => {
                const speeds = [0.75, 1, 1.25, 1.5, 2];
                const next = speeds[(speeds.indexOf(settings.playbackSpeed) + 1) % speeds.length] ?? 1;
                setPlaybackSpeed(next);
              }}
              title="Cycle playback speed"
            >
              {settings.playbackSpeed.toFixed(2)}×
            </Button>
            <Button
              variant="outline"
              size="sm"
              leftIcon={<SlidersHorizontal className="h-3.5 w-3.5" />}
              onClick={() => {
                setFullPlayerOpen(false);
                navigate('/settings');
              }}
            >
              Audio & EQ
            </Button>
            <Button
              variant="outline"
              size="sm"
              leftIcon={<Mic2 className="h-3.5 w-3.5" />}
              onClick={() => {
                setFullPlayerOpen(false);
                setLyricsFullScreenOpen(true);
              }}
            >
              Lyrics
            </Button>
            <Button
              variant="secondary"
              size="sm"
              leftIcon={<ListMusic className="h-3.5 w-3.5" />}
              onClick={() => {
                setFullPlayerOpen(false);
                setQueueOpen(true);
              }}
            >
              Queue
            </Button>
          </div>
        </div>
      </div>
    </Modal>
  );
}
