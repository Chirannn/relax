import { useState, type ReactNode } from 'react';
import { Disc3 } from 'lucide-react';
import { cn } from '../../utils/cn';
import { Skeleton } from '../basic/Skeleton';
import {
  hasArtworkFailed,
  isArtworkLoaded,
  markArtworkFailed,
  markArtworkLoaded,
} from './artworkCache';

export type ArtworkAspectRatio = 'square' | 'portrait' | 'landscape' | 'wide';

export interface MonochromeArtworkProps {
  src?: string | null;
  alt: string;
  aspectRatio?: ArtworkAspectRatio;
  rounded?: 'none' | 'sm' | 'full';
  sizes?: string;
  priority?: boolean;
  fallbackIcon?: ReactNode;
  className?: string;
}

const ASPECT_CLASSES: Record<ArtworkAspectRatio, string> = {
  square: 'aspect-square',
  portrait: 'aspect-[3/4]',
  landscape: 'aspect-[4/3]',
  wide: 'aspect-video',
};

const ROUNDED_CLASSES: Record<NonNullable<MonochromeArtworkProps['rounded']>, string> = {
  none: 'rounded-none',
  sm: 'rounded-sm',
  full: 'rounded-full',
};

export function MonochromeArtwork({
  src,
  alt,
  aspectRatio = 'square',
  rounded = 'none',
  sizes,
  priority = false,
  fallbackIcon,
  className,
}: MonochromeArtworkProps) {
  const validSrc = src && !hasArtworkFailed(src) ? src : null;
  const [loaded, setLoaded] = useState<boolean>(() => (validSrc ? isArtworkLoaded(validSrc) : false));
  const [errored, setErrored] = useState<boolean>(false);

  const showFallback = !validSrc || errored;

  return (
    <div
      className={cn(
        'relative overflow-hidden bg-[#191919] border border-[#292929] select-none shrink-0',
        ASPECT_CLASSES[aspectRatio],
        ROUNDED_CLASSES[rounded],
        className
      )}
    >
      {!showFallback && !loaded && <Skeleton className="absolute inset-0 h-full w-full" />}
      {!showFallback ? (
        <img
          src={validSrc}
          alt={alt}
          sizes={sizes}
          loading={priority ? 'eager' : 'lazy'}
          decoding="async"
          onLoad={() => {
            if (validSrc) markArtworkLoaded(validSrc);
            setLoaded(true);
          }}
          onError={() => {
            if (validSrc) markArtworkFailed(validSrc);
            setErrored(true);
          }}
          className={cn(
            'h-full w-full object-cover object-center relax-monochrome-media grayscale contrast-[1.06] transition-opacity duration-200',
            loaded ? 'opacity-100' : 'opacity-0'
          )}
        />
      ) : (
        <div
          aria-label={alt}
          className="flex h-full w-full items-center justify-center bg-[#191919] text-[#686868]"
        >
          {fallbackIcon ?? <Disc3 className="h-1/3 w-1/3 max-h-10 max-w-10" aria-hidden="true" />}
        </div>
      )}
    </div>
  );
}
