import { User } from 'lucide-react';
import { MonochromeArtwork, type MonochromeArtworkProps } from './MonochromeArtwork';

export type ArtistArtworkProps = Omit<MonochromeArtworkProps, 'fallbackIcon'>;

export function ArtistArtwork({ rounded = 'full', aspectRatio = 'square', ...props }: ArtistArtworkProps) {
  return (
    <MonochromeArtwork
      {...props}
      aspectRatio={aspectRatio}
      rounded={rounded}
      fallbackIcon={<User className="h-1/3 w-1/3 max-h-10 max-w-10" aria-hidden="true" />}
    />
  );
}
