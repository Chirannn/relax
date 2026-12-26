import { Disc3 } from 'lucide-react';
import { MonochromeArtwork, type MonochromeArtworkProps } from './MonochromeArtwork';

export type AlbumArtworkProps = Omit<MonochromeArtworkProps, 'aspectRatio' | 'fallbackIcon'>;

export function AlbumArtwork(props: AlbumArtworkProps) {
  return (
    <MonochromeArtwork
      {...props}
      aspectRatio="square"
      fallbackIcon={<Disc3 className="h-1/3 w-1/3 max-h-10 max-w-10" aria-hidden="true" />}
    />
  );
}
