export type PlaybackEngineKind = 'native_media3' | 'youtube_iframe' | 'html5_web';

export interface PlaybackDiagnosticEntry {
  timestamp: string;
  event:
    | 'PLAY_START'
    | 'NATIVE_FAILED'
    | 'LIFECYCLE_HIDDEN'
    | 'LIFECYCLE_VISIBLE'
    | 'FOCUS_CHANGE'
    | 'INTERRUPTION'
    | 'NATIVE_RECONNECTED'
    | 'PERMISSION_CHECK'
    | 'BACKGROUND_TEST';
  trackId?: string;
  providerId?: string;
  audioFormat?: string;
  engine: PlaybackEngineKind;
  nativePluginAvailable: boolean;
  reason?: string;
}

const MAX_DIAGNOSTIC_ENTRIES = 100;
const diagnosticBuffer: PlaybackDiagnosticEntry[] = [];

export function recordPlaybackDiagnostic(
  entry: Omit<PlaybackDiagnosticEntry, 'timestamp'>,
): PlaybackDiagnosticEntry {
  const fullEntry: PlaybackDiagnosticEntry = {
    ...entry,
    timestamp: new Date().toISOString(),
  };
  diagnosticBuffer.unshift(fullEntry);
  if (diagnosticBuffer.length > MAX_DIAGNOSTIC_ENTRIES) {
    diagnosticBuffer.length = MAX_DIAGNOSTIC_ENTRIES;
  }
  if (typeof window !== 'undefined') {
    (window as unknown as { __RELAX_PLAYBACK_DIAGNOSTICS__?: PlaybackDiagnosticEntry[] })
      .__RELAX_PLAYBACK_DIAGNOSTICS__ = diagnosticBuffer;
  }
  // Safe diagnostic logging (never logs auth tokens or stream URLs)
  console.info('[RELAX Playback]', JSON.stringify(fullEntry));
  return fullEntry;
}

export function getPlaybackDiagnostics(): readonly PlaybackDiagnosticEntry[] {
  return diagnosticBuffer;
}
