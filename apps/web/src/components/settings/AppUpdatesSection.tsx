import { useCallback, useEffect, useState } from 'react';
import { Badge, Button, Divider, Toggle } from '@relax/ui';
import { getApiBaseUrl } from '../../config/apiBaseUrl';

interface InstalledVersionInfo {
  versionName: string;
  versionCode: number;
  packageName: string;
}

interface AppReleaseInfo {
  latestVersion: string;
  versionCode: number;
  releaseNotes: string;
  apkDownloadUrl: string | null;
  apkSizeBytes: number | null;
  sha256: string | null;
  releaseUrl: string | null;
  publishedAt: string | null;
  otaChannel: string;
}

interface RelaxUpdaterPlugin {
  getInstalledVersion(): Promise<InstalledVersionInfo>;
  downloadAndInstallUpdate(opts: { url: string; sha256?: string }): Promise<{ started: boolean }>;
  addListener?(
    eventName: string,
    listenerFunc: (data: { progress?: number }) => void,
  ): Promise<{ remove: () => Promise<void> }>;
}

interface CapacitorWindow extends Window {
  Capacitor?: {
    isNativePlatform?: () => boolean;
    Plugins?: {
      RelaxUpdater?: RelaxUpdaterPlugin;
    };
  };
}

const AUTO_CHECK_KEY = 'relax.updates.autoCheck.v1';

function getUpdaterPlugin(): RelaxUpdaterPlugin | null {
  if (typeof window === 'undefined') return null;
  const cap = (window as CapacitorWindow).Capacitor;
  return cap?.isNativePlatform?.() ? (cap.Plugins?.RelaxUpdater ?? null) : null;
}

function formatBytes(bytes: number | null): string {
  if (!bytes || bytes <= 0) return 'Unknown size';
  const mb = bytes / (1024 * 1024);
  return `${mb.toFixed(1)} MB`;
}

