import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { ExplorePage } from '../pages/ExplorePage';
import { useSpotifyStore } from '../store/useSpotifyStore';

describe('RELAX v1.1.0 Spotify Catalog Expansion & New Releases', () => {
  it('renders Spotify New Releases section with market selector on ExplorePage', () => {
    render(
      <MemoryRouter>
        <ExplorePage />
      </MemoryRouter>,
    );
    expect(screen.getByText(/Spotify New Releases/i)).toBeInTheDocument();
    expect(screen.getByLabelText('Spotify Market')).toBeInTheDocument();
  });

  it('tracks market selection and rate-limit-safe refresh interval in useSpotifyStore', () => {
    const store = useSpotifyStore.getState();
    store.setMarket('us');
    expect(useSpotifyStore.getState().market).toBe('US');
    expect(useSpotifyStore.getState().autoRefreshIntervalMs).toBe(300_000);
  });
});
