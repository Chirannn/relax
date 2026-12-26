import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { AudiobooksPage } from '../pages/AudiobooksPage';
import { PodcastsPage } from '../pages/PodcastsPage';
import { useSpokenAudioStore } from '../store/useSpokenAudioStore';

describe('RELAX Phase 15 Podcasts & Audiobooks UI', () => {
  beforeEach(() => {
    localStorage.clear();
    useSpokenAudioStore.setState({
      discoveredPodcasts: [],
      subscriptions: [],
      discoveredAudiobooks: [],
      localAudiobooks: [],
      bookmarks: [],
    });
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({ ok: true, json: async () => [] }),
    );
  });

  it('renders PodcastsPage with RSS subscription form', () => {
    render(
      <MemoryRouter>
        <PodcastsPage />
      </MemoryRouter>,
    );
    expect(screen.getByRole('heading', { name: 'Podcasts' })).toBeInTheDocument();
    expect(screen.getByLabelText('Podcast RSS feed URL')).toBeInTheDocument();
  });

  it('groups multi-file local audiobooks with natural chapter ordering', () => {
    const book = useSpokenAudioStore.getState().importLocalAudiobook({
      title: 'The Art of Silence',
      author: 'RELAX',
      files: [
        { title: 'Chapter 10', durationMs: 10000, sourceUri: 'blob:10' },
        { title: 'Chapter 2', durationMs: 10000, sourceUri: 'blob:2' },
        { title: 'Chapter 1', durationMs: 10000, sourceUri: 'blob:1' },
      ],
    });
    expect(book.chapters.map((c) => c.title)).toEqual(['Chapter 1', 'Chapter 2', 'Chapter 10']);

    render(
      <MemoryRouter>
        <AudiobooksPage />
      </MemoryRouter>,
    );
    expect(screen.getByRole('heading', { name: 'Audiobooks' })).toBeInTheDocument();
    expect(screen.getByText('The Art of Silence')).toBeInTheDocument();
  });
});
