import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import type { Track } from '@relax/shared-types';
import { YouTubeEmbedPlayer } from '../components/player/YouTubeEmbedPlayer';
import { FullPlayerModal } from '../components/shell/FullPlayerModal';
import { SearchPage } from '../pages/SearchPage';
import { usePlayerShellStore } from '../store/usePlayerShellStore';

describe('RELAX Spotify & YouTube Playback Routing', () => {
  it('renders official YouTube IFrame player for YouTube tracks', () => {
    const ytTrack: Track = {
      id: 'youtube:abc123',
      title: 'Why This Kolaveri Di',
      artists: [{ id: 'youtube:channel:sony', name: 'Sony Music India' }],
      durationMs: 250000,
      sourceType: 'stream',
      providerId: 'youtube',
      providerTrackId: 'abc123',
      sourceUri: 'https://www.youtube.com/embed/abc123?enablejsapi=1',
      isPlayable: true,
    };

    render(<YouTubeEmbedPlayer track={ytTrack} />);
    const iframe = screen.getByTitle('Why This Kolaveri Di');
    expect(iframe).toHaveAttribute(
      'src',
      'https://www.youtube.com/embed/abc123?enablejsapi=1&autoplay=1&rel=0',
    );
  });

  it('renders official Spotify link fallback for Spotify tracks', () => {
    const spTrack: Track = {
      id: 'spotify:trk99',
      title: 'Uyire',
      artists: [{ id: 'spotify:artist:arr', name: 'A. R. Rahman' }],
      durationMs: 240000,
      sourceType: 'stream',
      providerId: 'spotify',
      providerTrackId: 'trk99',
      sourceUri: 'spotify:track:trk99',
      isPlayable: false,
      availabilityReason: 'Connect Spotify Premium for full playback.',
    };

    render(<YouTubeEmbedPlayer track={spTrack} />);
    expect(screen.getByText(/Open in Spotify/i)).toBeInTheDocument();
  });

  it('renders YouTube Playlist embed and zero-credential URL import on SearchPage', () => {
    const ytPlaylist: Track = {
      id: 'youtube:playlist:PL1234567890',
      title: 'Tamil Hits Playlist',
      artists: [{ id: 'youtube:playlist', name: 'YouTube Playlist' }],
      durationMs: 0,
      sourceType: 'stream',
      providerId: 'youtube',
      providerTrackId: 'playlist:PL1234567890',
      sourceUri: 'https://www.youtube.com/embed/videoseries?list=PL1234567890&enablejsapi=1',
      isPlayable: true,
    };

    render(<YouTubeEmbedPlayer track={ytPlaylist} />);
    const playlistIframe = screen.getByTitle('Tamil Hits Playlist');
    expect(playlistIframe).toHaveAttribute(
      'src',
      'https://www.youtube.com/embed/videoseries?list=PL1234567890&enablejsapi=1&autoplay=1',
    );

    render(
      <MemoryRouter initialEntries={['/search']}>
        <SearchPage />
      </MemoryRouter>,
    );
    expect(screen.getByLabelText('YouTube URL import')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Play YouTube URL/i })).toBeInTheDocument();
  });

  it('hides video player in FullPlayerModal and supports pause/resume for YouTube tracks', () => {
    const ytTrack: Track = {
      id: 'youtube:abc123',
      title: 'Why This Kolaveri Di',
      artists: [{ id: 'youtube:channel:sony', name: 'Sony Music India' }],
      durationMs: 250000,
      sourceType: 'stream',
      providerId: 'youtube',
      providerTrackId: 'abc123',
      audioFormat: 'youtube_iframe',
      sourceUri: 'https://www.youtube.com/embed/abc123?enablejsapi=1',
      isPlayable: true,
    };

    usePlayerShellStore.getState().selectTrack(ytTrack);
    usePlayerShellStore.setState({ isFullPlayerOpen: true });
    expect(usePlayerShellStore.getState().isPlaying).toBe(true);

    usePlayerShellStore.getState().togglePlayPause();
    expect(usePlayerShellStore.getState().isPlaying).toBe(false);

    usePlayerShellStore.getState().togglePlayPause();
    expect(usePlayerShellStore.getState().isPlaying).toBe(true);

    const { container } = render(
      <MemoryRouter>
        <FullPlayerModal />
      </MemoryRouter>,
    );
    expect(container.querySelector('iframe')).toBeNull();
    expect(screen.getByText('Why This Kolaveri Di')).toBeInTheDocument();
  });
});
