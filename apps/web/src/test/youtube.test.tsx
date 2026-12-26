import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { FullPlayerModal } from '../components/shell/FullPlayerModal';
import { SearchPage } from '../pages/SearchPage';
import { usePlayerShellStore } from '../store/usePlayerShellStore';

describe('RELAX Strict Audio-Only Playback', () => {
  it('renders SearchPage without YouTube URL import or video embeds', () => {
    render(
      <MemoryRouter initialEntries={['/search']}>
        <SearchPage />
      </MemoryRouter>,
    );

    expect(screen.queryByLabelText('YouTube URL import')).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Play YouTube URL/i })).not.toBeInTheDocument();
  });

  it('renders FullPlayerModal with audio artwork and no video iframe', () => {
    usePlayerShellStore.setState({
      isFullPlayerOpen: true,
      currentTrack: {
        id: 'audius:123',
        title: 'Monochrome Audio',
        artists: [{ id: 'audius:artist:1', name: 'RELAX Artist' }],
        durationMs: 180000,
        sourceType: 'stream',
        providerId: 'audius',
        providerTrackId: '123',
        sourceUri: 'https://api.audius.co/v1/tracks/123/stream',
        isPlayable: true,
      },
    });

    const { container } = render(
      <MemoryRouter>
        <FullPlayerModal />
      </MemoryRouter>,
    );

    expect(screen.getByText('Monochrome Audio')).toBeInTheDocument();
    expect(container.querySelector('iframe')).toBeNull();
  });
});
