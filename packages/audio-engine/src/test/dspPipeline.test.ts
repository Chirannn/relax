import { describe, expect, it } from 'vitest';
import { EQ_BAND_FREQUENCIES } from '@relax/shared-types';
import {
  AudioCapabilityManager,
  AudioProfileManager,
  BUILTIN_EQ_PRESETS,
  CrossfadeManager,
  DspPipeline,
  NormalizationEngine,
  clampGainDb,
  createDefaultAudioEnhancementSettings,
  validateImportedPreset,
} from '../index';

function createMockAudioContext(sampleRate = 48000): BaseAudioContext {
  const makeParam = (initial = 0) => ({
    value: initial,
    setTargetAtTime(v: number) {
      this.value = v;
    },
  });
  const makeNode = (extra: Record<string, unknown> = {}) => ({
    connect: () => ({}),
    disconnect: () => {},
    ...extra,
  });

  return {
    sampleRate,
    currentTime: 0,
    destination: makeNode(),
    createGain: () => makeNode({ gain: makeParam(1) }),
    createBiquadFilter: () =>
      makeNode({
        type: 'peaking',
        frequency: makeParam(1000),
        Q: makeParam(1.414),
        gain: makeParam(0),
        getFrequencyResponse(freqs: Float32Array, mag: Float32Array) {
          for (let i = 0; i < freqs.length; i++) mag[i] = 1;
        },
      }),
    createStereoPanner: () =>
      makeNode({
        pan: makeParam(0),
        channelCount: 2,
        channelCountMode: 'max',
        channelInterpretation: 'speakers',
      }),
    createDynamicsCompressor: () =>
      makeNode({
        threshold: makeParam(0),
        knee: makeParam(0),
        ratio: makeParam(1),
        attack: makeParam(0.01),
        release: makeParam(0.25),
      }),
    createAnalyser: () =>
      makeNode({
        fftSize: 1024,
        frequencyBinCount: 512,
        smoothingTimeConstant: 0.78,
        getFloatTimeDomainData(buf: Float32Array) {
          // Synthetic 0.5 peak sine-like sample
          for (let i = 0; i < buf.length; i++) {
            buf[i] = 0.5 * Math.sin((i / buf.length) * Math.PI * 2);
          }
        },
      }),
  } as unknown as BaseAudioContext;
}

describe('Phase 11 DSP Pipeline & Audio Enhancements', () => {
  it('provides 20 built-in presets and validates imported presets', () => {
    expect(BUILTIN_EQ_PRESETS.length).toBe(20);
    expect(clampGainDb(18)).toBe(12);
    expect(clampGainDb(-18)).toBe(-12);

    const imported = validateImportedPreset({
      name: 'Studio Monochrome',
      bands: [2, 1, 0, -1, 0, 1, 2, 3, 2, 1],
      preampDb: -1.5,
    });
    expect(imported.bands).toHaveLength(10);
    expect(imported.preampDb).toBe(-1.5);
    expect(() => validateImportedPreset({ name: 'Bad', bands: [1, 2] })).toThrow();
  });

  it('computes LUFS/ReplayGain normalization with peak protection and no double-normalization', () => {
    const norm = new NormalizationEngine();
    const off = norm.computeGain('off', { measuredIntegratedLufs: -20 });
    expect(off.applied).toBe(false);
    expect(off.gainDb).toBe(0);

    const normal = norm.computeGain('normal', { measuredIntegratedLufs: -20, trackPeakLinear: 0.9 });
    expect(normal.applied).toBe(true);
    // Peak 0.9 limits max safe gain to ~0.415 dB
    expect(normal.gainDb).toBeLessThanOrEqual(0.5);

    const skipped = norm.computeGain('loud', {
      measuredIntegratedLufs: -20,
      providerAlreadyNormalized: true,
    });
    expect(skipped.applied).toBe(false);
  });

  it('computes equal-power crossfade curves and respects restricted streams', () => {
    const cf = new CrossfadeManager();
    cf.setDurationSeconds(6);
    expect(cf.getDurationSeconds()).toBe(6);

    for (const t of [0, 0.25, 0.5, 0.75, 1]) {
      const pt = cf.computeEqualPowerGains(t);
      expect(pt.outGain ** 2 + pt.inGain ** 2).toBeCloseTo(1, 5);
    }

    const restricted = cf.canCrossfade(
      {
        id: 't1',
        title: 'A',
        artists: [],
        durationMs: 180000,
        sourceType: 'stream',
        providerId: 'x',
        sourceUri: 'https://example.com/a.mp3',
        isPlayable: false,
      },
      {
        id: 't2',
        title: 'B',
        artists: [],
        durationMs: 180000,
        sourceType: 'local',
        providerId: 'local',
        sourceUri: 'local://b.flac',
        isPlayable: true,
      }
    );
    expect(restricted).toBe(false);
  });

  it('disables Nyquist-exceeding EQ bands and computes automatic headroom reduction', () => {
    // At 22050 Hz sample rate, Nyquist * 0.45 = 9922.5 Hz -> 16000 Hz band must be disabled
    const ctx = createMockAudioContext(22050);
    const dsp = new DspPipeline(ctx);
    const settings = createDefaultAudioEnhancementSettings();
    settings.equalizerEnabled = true;
    settings.bands = [6, 5, 4, 0, 0, 0, 0, 0, 0, 6];
    dsp.applySettings(settings);

    const metrics = dsp.getMetrics();
    expect(metrics.sampleRateHz).toBe(22050);
    expect(metrics.disabledBands).toContain(16000);
    expect(metrics.headroomReductionDb).toBeGreaterThan(0);
    expect(metrics.peakLevelDb).toBeCloseTo(-6.02, 1);
    expect(metrics.clippingDetected).toBe(false);

    const response = dsp.computeFrequencyResponse(EQ_BAND_FREQUENCIES);
    expect(response).toHaveLength(10);
    dsp.dispose();
  });

  it('detects capabilities accurately and blocks DSP for protected provider SDK streams', () => {
    const caps = new AudioCapabilityManager();
    const restricted = caps.detect({ webAudioSupported: true, hasProtectedSdkStream: true });
    expect(restricted.equalizer).toBe(false);
    expect(restricted.visualizer).toBe(false);
    expect(restricted.crossfade).toBe(false);

    const profMgr = new AudioProfileManager();
    const custom = profMgr.createCustomProfile('Late Night', createDefaultAudioEnhancementSettings());
    expect(custom.isBuiltin).toBe(false);
    expect(custom.name).toBe('Late Night');
  });
});
