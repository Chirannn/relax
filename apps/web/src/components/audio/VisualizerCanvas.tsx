import { useEffect, useRef, useState } from 'react';
import { AudioVisualizerEngine } from '@relax/audio-engine';
import { AudioVisualizer } from '@relax/ui';
import { useAudioEnhancementsStore } from '../../store/useAudioEnhancementsStore';
import { playbackController, usePlayerShellStore } from '../../store/usePlayerShellStore';

const engine = new AudioVisualizerEngine();

export function VisualizerCanvas({ className = '' }: { className?: string }) {
  const { isPlaying } = usePlayerShellStore();
  const { settings, capabilities } = useAudioEnhancementsStore();
  const [levels, setLevels] = useState<number[]>([]);
  const [peak, setPeak] = useState(0);
  const rafRef = useRef<number | null>(null);

  const reducedMotion =
    typeof window !== 'undefined' &&
    window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

  const active =
    isPlaying &&
    settings.visualizerEnabled &&
    capabilities.visualizer &&
    !reducedMotion;

  useEffect(() => {
    if (!active) {
      setLevels([]);
      setPeak(0);
      return;
    }

    const frameIntervalMs =
      settings.performanceMode === 'battery_saver'
        ? 50
        : settings.performanceMode === 'high_quality'
          ? 16
          : 33;
    let lastTick = 0;

    const tick = (now: number) => {
      if (typeof document !== 'undefined' && document.hidden) {
        rafRef.current = requestAnimationFrame(tick);
        return;
      }
      if (now - lastTick >= frameIntervalMs) {
        lastTick = now;
        const analyser = playbackController.engine.getAnalyserNode();
        const frame = engine.sample(analyser, 24);
        if (frame) {
          if (settings.visualizerMode === 'waveform' || settings.visualizerMode === 'oscilloscope') {
            setLevels(frame.waveform.slice(0, 24).map((v) => Math.abs(v)));
          } else if (settings.visualizerMode === 'peak_meters' || settings.visualizerMode === 'channel_meters') {
            setLevels([frame.peak, frame.peak * 0.92]);
          } else {
            setLevels(frame.bands);
          }
          setPeak(frame.peak);
        }
      }
      rafRef.current = requestAnimationFrame(tick);
    };

    rafRef.current = requestAnimationFrame(tick);
    return () => {
      if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
    };
  }, [active, settings.performanceMode, settings.visualizerMode]);

  if (!capabilities.visualizer || !settings.visualizerEnabled) {
    return (
      <div className={`text-xs text-relax-text-muted ${className}`}>
        {capabilities.visualizer ? 'Visualizer disabled' : 'Visualizer unavailable for this source'}
      </div>
    );
  }

  return (
    <div className={`flex items-center gap-3 ${className}`}>
      <AudioVisualizer
        levels={levels}
        isPlaying={isPlaying}
        barCount={settings.visualizerMode === 'peak_meters' || settings.visualizerMode === 'channel_meters' ? 2 : 24}
        className="w-full"
      />
      <span className="text-[11px] font-mono text-relax-text-secondary shrink-0">
        {Math.round(peak * 100)}%
      </span>
    </div>
  );
}
