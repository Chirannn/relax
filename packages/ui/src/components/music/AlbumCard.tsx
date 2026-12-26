import { Play } from 'lucide-react';
import { cn } from '../../utils/cn';
import { AlbumArtwork } from '../artwork/AlbumArtwork';
import { IconButton } from '../basic/IconButton';

export interface AlbumCardProps {
  id: string;
  title: string;
  artistName: string;
  year?: string | number;
  artworkUrl?: string | null;
  onSelect?: (id: string) => void;
  onPlay?: (id: string) => void;
  className?: string;
}

export function AlbumCard({
  id,
  title,
  artistName,
  year,
  artworkUrl,
  onSelect,
  onPlay,
  className,
}: AlbumCardProps) {
  return (
    <article
      className={cn(
        'group bg-[#101010] border border-[#292929] p-3 transition-colors hover:bg-[#191919] hover:border-[#383838]',
        className
      )}
    >
      <div className="relative mb-3">
        <button
          type="button"
          onClick={() => onSelect?.(id)}
          className="block w-full text-left relax-focus-ring"
          aria-label={`Open album ${title}`}
        >
          <AlbumArtwork src={artworkUrl} alt={`${title} by ${artistName}`} className="w-full" />
        </button>
        {onPlay && (
          <IconButton
            aria-label={`Play album ${title}`}
            variant="solid"
            size="md"
            onClick={() => onPlay(id)}
            icon={<Play className="h-4 w-4" />}
            className="absolute bottom-2 right-2 opacity-0 group-hover:opacity-100 focus:opacity-100 transition-opacity"
          />
        )}
      </div>
      <h3 className="text-sm font-medium text-[#FFFFFF] truncate">{title}</h3>
      <p className="text-xs text-[#A0A0A0] truncate mt-0.5">
        {year ? `${year} • ${artistName}` : artistName}
      </p>
    </article>
  );
}
