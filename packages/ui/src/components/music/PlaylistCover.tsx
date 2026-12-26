import { PlaylistArtwork } from '../artwork/PlaylistArtwork';
import { cn } from '../../utils/cn';

export interface PlaylistCoverProps {
  src?: string | null;
  playlistTitle: string;
  size?: 'sm' | 'md' | 'lg';
  className?: string;
}

const SIZE_MAP: Record<NonNullable<PlaylistCoverProps['size']>, string> = {
  sm: 'w-12 h-12',
  md: 'w-32 h-32',
  lg: 'w-48 h-48',
};

export function PlaylistCover({ src, playlistTitle, size = 'md', className }: PlaylistCoverProps) {
  return (
    <PlaylistArtwork
      src={src}
      alt={`${playlistTitle} playlist cover`}
      className={cn(SIZE_MAP[size], className)}
    />
  );
}
