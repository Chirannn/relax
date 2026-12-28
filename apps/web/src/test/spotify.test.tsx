import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { ExplorePage } from '../pages/ExplorePage';
import { useSpotifyStore } from '../store/useSpotifyStore';

describe('RELAX v1.1.0 Spotify Catalog Expansion & New Releases', () => {
  it('keeps removed catalog controls off Explore', () => {
    render(
      <MemoryRouter>
        <ExplorePage />
      </MemoryRouter>,
    );
    expect(screen.queryByText(/Spotify New Releases/i)).not.toBeInTheDocument();
    expect(screen.queryByLabelText('Spotify Market')).not.toBeInTheDocument();
  });

  it('tracks market selection and rate-limit-safe refresh interval in useSpotifyStore', () => {
    const store = useSpotifyStore.getState();
    store.setMarket('us');
    expect(useSpotifyStore.getState().market).toBe('US');
    expect(useSpotifyStore.getState().autoRefreshIntervalMs).toBe(300_000);
  });
});
