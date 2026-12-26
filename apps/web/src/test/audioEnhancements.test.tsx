import { beforeEach, describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { EqualizerPanel } from '../components/audio/EqualizerPanel';
import { useAudioEnhancementsStore } from '../store/useAudioEnhancementsStore';

describe('RELAX Phase 11 Audio Enhancements UI & Store', () => {
  beforeEach(() => {
    useAudioEnhancementsStore.getState().resetAll();
  });

  it('applies presets and updates equalizer bands in store', () => {
    const store = useAudioEnhancementsStore.getState();
    store.selectPreset('bass_boost');
    expect(useAudioEnhancementsStore.getState().settings.presetId).toBe('bass_boost');
    expect(useAudioEnhancementsStore.getState().settings.bands[0]).toBe(6);

    store.setEqualizerBand(0, 15); // clamped to +12 dB
    expect(useAudioEnhancementsStore.getState().settings.bands[0]).toBe(12);
    expect(useAudioEnhancementsStore.getState().settings.presetId).toBe('custom');
  });

  it('renders the 10-band EqualizerPanel with monochrome SVG response curve', () => {
    render(
      <MemoryRouter>
        <EqualizerPanel />
      </MemoryRouter>,
    );

    expect(screen.getByRole('img', { name: 'Equalizer frequency response curve' })).toBeInTheDocument();
    expect(screen.getByLabelText('31 Hz gain')).toBeInTheDocument();
    expect(screen.getByLabelText('16000 Hz gain')).toBeInTheDocument();
    expect(screen.getByLabelText('Preamp Gain')).toBeInTheDocument();
  });
});
