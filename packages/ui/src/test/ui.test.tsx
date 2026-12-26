import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { MONOCHROME_PALETTE } from '@relax/design-system';
import type { Track } from '@relax/shared-types';
import {
  AudioVisualizer,
  Button,
  MiniPlayer,
  Modal,
  PlaybackControl,
  ProgressControl,
  QueueItem,
  SearchInput,
  Tabs,
  Toggle,
  TrackRow,
} from '../index';

const sampleTrack: Track = {
  id: 'trk-1',
  title: 'Nocturne in Monochrome',
  artists: [{ id: 'art-1', name: 'Silent Ensemble' }],
  album: { id: 'alb-1', title: 'Black & White' },
  durationMs: 215000,
  sourceType: 'local',
  providerId: 'local-fs',
  sourceUri: 'file:///music/nocturne.flac',
  isPlayable: true,
};

describe('Design System Monochrome Palette', () => {
  it('contains only neutral grayscale hex values', () => {
    const hexRegex = /^#([0-9A-F]{2})\1\1$/i;
    for (const [key, value] of Object.entries(MONOCHROME_PALETTE)) {
      if (value.startsWith('#')) {
        expect(value, `${key} must be neutral grayscale`).toMatch(hexRegex);
      }
    }
  });
});

describe('Basic & Layout Components', () => {
  it('renders Button variants and handles loading state', () => {
    const onClick = vi.fn();
    render(
      <Button loading onClick={onClick}>
        Save
      </Button>
    );
    const btn = screen.getByRole('button', { name: /save/i });
    expect(btn).toBeDisabled();
    expect(btn).toHaveAttribute('aria-busy', 'true');
  });

  it('toggles accessible switch state', () => {
    const onChange = vi.fn();
    render(<Toggle checked={false} onChange={onChange} label="Normalization" />);
    const toggle = screen.getByRole('switch', { name: 'Normalization' });
    expect(toggle).toHaveAttribute('aria-checked', 'false');
    fireEvent.click(toggle);
    expect(onChange).toHaveBeenCalledWith(true);
  });

  it('clears SearchInput when clear button is clicked', () => {
    const onValueChange = vi.fn();
    render(<SearchInput value="ambient" onValueChange={onValueChange} />);
    fireEvent.click(screen.getByRole('button', { name: 'Clear search' }));
    expect(onValueChange).toHaveBeenCalledWith('');
  });

  it('closes Modal on Escape key', () => {
    const onClose = vi.fn();
    render(
      <Modal open onClose={onClose} title="Settings">
        <p>Body</p>
      </Modal>
    );
    expect(screen.getByRole('dialog', { name: 'Settings' })).toBeInTheDocument();
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('switches Tabs content on click', () => {
    const onChange = vi.fn();
    render(
      <Tabs
        activeId="one"
        onChange={onChange}
        items={[
          { id: 'one', label: 'Tracks', content: <div>Tracks panel</div> },
          { id: 'two', label: 'Albums', content: <div>Albums panel</div> },
        ]}
      />
    );
    expect(screen.getByText('Tracks panel')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('tab', { name: 'Albums' }));
    expect(onChange).toHaveBeenCalledWith('two');
  });
});

describe('Music-Specific Components', () => {
  it('renders TrackRow with track metadata and play action', () => {
    const onPlay = vi.fn();
    render(<TrackRow track={sampleTrack} index={0} onPlay={onPlay} />);
    expect(screen.getByText('Nocturne in Monochrome')).toBeInTheDocument();
    expect(screen.getByText('Silent Ensemble')).toBeInTheDocument();
    expect(screen.getByText('3:35')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Play Nocturne in Monochrome' }));
    expect(onPlay).toHaveBeenCalledWith(sampleTrack);
  });

  it('renders PlaybackControl with accessible labels', () => {
    const onPlayPause = vi.fn();
    render(
      <PlaybackControl
        isPlaying={false}
        shuffle={true}
        repeatMode="one"
        onPlayPause={onPlayPause}
        onToggleShuffle={vi.fn()}
        onCycleRepeat={vi.fn()}
      />
    );
    fireEvent.click(screen.getByRole('button', { name: 'Play' }));
    expect(onPlayPause).toHaveBeenCalledTimes(1);
    expect(screen.getByRole('button', { name: 'Disable shuffle' })).toHaveAttribute('aria-pressed', 'true');
  });

  it('renders MiniPlayer, ProgressControl, QueueItem, and AudioVisualizer', () => {
    render(
      <div>
        <MiniPlayer track={sampleTrack} isPlaying={true} positionMs={60000} onPlayPause={vi.fn()} />
        <ProgressControl positionMs={60000} durationMs={215000} onSeek={vi.fn()} />
        <QueueItem track={sampleTrack} isCurrent onRemove={vi.fn()} />
        <AudioVisualizer isPlaying={true} barCount={8} />
      </div>
    );
    expect(screen.getAllByText('Nocturne in Monochrome').length).toBe(2);
    expect(screen.getByRole('img', { name: 'Audio visualizer active' })).toBeInTheDocument();
  });
});
