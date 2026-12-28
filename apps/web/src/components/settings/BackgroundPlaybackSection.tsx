import { useCallback, useEffect, useState } from 'react';
import { Badge, Button, Divider } from '@relax/ui';
import {
  getBackgroundCapabilities,
  setFloatingShortcut,
  openBackgroundAppSettings,
  openBackgroundBatterySettings,
  openBackgroundNotificationSettings,
  requestBackgroundNotificationPermission,
  runBackgroundPlaybackTest,
  type BackgroundCapabilitySnapshot,
} from '../../services/backgroundPermissions';
import { getPlaybackDiagnostics, type PlaybackDiagnosticEntry } from '../../services/playbackDiagnostics';
import { getSourceCapabilities } from '../../services/sourceCapabilities';
import { usePlayerShellStore } from '../../store/usePlayerShellStore';

function formatBoolStatus(value: boolean | null, trueLabel = 'Enabled', falseLabel = 'Disabled'): string {
  if (value === true) return trueLabel;
  if (value === false) return falseLabel;
  return 'Unknown';
}

function formatPlaybackState(state: number | null): string {
  switch (state) {
    case 1:
      return 'IDLE (1)';
    case 2:
      return 'BUFFERING (2)';
    case 3:
      return 'READY (3)';
    case 4:
      return 'ENDED (4)';
    case 0:
      return 'UNINITIALIZED (0)';
    default:
      return 'Unknown';
  }
}

