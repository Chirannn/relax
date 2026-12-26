import type { AudioOutputDevice } from '@relax/shared-types';

export class AudioOutputManager {
  async listOutputDevices(): Promise<AudioOutputDevice[]> {
    if (
      typeof navigator === 'undefined' ||
      !navigator.mediaDevices ||
      typeof navigator.mediaDevices.enumerateDevices !== 'function'
    ) {
      return [{ deviceId: 'default', label: 'System Default Audio Output', isDefault: true }];
    }

    try {
      const devices = await navigator.mediaDevices.enumerateDevices();
      const outputs = devices
        .filter((d) => d.kind === 'audiooutput')
        .map((d, idx) => ({
          deviceId: d.deviceId || `output-${idx}`,
          label: d.label || (d.deviceId === 'default' ? 'System Default Audio Output' : `Audio Output ${idx + 1}`),
          isDefault: d.deviceId === 'default' || idx === 0,
        }));

      return outputs.length > 0
        ? outputs
        : [{ deviceId: 'default', label: 'System Default Audio Output', isDefault: true }];
    } catch {
      return [{ deviceId: 'default', label: 'System Default Audio Output', isDefault: true }];
    }
  }

  async applyOutputDevice(element: HTMLAudioElement | null, deviceId: string): Promise<boolean> {
    if (!element) return false;
    const sinkCapable = element as HTMLAudioElement & {
      setSinkId?: (id: string) => Promise<void>;
    };
    if (typeof sinkCapable.setSinkId !== 'function') {
      return false;
    }
    try {
      await sinkCapable.setSinkId(deviceId || 'default');
      return true;
    } catch {
      return false;
    }
  }
}
