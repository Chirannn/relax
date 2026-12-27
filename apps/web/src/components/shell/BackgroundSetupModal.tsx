import { useCallback, useEffect, useState } from 'react';
import { Button, Panel } from '@relax/ui';
import {
  getBackgroundCapabilities,
  markBackgroundSetupHandled,
  openBackgroundBatterySettings,
  openBackgroundNotificationSettings,
  requestBackgroundNotificationPermission,
  shouldShowBackgroundSetupModal,
  type BackgroundCapabilitySnapshot,
} from '../../services/backgroundPermissions';
import { usePlayerShellStore } from '../../store/usePlayerShellStore';

export function BackgroundSetupModal() {
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [capabilities, setCapabilities] = useState<BackgroundCapabilitySnapshot | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);
  const isPlaying = usePlayerShellStore((s) => s.isPlaying);

  const evaluateEligibility = useCallback(async () => {
    const show = await shouldShowBackgroundSetupModal();
    if (!show) return;
    const cap = await getBackgroundCapabilities();
    setCapabilities(cap);
    setOpen(true);
  }, []);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void evaluateEligibility();
    }, 600);
    return () => window.clearTimeout(timer);
  }, [evaluateEligibility]);

  useEffect(() => {
    if (isPlaying) {
      void evaluateEligibility();
    }
  }, [isPlaying, evaluateEligibility]);

  useEffect(() => {
    if (!open) return;
    const refresh = () => {
      void getBackgroundCapabilities().then((cap) => {
        setCapabilities(cap);
        if (
          cap.notificationsEnabled === true &&
          cap.channelEnabled === true &&
          cap.ignoringBatteryOptimizations === true
        ) {
          markBackgroundSetupHandled('enabled');
          setOpen(false);
        }
      });
    };
    const onVisibility = () => {
      if (document.visibilityState === 'visible') refresh();
    };
    window.addEventListener('focus', refresh);
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      window.removeEventListener('focus', refresh);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [open]);

  if (!open) return null;

  const handleEnable = async () => {
    setBusy(true);
    setFeedback(null);
    try {
      const notifRes = await requestBackgroundNotificationPermission(true);
      const updated = await getBackgroundCapabilities();
      setCapabilities(updated);

      if (updated.ignoringBatteryOptimizations === false) {
        await openBackgroundBatterySettings();
      } else if (notifRes && !notifRes.granted && notifRes.status === 'permanently_denied') {
        await openBackgroundNotificationSettings(false);
      }

      const finalCap = await getBackgroundCapabilities();
      setCapabilities(finalCap);
      if (
        finalCap.notificationsEnabled === true &&
        finalCap.channelEnabled === true &&
        finalCap.ignoringBatteryOptimizations === true
      ) {
        markBackgroundSetupHandled('enabled');
        setOpen(false);
      } else {
        setFeedback(
          'Complete the permission or battery setting in Android, then return to RELAX. You can also manage this anytime in Settings → Background Playback.',
        );
      }
    } finally {
      setBusy(false);
    }
  };

  const handleLater = () => {
    markBackgroundSetupHandled('later');
    setOpen(false);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 px-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="bg-setup-title"
    >
      <Panel className="w-full max-w-md border border-relax-border bg-relax-bg p-6 space-y-4">
        <div className="space-y-1.5">
          <p className="text-[11px] font-semibold uppercase tracking-widest text-relax-text-muted">
            Android Background Audio
          </p>
          <h2 id="bg-setup-title" className="text-lg font-semibold text-relax-text">
            Enable Background Playback
          </h2>
          <p className="text-sm text-relax-text-secondary">
            Allow RELAX to continue playing music when you switch applications or lock your screen.
          </p>
        </div>

        {capabilities && (
          <div className="border border-relax-border p-3 space-y-1.5 text-xs">
            <div className="flex justify-between">
              <span className="text-relax-text-secondary">Notifications</span>
              <span className="text-relax-text font-medium">
                {capabilities.notificationsEnabled === true
                  ? 'Enabled'
                  : capabilities.notificationsEnabled === false
                    ? 'Disabled'
                    : 'Unknown'}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-relax-text-secondary">Playback Notification Channel</span>
              <span className="text-relax-text font-medium">
                {capabilities.channelEnabled === true
                  ? 'Enabled'
                  : capabilities.channelEnabled === false
                    ? 'Disabled'
                    : 'Unknown'}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-relax-text-secondary">Battery Optimization Exemption</span>
              <span className="text-relax-text font-medium">
                {capabilities.ignoringBatteryOptimizations === true
                  ? 'Exempt'
                  : capabilities.ignoringBatteryOptimizations === false
                    ? 'Restricted'
                    : 'Unknown'}
              </span>
            </div>
          </div>
        )}

        {capabilities?.isVivo && (
          <div className="border border-relax-border p-3 space-y-1 text-xs text-relax-text-secondary">
            <p className="font-semibold text-relax-text">Vivo / Funtouch OS Battery Note</p>
            <p>
              In App Info → Battery → Background power consumption management, select{' '}
              <span className="text-relax-text font-medium">Allow high background power usage</span> (or{' '}
              <span className="text-relax-text font-medium">Don&apos;t restrict background activity</span>).
            </p>
          </div>
        )}

        {feedback && <p className="text-xs text-relax-text-secondary">{feedback}</p>}

        <div className="flex flex-col sm:flex-row gap-2 pt-1">
          <Button variant="primary" size="md" className="flex-1" disabled={busy} onClick={() => void handleEnable()}>
            {busy ? 'Checking...' : 'Enable Background Playback'}
          </Button>
          <Button variant="outline" size="md" disabled={busy} onClick={handleLater}>
            Later
          </Button>
        </div>
      </Panel>
    </div>
  );
}
