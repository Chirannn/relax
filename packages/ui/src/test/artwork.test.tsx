import { beforeEach, describe, expect, it } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import {
  AlbumArtwork,
  ArtistArtwork,
  clearArtworkCache,
  hasArtworkFailed,
  isArtworkLoaded,
  MonochromeArtwork,
  PlaylistArtwork,
  PodcastArtwork,
} from '../index';

describe('Monochrome Artwork System', () => {
  beforeEach(() => {
    clearArtworkCache();
  });

  it('renders fallback when src is missing', () => {
    render(<AlbumArtwork src={null} alt="Missing album" />);
    expect(screen.getByLabelText('Missing album')).toBeInTheDocument();
  });

  it('applies non-destructive grayscale presentation and caches loaded URL', () => {
    const url = 'https://example.com/cover.jpg';
    render(<MonochromeArtwork src={url} alt="Album Cover" />);
    const img = screen.getByRole('img', { name: 'Album Cover' });
    expect(img).toHaveClass('grayscale');
    expect(img).toHaveAttribute('loading', 'lazy');
    fireEvent.load(img);
    expect(isArtworkLoaded(url)).toBe(true);
  });

  it('falls back gracefully on image load error and marks URL failed', () => {
    const url = 'https://example.com/broken.jpg';
    render(<PlaylistArtwork src={url} alt="Broken Cover" />);
    const img = screen.getByRole('img', { name: 'Broken Cover' });
    fireEvent.error(img);
    expect(hasArtworkFailed(url)).toBe(true);
    expect(screen.getByLabelText('Broken Cover')).toBeInTheDocument();
  });

  it('renders ArtistArtwork and PodcastArtwork variants', () => {
    render(
      <div>
        <ArtistArtwork src={null} alt="Artist" />
        <PodcastArtwork src={null} alt="Podcast" />
      </div>
    );
    expect(screen.getByLabelText('Artist')).toBeInTheDocument();
    expect(screen.getByLabelText('Podcast')).toBeInTheDocument();
  });
});
