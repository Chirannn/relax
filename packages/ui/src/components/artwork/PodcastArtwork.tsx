import { Mic } from 'lucide-react';
import { MonochromeArtwork, type MonochromeArtworkProps } from './MonochromeArtwork';

export type PodcastArtworkProps = Omit<MonochromeArtworkProps, 'aspectRatio' | 'fallbackIcon'>;

export function PodcastArtwork(props: PodcastArtworkProps) {
  return (
    <MonochromeArtwork
      {...props}
      aspectRatio="square"
      fallbackIcon={<Mic className="h-1/3 w-1/3 max-h-10 max-w-10" aria-hidden="true" />}
    />
  );
}
