export interface VisualizerSampleFrame {
  bands: number[]; // Normalized 0..1 frequency spectrum
  waveform: number[]; // Normalized -1..1 time domain
  peak: number; // 0..1
}

export class AudioVisualizerEngine {
  private freqBuffer: Uint8Array<ArrayBuffer> | null = null;
  private timeBuffer: Uint8Array<ArrayBuffer> | null = null;

  sample(analyser: AnalyserNode | null, bandCount = 24): VisualizerSampleFrame | null {
    if (!analyser) return null;

    if (!this.freqBuffer || this.freqBuffer.length !== analyser.frequencyBinCount) {
      this.freqBuffer = new Uint8Array(analyser.frequencyBinCount);
    }
    if (!this.timeBuffer || this.timeBuffer.length !== analyser.fftSize) {
      this.timeBuffer = new Uint8Array(analyser.fftSize);
    }

    analyser.getByteFrequencyData(this.freqBuffer);
    analyser.getByteTimeDomainData(this.timeBuffer);

    const bands: number[] = [];
    const usableBins = Math.max(1, Math.floor(this.freqBuffer.length * 0.75));
    const step = Math.max(1, Math.floor(usableBins / bandCount));
    for (let i = 0; i < bandCount; i++) {
      let sum = 0;
      const start = i * step;
      const end = Math.min(usableBins, start + step);
      for (let j = start; j < end; j++) {
        sum += this.freqBuffer[j] ?? 0;
      }
      const avg = end > start ? sum / (end - start) : 0;
      bands.push(Math.min(1, Math.max(0, avg / 255)));
    }

    const waveform: number[] = [];
    const waveStep = Math.max(1, Math.floor(this.timeBuffer.length / 64));
    let peak = 0;
    for (let i = 0; i < this.timeBuffer.length; i += waveStep) {
      const normalized = ((this.timeBuffer[i] ?? 128) - 128) / 128;
      if (Math.abs(normalized) > peak) peak = Math.abs(normalized);
      waveform.push(normalized);
    }

    return { bands, waveform, peak };
  }
}
