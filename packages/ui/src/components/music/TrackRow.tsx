import { Pause, Play } from 'lucide-react';
import type { ReactNode } from 'react';
import type { Track } from '@relax/shared-types';
import { formatDurationMs } from '@relax/utilities';
import { cn } from '../../utils/cn';
import { AlbumCover } from './AlbumCover';
import { IconButton } from '../basic/IconButton';

export interface TrackRowProps {
  track: Track;
  index?: number;
  isActive?: boolean;
  isPlaying?: boolean;
  onPlay?: (track: Track) => void;
  onPause?: () => void;
  actions?: ReactNode;
  className?: string;
}

export function TrackRow({
  track,
  index,
  isActive = false,
  isPlaying = false,
  onPlay,
  onPause,
  actions,
  className,
}: TrackRowProps) {
  const artistNames = track.artists.map((a) => a.name).join(', ');

  return (
    <div
      className={cn(
        'group flex items-center gap-3 px-3 py-2 border border-transparent transition-colors',
        'hover:bg-[#191919] hover:border-[#292929]',
        isActive && 'bg-[#191919] border-[#383838]',
        className
      )}
    >
      <div className="w-8 flex items-center justify-center shrink-0">
        {isActive && isPlaying ? (
          <IconButton
            aria-label={`Pause ${track.title}`}
            size="sm"
            icon={<Pause className="h-3.5 w-3.5" />}
            onClick={onPause}
          />
        ) : (
          <>
            {index !== undefined && (
              <span className="text-xs text-[#686868] group-hover:hidden tabular-nums">{index + 1}</span>
            )}
            <IconButton
              aria-label={`Play ${track.title}`}
              size="sm"
              className={index !== undefined ? 'hidden group-hover:inline-flex' : ''}
              icon={<Play className="h-3.5 w-3.5" />}
              onClick={() => onPlay?.(track)}
            />
          </>
        )}
      </div>

      <AlbumCover src={track.artworkUrl ?? track.album?.artworkUrl} albumTitle={track.title} size="xs" />

      <div className="min-w-0 flex-1">
        <p className={cn('text-sm font-medium truncate', isActive ? 'text-[#FFFFFF]' : 'text-[#FFFFFF]')}>
          {track.title}
        </p>
        <p className="text-xs text-[#A0A0A0] truncate">{artistNames}</p>
      </div>

      {track.album && (
        <span className="hidden md:block text-xs text-[#686868] truncate max-w-[180px]">
          {track.album.title}
        </span>
      )}

      <span className="text-xs text-[#686868] tabular-nums shrink-0">
        {formatDurationMs(track.durationMs)}
      </span>

      {actions && <div className="shrink-0 flex items-center gap-1">{actions}</div>}
    </div>
  );
}
