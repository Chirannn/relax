import type { AudioCapabilities, Track } from '@relax/shared-types';

export class AudioCapabilityManager {
  detect(options: {
    track?: Track | null;
    webAudioSupported?: boolean;
    sinkIdSupported?: boolean;
    hasProtectedSdkStream?: boolean;
  } = {}): AudioCapabilities {
    const webAudio =
      options.webAudioSupported ??
      (typeof window !== 'undefined' &&
        (typeof window.AudioContext !== 'undefined' ||
          typeof (window as unknown as { webkitAudioContext?: unknown }).webkitAudioContext !== 'undefined'));

    const sinkId =
      options.sinkIdSupported ??
      (typeof HTMLMediaElement !== 'undefined' &&
        'setSinkId' in HTMLMediaElement.prototype);

    const protectedStream = Boolean(options.hasProtectedSdkStream);
    const dspAvailable = webAudio && !protectedStream;
    const isLocal = options.track?.sourceType === 'local' || options.track?.sourceType === 'offline_licensed';

    let reason: string | undefined;
    if (protectedStream) {
      reason = 'Protected provider SDK playback restricts direct Web Audio DSP access.';
    } else if (!webAudio) {
      reason = 'Web Audio API is unavailable in this runtime environment.';
    }

    return {
      equalizer: dspAvailable,
      bassControl: dspAvailable,
      trebleControl: dspAvailable,
      stereoBalance: dspAvailable,
      monoAudio: dspAvailable,
      normalization: dspAvailable,
      compression: dspAvailable,
      crossfade: !protectedStream,
      gaplessPlayback: isLocal ? 'reduced_gap' : 'reduced_gap',
      playbackSpeed: true,
      pitchPreservation:
        typeof HTMLMediaElement !== 'undefined' &&
        'preservesPitch' in HTMLMediaElement.prototype,
      visualizer: dspAvailable,
      outputDeviceSelection: sinkId,
      losslessDecoding: true,
      hiResDecoding: false, // Browser HTMLAudio/WebAudio resamples to OS mixer rate
      directOutput: false, // Requires Phase 18 native WASAPI/CoreAudio/ALSA bridge
      reason,
    };
  }
}
