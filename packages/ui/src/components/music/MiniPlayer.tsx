import { Pause, Play, SkipForward } from 'lucide-react';
import type { Track } from '@relax/shared-types';
import { cn } from '../../utils/cn';
import { AlbumCover } from './AlbumCover';
import { IconButton } from '../basic/IconButton';
import { ProgressBar } from '../basic/ProgressBar';

export interface MiniPlayerProps {
  track: Track | null;
  isPlaying: boolean;
  positionMs: number;
  onPlayPause: () => void;
  onNext?: () => void;
  onExpand?: () => void;
  className?: string;
}

export function MiniPlayer({
  track,
  isPlaying,
  positionMs,
  onPlayPause,
  onNext,
  onExpand,
  className,
}: MiniPlayerProps) {
  if (!track) return null;
  const artistNames = track.artists.map((a) => a.name).join(', ');

  return (
    <div className={cn('bg-[#101010] border-t border-[#292929] w-full', className)}>
      <ProgressBar value={positionMs} max={Math.max(track.durationMs, 1)} aria-label="Track progress" />
      <div className="flex items-center justify-between gap-3 px-3 py-2">
        <button
          type="button"
          onClick={onExpand}
          className="flex items-center gap-3 min-w-0 flex-1 text-left relax-focus-ring"
        >
          <AlbumCover src={track.artworkUrl ?? track.album?.artworkUrl} albumTitle={track.title} size="xs" />
          <div className="min-w-0">
            <p className="text-sm font-medium text-[#FFFFFF] truncate">{track.title}</p>
            <p className="text-xs text-[#A0A0A0] truncate">{artistNames}</p>
          </div>
        </button>

        <div className="flex items-center gap-1 shrink-0">
          <IconButton
            aria-label={isPlaying ? 'Pause' : 'Play'}
            size="sm"
            variant="solid"
            onClick={onPlayPause}
            icon={isPlaying ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4" />}
          />
          {onNext && (
            <IconButton
              aria-label="Next track"
              size="sm"
              onClick={onNext}
              icon={<SkipForward className="h-4 w-4" />}
            />
          )}
        </div>
      </div>
    </div>
  );
}
