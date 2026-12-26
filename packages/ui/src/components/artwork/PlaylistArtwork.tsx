import { ListMusic } from 'lucide-react';
import { MonochromeArtwork, type MonochromeArtworkProps } from './MonochromeArtwork';

export type PlaylistArtworkProps = Omit<MonochromeArtworkProps, 'aspectRatio' | 'fallbackIcon'>;

export function PlaylistArtwork(props: PlaylistArtworkProps) {
  return (
    <MonochromeArtwork
      {...props}
      aspectRatio="square"
      fallbackIcon={<ListMusic className="h-1/3 w-1/3 max-h-10 max-w-10" aria-hidden="true" />}
    />
  );
}
