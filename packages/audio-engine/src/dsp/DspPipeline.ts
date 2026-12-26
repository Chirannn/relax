import {
  EQ_BAND_FREQUENCIES,
  type AudioEnhancementSettings,
} from '@relax/shared-types';
import { clampGainDb } from './EqualizerPresets';

export interface DspRuntimeMetrics {
  sampleRateHz: number;
  headroomReductionDb: number;
  peakLevelDb: number | null;
  clippingDetected: boolean;
  processingLatencyMs: number | null;
  disabledBands: number[];
}

export class DspPipeline {
  private readonly inputGain: GainNode;
  private readonly normGain: GainNode;
  private readonly eqFilters: BiquadFilterNode[];
  private readonly bassFilter: BiquadFilterNode;
  private readonly trebleFilter: BiquadFilterNode;
  private readonly panner: StereoPannerNode;
  private readonly compressor: DynamicsCompressorNode;
  private readonly limiter: DynamicsCompressorNode;
  private readonly analyser: AnalyserNode;
  private readonly masterGain: GainNode;

  private headroomReductionDb = 0;
  private normalizationGainDb = 0;
  private disabledBands: number[] = [];
  private timeDomainBuffer: Float32Array<ArrayBuffer> | null = null;

  constructor(private readonly ctx: BaseAudioContext) {
    this.inputGain = ctx.createGain();
    this.normGain = ctx.createGain();

    this.eqFilters = EQ_BAND_FREQUENCIES.map((freq) => {
      const filter = ctx.createBiquadFilter();
      filter.type = 'peaking';
      filter.frequency.value = freq;
      filter.Q.value = 1.414;
      filter.gain.value = 0;
      return filter;
    });

    this.bassFilter = ctx.createBiquadFilter();
    this.bassFilter.type = 'lowshelf';
    this.bassFilter.frequency.value = 110;
    this.bassFilter.gain.value = 0;

    this.trebleFilter = ctx.createBiquadFilter();
    this.trebleFilter.type = 'highshelf';
    this.trebleFilter.frequency.value = 6000;
    this.trebleFilter.gain.value = 0;

    this.panner = ctx.createStereoPanner();
    this.panner.pan.value = 0;

    this.compressor = ctx.createDynamicsCompressor();
    this.compressor.threshold.value = 0;
    this.compressor.ratio.value = 1;

    // Output peak limiter at -0.5 dBFS
    this.limiter = ctx.createDynamicsCompressor();
    this.limiter.threshold.value = -0.5;
    this.limiter.knee.value = 0;
    this.limiter.ratio.value = 20;
    this.limiter.attack.value = 0.001;
    this.limiter.release.value = 0.05;

    this.analyser = ctx.createAnalyser();
    this.analyser.fftSize = 1024;
    this.analyser.smoothingTimeConstant = 0.78;

    this.masterGain = ctx.createGain();
    this.masterGain.gain.value = 1;

    this.connectGraph();
  }

  private connectGraph(): void {
    let head: AudioNode = this.inputGain;
    head.connect(this.normGain);
    head = this.normGain;

    for (const eq of this.eqFilters) {
      head.connect(eq);
      head = eq;
    }

    head.connect(this.bassFilter);
    this.bassFilter.connect(this.trebleFilter);
    this.trebleFilter.connect(this.panner);
    this.panner.connect(this.compressor);
    this.compressor.connect(this.limiter);
    this.limiter.connect(this.analyser);
    this.analyser.connect(this.masterGain);
    this.masterGain.connect(this.ctx.destination);
  }

  getInputNode(): AudioNode {
    return this.inputGain;
  }

  getAnalyserNode(): AnalyserNode {
    return this.analyser;
  }

  setMasterVolume(volume: number, muted: boolean): void {
    const target = muted ? 0 : Math.max(0, Math.min(1, volume));
    this.smoothParam(this.masterGain.gain, target);
  }

  setNormalizationGainDb(gainDb: number): void {
    this.normalizationGainDb = Math.max(-15, Math.min(9, gainDb));
    const linear = Math.pow(10, this.normalizationGainDb / 20);
    this.smoothParam(this.normGain.gain, linear);
  }

