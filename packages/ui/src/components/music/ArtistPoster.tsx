import { ArtistArtwork } from '../artwork/ArtistArtwork';
import { cn } from '../../utils/cn';

export interface ArtistPosterProps {
  src?: string | null;
  artistName: string;
  variant?: 'circle' | 'poster';
  className?: string;
}

export function ArtistPoster({ src, artistName, variant = 'circle', className }: ArtistPosterProps) {
  return (
    <ArtistArtwork
      src={src}
      alt={artistName}
      rounded={variant === 'circle' ? 'full' : 'none'}
      aspectRatio={variant === 'circle' ? 'square' : 'portrait'}
      className={cn('w-full', className)}
    />
  );
}
