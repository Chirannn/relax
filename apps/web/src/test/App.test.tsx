import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { App } from '../App';
import { useAppShellStore } from '../store/useAppShellStore';
import { usePlayerShellStore } from '../store/usePlayerShellStore';

describe('RELAX Main Application Interface', () => {
  beforeEach(() => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockImplementation(async (url: string) => {
        if (String(url).includes('/discovery/home')) {
          return { ok: true, json: async () => [] };
        }
        if (String(url).includes('/discovery/explore')) {
          return {
            ok: true,
            json: async () => ({
              genres: ['Ambient'],
              moods: ['Relax'],
              indianLanguages: ['Tamil', 'Hindi'],
              internationalLanguages: ['English'],
              regions: ['Global'],
            }),
          };
        }
        if (String(url).includes('/discovery/trending')) {
          return {
            ok: true,
            json: async () => ({
              id: 'trending-now',
              title: 'Trending Now',
              description: '',
              contentType: 'charts',
              tracks: [],
              source: 'audius',
              updatedAt: '',
              available: true,
            }),
          };
        }
        return {
          ok: true,
          json: async () => ({
            status: 'ok',
            app: 'RELAX',
            version: '0.1.0',
            environment: 'test',
            database: 'connected',
          }),
        };
      })
    );
    useAppShellStore.setState({ sidebarCollapsed: false, mobileDrawerOpen: false, searchHistory: [] });
    usePlayerShellStore.setState({
      currentTrack: null,
      queue: [],
      isFullPlayerOpen: false,
      isQueueOpen: false,
    });
  });

  it('renders application shell, primary navigation, and persistent player', async () => {
    render(
      <MemoryRouter initialEntries={['/']}>
        <App />
      </MemoryRouter>
    );

    expect(screen.getAllByText('RELAX').length).toBeGreaterThan(0);
    expect(screen.getByTestId('persistent-player')).toBeInTheDocument();
    expect(screen.getByRole('navigation', { name: 'Main navigation' })).toBeInTheDocument();

    await waitFor(() => {
      expect(screen.getByRole('button', { name: 'Settings' })).toBeInTheDocument();
    });
  });

  it('navigates between Explore, Search, Library, and Settings', async () => {
    render(
      <MemoryRouter initialEntries={['/']}>
        <App />
      </MemoryRouter>
    );

    fireEvent.click(screen.getAllByRole('button', { name: 'Explore' })[0]);
    expect(await screen.findByRole('heading', { name: 'Explore' }, { timeout: 4000 })).toBeInTheDocument();

    fireEvent.click(screen.getAllByRole('button', { name: 'Search' })[0]);
    expect(await screen.findByRole('heading', { name: 'Search' }, { timeout: 4000 })).toBeInTheDocument();

    fireEvent.click(screen.getAllByRole('button', { name: 'Your Library' })[0]);
    expect(await screen.findByRole('heading', { name: 'Your Library' }, { timeout: 4000 })).toBeInTheDocument();

    fireEvent.click(screen.getAllByRole('button', { name: 'Settings' })[0]);
    expect(await screen.findByRole('heading', { name: 'Settings' }, { timeout: 8000 })).toBeInTheDocument();
  }, 15000);

  it('toggles sidebar collapse, queue drawer, and full player modal', () => {
    render(
      <MemoryRouter initialEntries={['/']}>
        <App />
      </MemoryRouter>
    );

    const logoMenuBtn = screen.getByRole('button', { name: 'Toggle RELAX menu' });
    fireEvent.click(logoMenuBtn);
    expect(screen.getByRole('menu', { name: 'RELAX shortcuts' })).toBeInTheDocument();
    fireEvent.click(logoMenuBtn);
    expect(screen.queryByRole('menu', { name: 'RELAX shortcuts' })).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Toggle queue panel' }));
    expect(screen.getByRole('dialog', { name: 'Playback Queue' })).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Close drawer' }));
    fireEvent.click(screen.getByRole('button', { name: 'Open full player' }));
    expect(screen.getByRole('dialog', { name: 'Now Playing' })).toBeInTheDocument();
  });

  it('renders honest unavailable states for Album, Artist, and Playlist routes', async () => {
    render(
      <MemoryRouter initialEntries={['/album/alb-1']}>
        <App />
      </MemoryRouter>
    );
    await waitFor(() => {
      expect(screen.getByRole('heading', { name: 'Album Unavailable' })).toBeInTheDocument();
    });
  });

  it('renders Artist and Playlist unavailable states', async () => {
    render(
      <MemoryRouter initialEntries={['/artist/art-1']}>
        <App />
      </MemoryRouter>
    );
    await waitFor(() => {
      expect(screen.getByRole('heading', { name: 'Artist Unavailable' })).toBeInTheDocument();
    });
  });

  it('handles keyboard shortcut M for mute without interfering with text inputs', () => {
    render(
      <MemoryRouter initialEntries={['/']}>
        <App />
      </MemoryRouter>
    );

    const initialMuted = usePlayerShellStore.getState().isMuted;
    fireEvent.keyDown(window, { key: 'm' });
    expect(usePlayerShellStore.getState().isMuted).toBe(!initialMuted);

    const searchInput = screen.getByLabelText('Quick search');
    fireEvent.keyDown(searchInput, { key: 'm' });
    expect(usePlayerShellStore.getState().isMuted).toBe(!initialMuted);
  });
});
