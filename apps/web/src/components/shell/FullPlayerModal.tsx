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
  const artworkSrc = currentTrack?.artworkUrl ?? currentTrack?.album?.artworkUrl;

  return (
    <Modal
      open={isFullPlayerOpen}
      onClose={() => setFullPlayerOpen(false)}
      title="Now Playing"
      className="max-w-2xl"
    >
      <div className="relative overflow-hidden rounded-3xl border border-[#2d2d2d] bg-[#080808] p-5 sm:p-6 shadow-2xl">
        {/* Subtle ambient monochrome artwork glow */}
        {artworkSrc && (
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 opacity-15 blur-3xl scale-125 grayscale"
            style={{
              backgroundImage: `url(${artworkSrc})`,
              backgroundSize: 'cover',
              backgroundPosition: 'center',
            }}
          />
        )}

        <div className="relative z-10 flex flex-col md:flex-row items-center gap-6">
          {/* Left: Turntable Vinyl + Tilted Monochrome Sleeve */}
          <div className="relative flex items-center justify-center w-52 h-52 sm:w-60 sm:h-60 shrink-0">
            {/* Spinning Vinyl Disc peeking out to the right */}
            <div
              aria-hidden="true"
              className={`absolute right-0 h-44 w-44 sm:h-48 sm:w-48 rounded-full border border-[#3a3a3a] bg-[radial-gradient(circle_at_center,#222_0%,#0b0b0b_28%,#181818_45%,#090909_68%,#1f1f1f_100%)] shadow-2xl flex items-center justify-center ${
                isPlaying ? 'relax-vinyl-spin' : ''
              }`}
              style={{ animationPlayState: isPlaying ? 'running' : 'paused' }}
            >
              <div className="h-14 w-14 rounded-full border border-[#444] bg-[#141414] flex items-center justify-center">
                <div className="h-3.5 w-3.5 rounded-full bg-[#050505] border border-[#555]" />
              </div>
            </div>

            {/* Tilted Album Sleeve */}
            <div className="relative z-10 -translate-x-4 -rotate-2 rounded-2xl border border-[#333] bg-[#111] p-1.5 shadow-2xl">
              <AlbumArtwork
                src={artworkSrc}
                alt={currentTrack?.title ?? 'No track selected'}
                className="w-40 h-40 sm:w-48 sm:h-48 rounded-xl grayscale contrast-110"
                priority
              />
              <span className="absolute bottom-3 left-3 inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-black/80 px-2.5 py-0.5 text-[10px] font-semibold uppercase tracking-widest text-white backdrop-blur">
                <span
                  className={`h-1.5 w-1.5 rounded-full ${
                    isPlaying ? 'bg-white animate-pulse' : 'bg-[#666]'
                  }`}
                />
                {isPlaying ? 'Playing' : 'Paused'}
              </span>
            </div>
          </div>

          {/* Right: Track Info, Scrubber, Transport & Studio Pills */}
          <div className="flex-1 min-w-0 w-full flex flex-col justify-between gap-4">
            <div className="flex items-start justify-between gap-3 text-left">
              <div className="min-w-0 flex-1">
                <p className="text-[10px] uppercase tracking-[0.2em] text-[#888] mb-1">
                  RELAX Studio Deck
                </p>
                <h3 className="text-xl font-bold text-white truncate">
                  {currentTrack?.title ?? 'No track selected'}
                </h3>
                <p className="text-sm text-[#A0A0A0] truncate mt-0.5">{artistNames}</p>
              </div>
              {currentTrack && (
                <IconButton
                  aria-label={liked ? 'Unlike track' : 'Like track'}
                  onClick={() => void toggleLikeTrack(currentTrack)}
                  icon={
                    <Heart
                      className={`h-5 w-5 ${liked ? 'fill-white text-white' : 'text-[#A0A0A0]'}`}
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

            <div className="flex items-center justify-between gap-3 flex-wrap">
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
              <VolumeControl
                volume={volume}
                isMuted={isMuted}
                onVolumeChange={setVolume}
                onToggleMute={toggleMute}
              />
            </div>

            <div className="flex flex-wrap items-center gap-1.5 pt-3 border-t border-white/10">
              {(currentTrack?.sourceType === 'podcast' || currentTrack?.sourceType === 'audiobook') && (
                <>
                  <Button
                    variant="ghost"
                    size="sm"
                    className="rounded-full"
                    leftIcon={<RotateCcw className="h-3.5 w-3.5" />}
                    onClick={() => seek(Math.max(0, positionMs - 15000))}
                  >
                    -15s
                  </Button>
                  <Button
                    variant="ghost"
                    size="sm"
                    className="rounded-full"
                    leftIcon={<RotateCw className="h-3.5 w-3.5" />}
                    onClick={() => seek(positionMs + 30000)}
                  >
                    +30s
                  </Button>
                  <Button
                    variant="outline"
                    size="sm"
                    className="rounded-full"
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
                className="rounded-full"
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
                className="rounded-full"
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
                className="rounded-full"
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
                className="rounded-full"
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
                className="rounded-full"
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
      </div>
    </Modal>
  );
}