export function AppUpdatesSection() {
  const [installed, setInstalled] = useState<InstalledVersionInfo | null>(null);
  const [release, setRelease] = useState<AppReleaseInfo | null>(null);
  const [checking, setChecking] = useState(false);
  const [downloading, setDownloading] = useState(false);
  const [progress, setProgress] = useState<number>(0);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [autoCheck, setAutoCheck] = useState<boolean>(() => {
    if (typeof localStorage === 'undefined') return true;
    return localStorage.getItem(AUTO_CHECK_KEY) !== 'false';
  });

  const isNative = typeof window !== 'undefined' && Boolean((window as CapacitorWindow).Capacitor?.isNativePlatform?.());

  const checkForUpdates = useCallback(async () => {
    setChecking(true);
    setStatusMsg(null);
    try {
      const updater = getUpdaterPlugin();
      if (updater) {
        const info = await updater.getInstalledVersion().catch(() => null);
        if (info) setInstalled(info);
      }
      const res = await fetch(`${getApiBaseUrl()}/health/app-release`);
      if (!res.ok) {
        throw new Error(`Update check failed (${res.status})`);
      }
      const data = (await res.json()) as AppReleaseInfo;
      setRelease(data);
    } catch (err) {
      setStatusMsg(err instanceof Error ? err.message : 'Unable to check for updates right now.');
    } finally {
      setChecking(false);
    }
  }, []);

  useEffect(() => {
    if (autoCheck) {
      void checkForUpdates();
    }
  }, [autoCheck, checkForUpdates]);

  const handleToggleAutoCheck = (val: boolean) => {
    setAutoCheck(val);
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(AUTO_CHECK_KEY, String(val));
    }
  };

  const hasNativeUpdate = Boolean(
    isNative &&
      installed &&
      release?.apkDownloadUrl &&
      release.versionCode > installed.versionCode,
  );

  const handleInstallUpdate = async () => {
    if (!release?.apkDownloadUrl) return;
    const updater = getUpdaterPlugin();
    if (!updater) {
      window.open(release.apkDownloadUrl, '_blank', 'noopener,noreferrer');
      return;
    }

    setDownloading(true);
    setProgress(0);
    setStatusMsg(null);
    const handlePromise = updater.addListener?.('updateDownloadProgress', (ev) => {
      if (typeof ev.progress === 'number') {
        setProgress(ev.progress);
      }
    });

    try {
      await updater.downloadAndInstallUpdate({
        url: release.apkDownloadUrl,
        sha256: release.sha256 ?? undefined,
      });
      setStatusMsg('Installer launched. Approve the update prompt to complete installation.');
    } catch (err) {
      setStatusMsg(err instanceof Error ? err.message : 'Failed to download APK update.');
    } finally {
      setDownloading(false);
      void handlePromise?.then((h) => h.remove()).catch(() => {});
    }
  };

  return (
    <div className="space-y-4 text-sm pt-2">
      <Divider />
      <div className="flex items-center justify-between gap-2">
        <div>
          <p className="font-medium text-relax-text">Application Updates</p>
          <p className="text-xs text-relax-text-secondary">
            Web &amp; UI updates apply automatically over HTTPS; native updates install in place.
          </p>
        </div>
        <Badge variant="outline">{isNative ? 'Android Shell' : 'Web / PWA'}</Badge>
      </div>

      <div className="space-y-2 border border-relax-border p-3 rounded-lg">
        <div className="flex justify-between">
          <span className="text-relax-text-secondary">Installed Version</span>
          <span className="text-relax-text font-medium">
            {installed ? `${installed.versionName} (${installed.versionCode})` : release?.latestVersion ?? '1.1.0'}
          </span>
        </div>
        <div className="flex justify-between">
          <span className="text-relax-text-secondary">Latest Native Release</span>
          <span className="text-relax-text font-medium">
            {release ? `${release.latestVersion} (${release.versionCode})` : 'Not checked'}
          </span>
        </div>
        {release?.apkSizeBytes ? (
          <div className="flex justify-between">
            <span className="text-relax-text-secondary">APK Download Size</span>
            <span className="text-relax-text font-medium">{formatBytes(release.apkSizeBytes)}</span>
          </div>
        ) : null}
        <div className="flex justify-between">
          <span className="text-relax-text-secondary">Live UI Channel</span>
          <span className="text-relax-text font-medium">Production HTTPS (Auto-synced)</span>
        </div>
      </div>

      {release?.releaseNotes ? (
        <p className="text-xs text-relax-text-secondary whitespace-pre-line line-clamp-4">
          {release.releaseNotes}
        </p>
      ) : null}

      {downloading && (
        <div className="space-y-1">
          <div className="flex justify-between text-xs text-relax-text-secondary">
            <span>Downloading update...</span>
            <span>{progress}%</span>
          </div>
          <div className="h-1.5 w-full rounded-full bg-relax-border overflow-hidden">
            <div
              className="h-full bg-white transition-all duration-200"
              style={{ width: `${Math.min(100, Math.max(0, progress))}%` }}
            />
          </div>
        </div>
      )}

      {statusMsg && <p className="text-xs text-relax-text-secondary">{statusMsg}</p>}

      <div className="flex flex-wrap items-center gap-2">
        <Button
          variant="outline"
          size="sm"
          disabled={checking || downloading}
          onClick={() => void checkForUpdates()}
        >
          {checking ? 'Checking...' : 'Check for Updates'}
        </Button>

        {(hasNativeUpdate || (!isNative && release?.apkDownloadUrl)) && (
          <Button
            variant="primary"
            size="sm"
            disabled={downloading}
            onClick={() => void handleInstallUpdate()}
          >
            {downloading ? `Downloading ${progress}%` : 'Update Now'}
          </Button>
        )}
      </div>

      <Toggle
        checked={autoCheck}
        onChange={handleToggleAutoCheck}
        label="Automatically check for native updates on startup"
      />
    </div>
  );
}
