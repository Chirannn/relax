import { X } from 'lucide-react';
import type { Track } from '@relax/shared-types';
import { formatDurationMs } from '@relax/utilities';
import { cn } from '../../utils/cn';
import { AlbumCover } from './AlbumCover';
import { IconButton } from '../basic/IconButton';

export interface QueueItemProps {
  track: Track;
  isCurrent?: boolean;
  onSelect?: (track: Track) => void;
  onRemove?: (track: Track) => void;
  className?: string;
}

export function QueueItem({
  track,
  isCurrent = false,
  onSelect,
  onRemove,
  className,
}: QueueItemProps) {
  const artistNames = track.artists.map((a) => a.name).join(', ');

  return (
    <div
      className={cn(
        'flex items-center gap-3 px-3 py-2 border border-transparent hover:bg-[#191919] transition-colors',
        isCurrent && 'bg-[#191919] border-[#383838]',
        className
      )}
    >
      <button
        type="button"
        onClick={() => onSelect?.(track)}
        className="flex items-center gap-3 min-w-0 flex-1 text-left relax-focus-ring"
      >
        <AlbumCover src={track.artworkUrl ?? track.album?.artworkUrl} albumTitle={track.title} size="xs" />
        <div className="min-w-0">
          <p className="text-sm font-medium text-[#FFFFFF] truncate">{track.title}</p>
          <p className="text-xs text-[#A0A0A0] truncate">{artistNames}</p>
        </div>
      </button>
      <span className="text-xs text-[#686868] tabular-nums shrink-0">
        {formatDurationMs(track.durationMs)}
      </span>
      {onRemove && (
        <IconButton
          aria-label={`Remove ${track.title} from queue`}
          size="sm"
          onClick={() => onRemove(track)}
          icon={<X className="h-3.5 w-3.5" />}
        />
      )}
    </div>
  );
}
