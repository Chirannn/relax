import { Pause, Play, Repeat, Repeat1, Shuffle, SkipBack, SkipForward } from 'lucide-react';
import type { RepeatMode } from '@relax/shared-types';
import { cn } from '../../utils/cn';
import { IconButton } from '../basic/IconButton';

export interface PlaybackControlProps {
  isPlaying: boolean;
  shuffle: boolean;
  repeatMode: RepeatMode;
  onPlayPause: () => void;
  onNext?: () => void;
  onPrevious?: () => void;
  onToggleShuffle?: () => void;
  onCycleRepeat?: () => void;
  disabled?: boolean;
  className?: string;
}

export function PlaybackControl({
  isPlaying,
  shuffle,
  repeatMode,
  onPlayPause,
  onNext,
  onPrevious,
  onToggleShuffle,
  onCycleRepeat,
  disabled = false,
  className,
}: PlaybackControlProps) {
  return (
    <div className={cn('inline-flex items-center gap-2', className)}>
      {onToggleShuffle && (
        <IconButton
          aria-label={shuffle ? 'Disable shuffle' : 'Enable shuffle'}
          aria-pressed={shuffle}
          size="sm"
          disabled={disabled}
          onClick={onToggleShuffle}
          className={shuffle ? 'text-[#FFFFFF]' : 'text-[#686868]'}
          icon={<Shuffle className="h-4 w-4" />}
        />
      )}
      {onPrevious && (
        <IconButton
          aria-label="Previous track"
          size="sm"
          disabled={disabled}
          onClick={onPrevious}
          icon={<SkipBack className="h-4 w-4" />}
        />
      )}
      <IconButton
        aria-label={isPlaying ? 'Pause' : 'Play'}
        variant="solid"
        size="md"
        disabled={disabled}
        onClick={onPlayPause}
        className="rounded-full bg-[#FFFFFF] text-[#000000] hover:bg-[#E5E5E5]"
        icon={isPlaying ? <Pause className="h-4 w-4 fill-current" /> : <Play className="h-4 w-4 fill-current ml-0.5" />}
      />
      {onNext && (
        <IconButton
          aria-label="Next track"
          size="sm"
          disabled={disabled}
          onClick={onNext}
          icon={<SkipForward className="h-4 w-4" />}
        />
      )}
      {onCycleRepeat && (
        <IconButton
          aria-label={`Repeat mode: ${repeatMode}`}
          aria-pressed={repeatMode !== 'off'}
          size="sm"
          disabled={disabled}
          onClick={onCycleRepeat}
          className={repeatMode !== 'off' ? 'text-[#FFFFFF]' : 'text-[#686868]'}
          icon={repeatMode === 'one' ? <Repeat1 className="h-4 w-4" /> : <Repeat className="h-4 w-4" />}
        />
      )}
    </div>
  );
}