  applySettings(settings: AudioEnhancementSettings): void {
    const now = this.ctx.currentTime;
    const nyquistLimit = this.ctx.sampleRate * 0.45;
    this.disabledBands = [];

    if (settings.dspBypass) {
      this.headroomReductionDb = 0;
      this.smoothParam(this.inputGain.gain, 1, now);
      this.smoothParam(this.normGain.gain, 1, now);
      this.eqFilters.forEach((f) => this.smoothParam(f.gain, 0, now));
      this.smoothParam(this.bassFilter.gain, 0, now);
      this.smoothParam(this.trebleFilter.gain, 0, now);
      this.smoothParam(this.panner.pan, 0, now);
      this.panner.channelCountMode = 'max';
      this.panner.channelInterpretation = 'speakers';
      this.smoothParam(this.compressor.threshold, 0, now);
      this.smoothParam(this.compressor.ratio, 1, now);
      return;
    }

    // Equalizer bands
    let maxPositiveBoost = 0;
    this.eqFilters.forEach((filter, idx) => {
      const freq = EQ_BAND_FREQUENCIES[idx];
      if (freq >= nyquistLimit) {
        this.disabledBands.push(freq);
        this.smoothParam(filter.gain, 0, now);
        return;
      }
      const gain = settings.equalizerEnabled ? clampGainDb(settings.bands[idx] ?? 0) : 0;
      if (gain > maxPositiveBoost) maxPositiveBoost = gain;
      this.smoothParam(filter.gain, gain, now);
    });

    // Bass & Treble tone controls
    const bassDb = clampGainDb(settings.tone.bassDb);
    const trebleDb = clampGainDb(settings.tone.trebleDb);
    this.smoothParam(this.bassFilter.gain, bassDb, now);
    this.smoothParam(this.trebleFilter.gain, trebleDb, now);
    if (bassDb > maxPositiveBoost) maxPositiveBoost = bassDb;
    if (trebleDb > maxPositiveBoost) maxPositiveBoost = trebleDb;

    // Preamp + Auto Headroom protection
    const preamp = clampGainDb(settings.preampDb);
    const headroomReduction = settings.autoHeadroom && maxPositiveBoost > 0 ? Math.min(9, maxPositiveBoost * 0.65) : 0;
    this.headroomReductionDb = Math.round(headroomReduction * 100) / 100;
    const effectiveInputDb = preamp - this.headroomReductionDb;
    this.smoothParam(this.inputGain.gain, Math.pow(10, effectiveInputDb / 20), now);

    // Stereo balance & Mono conversion
    const pan = settings.monoAudio ? 0 : Math.max(-1, Math.min(1, settings.stereoBalance));
    this.smoothParam(this.panner.pan, pan, now);
    if (settings.monoAudio) {
      this.panner.channelCount = 1;
      this.panner.channelCountMode = 'explicit';
      this.panner.channelInterpretation = 'speakers';
    } else {
      this.panner.channelCount = 2;
      this.panner.channelCountMode = 'max';
    }

    // Dynamics Compressor
    if (settings.dynamics.enabled && settings.dynamics.preset !== 'off') {
      this.smoothParam(this.compressor.threshold, settings.dynamics.thresholdDb, now);
      this.smoothParam(this.compressor.ratio, Math.max(1, Math.min(20, settings.dynamics.ratio)), now);
      this.smoothParam(this.compressor.attack, Math.max(0, Math.min(1, settings.dynamics.attackSec)), now);
      this.smoothParam(this.compressor.release, Math.max(0.01, Math.min(1, settings.dynamics.releaseSec)), now);
    } else {
      this.smoothParam(this.compressor.threshold, 0, now);
      this.smoothParam(this.compressor.ratio, 1, now);
    }

    // Visualizer FFT size by performance mode
    const desiredFft =
      settings.performanceMode === 'battery_saver'
        ? 256
        : settings.performanceMode === 'high_quality'
          ? 2048
          : 1024;
    if (this.analyser.fftSize !== desiredFft) {
      this.analyser.fftSize = desiredFft;
      this.timeDomainBuffer = null;
    }
  }

  private smoothParam(param: AudioParam, value: number, time = this.ctx.currentTime): void {
    try {
      param.setTargetAtTime(value, time, 0.015);
    } catch {
      param.value = value;
    }
  }

  /**
   * Computes combined magnitude response in dB across 10 bands for the monochrome EQ curve.
   */
  computeFrequencyResponse(frequencies: readonly number[]): number[] {
    const freqArray = new Float32Array(frequencies);
    const magOut = new Float32Array(frequencies.length);
    const phaseOut = new Float32Array(frequencies.length);
    const totalDb = new Array<number>(frequencies.length).fill(0);

    for (const filter of [...this.eqFilters, this.bassFilter, this.trebleFilter]) {
      filter.getFrequencyResponse(freqArray, magOut, phaseOut);
      for (let i = 0; i < frequencies.length; i++) {
        const mag = Math.max(1e-6, magOut[i] ?? 1);
        totalDb[i] += 20 * Math.log10(mag);
      }
    }
    return totalDb.map((v) => Math.round(v * 100) / 100);
  }

  getMetrics(): DspRuntimeMetrics {
    if (!this.timeDomainBuffer || this.timeDomainBuffer.length !== this.analyser.fftSize) {
      this.timeDomainBuffer = new Float32Array(this.analyser.fftSize);
    }
    let peak = 0;
    try {
      this.analyser.getFloatTimeDomainData(this.timeDomainBuffer);
      for (let i = 0; i < this.timeDomainBuffer.length; i++) {
        const abs = Math.abs(this.timeDomainBuffer[i] ?? 0);
        if (abs > peak) peak = abs;
      }
    } catch {
      peak = 0;
    }

    const peakLevelDb = peak > 0 ? Math.round(20 * Math.log10(peak) * 100) / 100 : null;
    const baseLatency =
      'baseLatency' in this.ctx && typeof (this.ctx as AudioContext).baseLatency === 'number'
        ? Math.round((this.ctx as AudioContext).baseLatency * 1000 * 100) / 100
        : null;

    return {
      sampleRateHz: this.ctx.sampleRate,
      headroomReductionDb: this.headroomReductionDb,
      peakLevelDb,
      clippingDetected: peak >= 0.99,
      processingLatencyMs: baseLatency,
      disabledBands: [...this.disabledBands],
    };
  }

  dispose(): void {
    try {
      this.inputGain.disconnect();
      this.normGain.disconnect();
      this.eqFilters.forEach((f) => f.disconnect());
      this.bassFilter.disconnect();
      this.trebleFilter.disconnect();
      this.panner.disconnect();
      this.compressor.disconnect();
      this.limiter.disconnect();
      this.analyser.disconnect();
      this.masterGain.disconnect();
    } catch {
      // ignore disconnect errors during teardown
    }
  }
}
