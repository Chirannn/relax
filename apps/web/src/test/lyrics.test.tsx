import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { LyricsPanel } from '../components/lyrics/LyricsPanel';
import { useLyricsStore } from '../store/useLyricsStore';
import { usePlayerShellStore } from '../store/usePlayerShellStore';

describe('RELAX Phase 12 Lyrics Panel & Synchronization UI', () => {
  beforeEach(() => {
    localStorage.clear();
    usePlayerShellStore.setState({
      currentTrack: {
        id: 'trk-lyr-1',
        title: 'Tamil & Multilingual Test',
        artists: [{ id: 'a1', name: 'RELAX' }],
        durationMs: 180000,
        sourceType: 'local',
        providerId: 'local',
        sourceUri: 'local://test.mp3',
        isPlayable: true,
      },
    });
  });

  it('renders synchronized multilingual lyrics, adjusts offset, and click-seeks', () => {
    const seekSpy = vi.fn();
    usePlayerShellStore.setState({ seek: seekSpy });

    useLyricsStore.getState().importLrcForTrack(
      'trk-lyr-1',
      `[00:05.00] காதல் பாடல் Tamil Line
[00:12.00] مرحبا بالعالم Arabic RTL Line`,
      true,
    );
    useLyricsStore.getState().updateSyncPosition(6000);

    render(<LyricsPanel />);

    const tamilBtn = screen.getByRole('button', { name: /Tamil Line/i });
    const arabicBtn = screen.getByRole('button', { name: /Arabic RTL Line/i });
    expect(tamilBtn).toHaveAttribute('dir', 'auto');
    expect(arabicBtn).toHaveAttribute('dir', 'auto');

    fireEvent.click(arabicBtn);
    expect(seekSpy).toHaveBeenCalledWith(12000);

    fireEvent.click(screen.getByRole('button', { name: 'Advanced' }));
    fireEvent.click(screen.getByRole('button', { name: '+0.5s' }));
    expect(useLyricsStore.getState().document?.timingOffsetMs).toBe(500);
  });
});