export function BackgroundPlaybackSection() {
  const [capabilities, setCapabilities] = useState<BackgroundCapabilitySnapshot | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [diagnostics, setDiagnostics] = useState<readonly PlaybackDiagnosticEntry[]>([]);
  const [showDiagnostics, setShowDiagnostics] = useState(false);
  const [testing, setTesting] = useState(false);

  const currentTrack = usePlayerShellStore((s) => s.currentTrack);
  const isPlaying = usePlayerShellStore((s) => s.isPlaying);
  const activeEngine = usePlayerShellStore((s) => s.activeEngine);
  const lastRoutingReason = usePlayerShellStore((s) => s.lastRoutingReason);

  const refreshCapabilities = useCallback(async () => {
    const cap = await getBackgroundCapabilities();
    setCapabilities(cap);
  }, []);

  useEffect(() => {
    void refreshCapabilities();
    const onFocus = () => {
      void refreshCapabilities();
    };
    const onVisibility = () => {
      if (document.visibilityState === 'visible') {
        void refreshCapabilities();
      }
    };
    window.addEventListener('focus', onFocus);
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      window.removeEventListener('focus', onFocus);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [refreshCapabilities]);

  const currentTrackCapability = currentTrack ? getSourceCapabilities(currentTrack) : null;
  const currentEngineLabel =
    activeEngine === 'native_media3'
      ? 'Native Media3'
      : activeEngine === 'youtube_iframe'
        ? 'YouTube Embedded (Foreground Only)'
        : activeEngine === 'html5_web'
          ? 'HTML5 Web Audio'
          : capabilities?.nativeMedia3Available
            ? 'Native Media3 (Idle)'
            : 'Idle';

  const currentTrackSupportLabel = !currentTrack
    ? 'No active track'
    : currentTrackCapability?.supportsBackground
      ? 'Background playback eligible'
      : 'Foreground only (YouTube policy)';

  const [changingBubble, setChangingBubble] = useState(false);
  const changeBubble = async (enabled: boolean) => {
    setChangingBubble(true);
    setStatusMessage(null);
    try {
      await setFloatingShortcut(enabled);
      await refreshCapabilities();
    } catch (error) {
      setStatusMessage(error instanceof Error ? error.message : 'Could not change the shortcut.');
    } finally {
      setChangingBubble(false);
    }
  };

  const handleEnableNotifications = async () => {
    setStatusMessage(null);
    const res = await requestBackgroundNotificationPermission(true);
    await refreshCapabilities();
    if (!res) {
      setStatusMessage('Notification permission controls are only available inside the Android app.');
      return;
    }
    if (res.granted) {
      setStatusMessage('Notifications and playback notification channel are enabled.');
    } else if (res.status === 'permanently_denied') {
      await openBackgroundNotificationSettings(false);
      setStatusMessage('Notification permission was denied. Opened Android notification settings.');
    } else {
      setStatusMessage('Notifications remain disabled. Enable them in Android Settings to show media controls.');
    }
  };

  const handleBatterySettings = async () => {
    setStatusMessage(null);
    const opened = await openBackgroundBatterySettings();
    if (!opened) {
      setStatusMessage('Battery optimization settings are only available inside the Android app.');
    } else {
      setStatusMessage('Opened Android battery optimization settings. Returning to RELAX will recheck status.');
    }
  };

  const handleAppSettings = async () => {
    setStatusMessage(null);
    const opened = await openBackgroundAppSettings();
    if (!opened) {
      setStatusMessage('App settings intent is only available inside the Android app.');
    }
  };

  const handleTestPlayback = async () => {
    setTesting(true);
    setStatusMessage(null);
    try {
      const result = await runBackgroundPlaybackTest();
      setCapabilities(result.snapshot);
      setStatusMessage(result.message);
    } finally {
      setTesting(false);
    }
  };

  const handleDiagnose = () => {
    setDiagnostics(getPlaybackDiagnostics());
    setShowDiagnostics((prev) => !prev);
  };

  return (
    <>
      <Divider />
      <div className="space-y-4 text-sm" data-testid="background-playback-section">
        <div className="flex items-center justify-between gap-2">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-relax-text-muted">
              Background Playback
            </p>
            <p className="text-xs text-relax-text-secondary mt-0.5">
              Monitor Android Media3 service, notification channel, and battery restrictions.
            </p>
          </div>
          {capabilities?.isVivo && <Badge variant="outline">Vivo / Funtouch OS</Badge>}
        </div>

        {typeof capabilities?.bubbleEnabled === 'boolean' && (
          <div className="border border-relax-border rounded-xl p-4 space-y-3">
            <div className="flex items-center gap-3">
              <span aria-hidden="true" className="grid place-items-center w-10 h-10 rounded-full border border-white bg-black text-white font-bold">R</span>
              <div>
                <p className="font-semibold">Floating RELAX</p>
                <p className="text-xs text-relax-text-secondary" role="status">
                  {!capabilities.bubbleEnabled ? 'Off' : capabilities.bubbleAllowed ? 'On' : 'Permission needed'}
                </p>
              </div>
            </div>
            <p className="text-xs text-relax-text-secondary">
              Show a small shortcut over other apps when you leave RELAX. Drag it to either edge,
              tap to return, or swipe RELAX away in Recents to dismiss it.
            </p>
            {!capabilities.bubbleAllowed && (
              <p className="text-xs">Choose RELAX in Android settings and allow Display over other apps.</p>
            )}
            <div className="flex flex-wrap gap-2">
              {(!capabilities.bubbleEnabled || !capabilities.bubbleAllowed) && (
                <Button size="sm" disabled={changingBubble} onClick={() => void changeBubble(true)}>
                  {capabilities.bubbleEnabled ? 'Open permission settings' : 'Enable floating shortcut'}
                </Button>
              )}
              {capabilities.bubbleEnabled && (
                <Button variant="outline" size="sm" disabled={changingBubble} onClick={() => void changeBubble(false)}>
                  Turn off shortcut
                </Button>
              )}
            </div>
          </div>
        )}
        {capabilities?.isNativeAndroid && (
          <div className="space-y-1">
            <p className="font-semibold">Notification player</p>
            <p className="text-xs text-relax-text-secondary">
              Play a local song and pull down the notification shade to pause, resume or skip
              through your queue. YouTube playback pauses when you leave RELAX.
            </p>
          </div>
        )}

        <div className="border border-relax-border p-3 space-y-2 text-xs">
          <div className="flex justify-between gap-2">
            <span className="text-relax-text-secondary">Current track title</span>
            <span className="text-relax-text font-medium truncate max-w-[60%]">
              {currentTrack?.title ?? (capabilities?.currentTitle || 'None')}
            </span>
          </div>
          <div className="flex justify-between gap-2">
            <span className="text-relax-text-secondary">Provider name</span>
            <span className="text-relax-text font-medium">{currentTrack?.providerId ?? 'None'}</span>
          </div>
          <div className="flex justify-between gap-2">
            <span className="text-relax-text-secondary">Audio format</span>
            <span className="text-relax-text font-medium">{currentTrack?.audioFormat ?? 'None'}</span>
          </div>
          <div className="flex justify-between gap-2">
            <span className="text-relax-text-secondary">Actual active playback engine</span>
            <span className="text-relax-text font-medium">
              {currentEngineLabel}
              {isPlaying ? ' (Playing)' : ''}
            </span>
          </div>
          <div className="flex justify-between gap-2">
            <span className="text-relax-text-secondary">Native MediaController connection</span>
            <span className="text-relax-text font-medium">
              {formatBoolStatus(capabilities?.controllerReady ?? null, 'Connected', 'Disconnected')}
            </span>
          </div>
          <div className="flex justify-between gap-2">
            <span className="text-relax-text-secondary">Native player state</span>
            <span className="text-relax-text font-medium">
              {formatPlaybackState(capabilities?.playbackState ?? null)}
              {capabilities?.nativeIsPlaying ? ' · Playing' : ''}
            </span>
          </div>
          <div className="flex justify-between gap-2">
            <span className="text-relax-text-secondary">Native media item count</span>
            <span className="text-relax-text font-medium">
              {capabilities?.mediaItemCount !== null && capabilities?.mediaItemCount !== undefined
                ? capabilities.mediaItemCount
                : 'Unknown'}
            </span>
          </div>
          <div className="flex justify-between gap-2">
            <span className="text-relax-text-secondary">Current native playback position</span>
            <span className="text-relax-text font-medium">
              {capabilities?.currentPositionMs !== null && capabilities?.currentPositionMs !== undefined
                ? `${Math.floor(capabilities.currentPositionMs / 1000)}s`
                : 'Unknown'}
            </span>
          </div>
          <div className="flex justify-between gap-2">
            <span className="text-relax-text-secondary">Foreground service status</span>
            <span className="text-relax-text font-medium">
              {formatBoolStatus(
                capabilities?.foregroundServiceActive ?? null,
                'Active',
                capabilities?.serviceRunning ? 'Service alive (inactive)' : 'Stopped',
              )}
            </span>
          </div>
          <div className="flex justify-between gap-2">
            <span className="text-relax-text-secondary">Notifications enabled</span>
            <span className="text-relax-text font-medium">
              {formatBoolStatus(capabilities?.notificationsEnabled ?? null)}
            </span>
          </div>
          <div className="flex justify-between gap-2">
            <span className="text-relax-text-secondary">Playback notification channel enabled</span>
            <span className="text-relax-text font-medium">
              {formatBoolStatus(capabilities?.channelEnabled ?? null)}
            </span>
          </div>
          <div className="flex justify-between gap-2">
            <span className="text-relax-text-secondary">Active notification visible</span>
            <span className="text-relax-text font-medium">
              {formatBoolStatus(capabilities?.activeNotificationVisible ?? null, 'Visible', 'None')}
            </span>
          </div>
          <div className="flex justify-between gap-2">
            <span className="text-relax-text-secondary">Battery optimization exemption</span>
            <span className="text-relax-text font-medium">
              {formatBoolStatus(capabilities?.ignoringBatteryOptimizations ?? null, 'Exempt', 'Restricted')}
            </span>
          </div>
          <div className="flex justify-between gap-2">
            <span className="text-relax-text-secondary">Native Media3 availability</span>
            <span className="text-relax-text font-medium">
              {capabilities?.nativeMedia3Available ? 'Available' : 'Unavailable'}
            </span>
          </div>
          <div className="flex justify-between gap-2">
            <span className="text-relax-text-secondary">Media service running</span>
            <span className="text-relax-text font-medium">
              {formatBoolStatus(capabilities?.serviceRunning ?? null, 'Running', 'Stopped')}
            </span>
          </div>
          <div className="flex justify-between gap-2">
            <span className="text-relax-text-secondary">Background playback support for current song</span>
            <span className="text-relax-text font-medium">{currentTrackSupportLabel}</span>
          </div>
          <div className="flex justify-between gap-2">
            <span className="text-relax-text-secondary">Fallback or rejection reason</span>
            <span className="text-relax-text font-medium text-right max-w-[60%]">
              {lastRoutingReason ?? 'None'}
            </span>
          </div>
          {capabilities?.isVivo && (
            <div className="flex justify-between gap-2">
              <span className="text-relax-text-secondary">OEM background activity restriction</span>
              <span className="text-relax-text font-medium">Unknown</span>
            </div>
          )}
        </div>

        {capabilities?.isVivo && (
          <div className="border border-relax-border p-3 space-y-1 text-xs text-relax-text-secondary">
            <p className="font-semibold text-relax-text">Vivo / Funtouch OS Background Power Guide</p>
            <p>
              Open <span className="text-relax-text font-medium">Open App Settings</span> →{' '}
              <span className="text-relax-text font-medium">Battery</span> →{' '}
              <span className="text-relax-text font-medium">Background power consumption management</span> and enable{' '}
              <span className="text-relax-text font-medium">Allow high background power usage</span>. Also check{' '}
              <span className="text-relax-text font-medium">Background activity management</span> to ensure RELAX is not restricted.
            </p>
          </div>
        )}

        {statusMessage && <p className="text-xs text-relax-text-secondary">{statusMessage}</p>}

        <div className="flex flex-wrap gap-2">
          <Button variant="outline" size="sm" onClick={() => void handleEnableNotifications()}>
            Enable Notifications
          </Button>
          <Button variant="outline" size="sm" onClick={() => void handleBatterySettings()}>
            Manage Battery Optimization
          </Button>
          <Button variant="outline" size="sm" onClick={() => void handleAppSettings()}>
            Open App Settings
          </Button>
          <Button variant="outline" size="sm" disabled={testing} onClick={() => void handleTestPlayback()}>
            {testing ? 'Testing...' : 'Test Background Playback'}
          </Button>
          <Button variant="outline" size="sm" onClick={handleDiagnose}>
            Diagnose Playback
          </Button>
        </div>

        {showDiagnostics && (
          <div className="border border-relax-border p-3 space-y-1.5 text-xs max-h-48 overflow-y-auto">
            <p className="font-semibold text-relax-text">Recent Playback Diagnostics ({diagnostics.length})</p>
            {diagnostics.length === 0 ? (
              <p className="text-relax-text-muted">No diagnostic events recorded yet in this session.</p>
            ) : (
              diagnostics
                .slice(0, 10)
                .map((entry, idx) => (
                  <div key={`${entry.timestamp}-${idx}`} className="flex justify-between gap-2 text-relax-text-secondary">
                    <span className="truncate">
                      [{entry.engine}] {entry.event}
                      {entry.reason ? ` — ${entry.reason}` : ''}
                    </span>
                    <span className="shrink-0 text-relax-text-muted">
                      {new Date(entry.timestamp).toLocaleTimeString()}
                    </span>
                  </div>
                ))
            )}
          </div>
        )}
      </div>
    </>
  );
}
