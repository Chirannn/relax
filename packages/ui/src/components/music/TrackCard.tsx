import { Pause, Play } from 'lucide-react';
import type { Track } from '@relax/shared-types';
import { formatDurationMs } from '@relax/utilities';
import { cn } from '../../utils/cn';
import { AlbumArtwork } from '../artwork/AlbumArtwork';
import { IconButton } from '../basic/IconButton';

export interface TrackCardProps {
  track: Track;
  isPlaying?: boolean;
  onPlay?: (track: Track) => void;
  onPause?: () => void;
  className?: string;
}

export function TrackCard({ track, isPlaying = false, onPlay, onPause, className }: TrackCardProps) {
  const artistNames = track.artists.map((a) => a.name).join(', ');

  return (
    <article
      className={cn(
        'group rounded-2xl bg-gradient-to-b from-[#161616] to-[#0b0b0b] border border-white/[0.09] p-3 transition-all hover:from-[#1e1e1e] hover:to-[#121212] hover:border-white/[0.24]',
        className
      )}
    >
      <div className="relative mb-3 overflow-hidden rounded-xl">
        <AlbumArtwork src={track.artworkUrl ?? track.album?.artworkUrl} alt={track.title} className="w-full" />
        <IconButton
          aria-label={isPlaying ? `Pause ${track.title}` : `Play ${track.title}`}
          variant="solid"
          size="md"
          onClick={() => (isPlaying ? onPause?.() : onPlay?.(track))}
          icon={isPlaying ? <Pause className="h-4 w-4 fill-current" /> : <Play className="h-4 w-4 fill-current ml-0.5" />}
          className={cn(
            'absolute bottom-2 right-2 rounded-full bg-[#FFFFFF] text-[#000000] hover:bg-[#E5E5E5] transition-opacity',
            isPlaying ? 'opacity-100' : 'opacity-90 group-hover:opacity-100'
          )}
        />
      </div>
      <h3 className="text-sm font-semibold text-[#FFFFFF] truncate">{track.title}</h3>
      <div className="flex items-center justify-between gap-2 mt-1">
        <p className="text-xs text-[#A0A0A0] truncate">{artistNames}</p>
        <span className="text-[11px] text-[#686868] tabular-nums shrink-0">
          {formatDurationMs(track.durationMs)}
        </span>
      </div>
      <div className="mt-3 h-1 w-full rounded-full bg-[#292929] overflow-hidden">
        <div className={cn('h-full bg-[#FFFFFF] rounded-full transition-all', isPlaying ? 'w-1/2' : 'w-0')} />
      </div>
    </article>
  );
}
