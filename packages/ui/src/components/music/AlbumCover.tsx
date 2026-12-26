import { AlbumArtwork } from '../artwork/AlbumArtwork';
import { cn } from '../../utils/cn';

export interface AlbumCoverProps {
  src?: string | null;
  albumTitle: string;
  size?: 'xs' | 'sm' | 'md' | 'lg' | 'xl';
  className?: string;
}

const SIZE_MAP: Record<NonNullable<AlbumCoverProps['size']>, string> = {
  xs: 'w-10 h-10',
  sm: 'w-12 h-12',
  md: 'w-24 h-24',
  lg: 'w-40 h-40',
  xl: 'w-56 h-56',
};

export function AlbumCover({ src, albumTitle, size = 'md', className }: AlbumCoverProps) {
  return <AlbumArtwork src={src} alt={`${albumTitle} cover`} className={cn(SIZE_MAP[size], className)} />;
}
