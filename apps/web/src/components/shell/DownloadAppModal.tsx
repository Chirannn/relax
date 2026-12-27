import { useCallback, useEffect, useState } from 'react';
import { Check, Copy, Download, Laptop, RefreshCw, Smartphone } from 'lucide-react';
import { Badge, Button, Modal } from '@relax/ui';
import { fetchLatestAppRelease, type AppReleaseInfo } from '../../services/releaseService';

interface InstalledVersionInfo {
  versionName: string;
  versionCode: number;
  packageName: string;
}

interface RelaxUpdaterPlugin {
  getInstalledVersion(): Promise<InstalledVersionInfo>;
  downloadAndInstallUpdate(opts: { url: string; sha256?: string }): Promise<{ started: boolean }>;
}

interface CapacitorWindow extends Window {
  Capacitor?: {
    isNativePlatform?: () => boolean;
    getPlatform?: () => string;
    Plugins?: {
      RelaxUpdater?: RelaxUpdaterPlugin;
    };
  };
}

export interface DownloadAppModalProps {
  open: boolean;
  onClose: () => void;
  isStandalone: boolean;
  installPrompt: (Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: string }> }) | null;
  onInstallPwa: () => Promise<void>;
  linkCopied: boolean;
  onCopyLink: () => Promise<void>;
}

function formatBytes(bytes: number | null): string {
  if (!bytes || bytes <= 0) return '';
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function detectPlatform(): 'android' | 'ios' | 'desktop' {
  if (typeof navigator === 'undefined') return 'desktop';
  const ua = navigator.userAgent.toLowerCase();
  if (/android/.test(ua)) return 'android';
  if (/iphone|ipad|ipod/.test(ua)) return 'ios';
  return 'desktop';
}

export function DownloadAppModal({
  open,
  onClose,
  isStandalone,
  installPrompt,
  onInstallPwa,
  linkCopied,
  onCopyLink,
}: DownloadAppModalProps) {
  const [release, setRelease] = useState<AppReleaseInfo | null>(null);
  const [installed, setInstalled] = useState<InstalledVersionInfo | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [updatingApk, setUpdatingApk] = useState(false);
  const [updateMsg, setUpdateMsg] = useState<string | null>(null);

  const platform = detectPlatform();
  const cap = typeof window !== 'undefined' ? (window as CapacitorWindow).Capacitor : undefined;
  const isNativeAndroid = Boolean(cap?.isNativePlatform?.() && cap?.getPlatform?.() === 'android');
  const updaterPlugin = isNativeAndroid ? cap?.Plugins?.RelaxUpdater : undefined;

  const loadRelease = useCallback(
    async (force = false) => {
      setLoading(true);
      setError(null);
      try {
        if (updaterPlugin) {
          const info = await updaterPlugin.getInstalledVersion().catch(() => null);
          if (info) setInstalled(info);
        }
        const data = await fetchLatestAppRelease(force);
        setRelease(data);
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Could not load release info.');
      } finally {
        setLoading(false);
      }
    },
    [updaterPlugin],
  );

  useEffect(() => {
    if (open) {
      void loadRelease(false);
    }
  }, [open, loadRelease]);

  const hasNewerApk = Boolean(
    isNativeAndroid &&
      installed &&
      release?.apkDownloadUrl &&
      release.versionCode > installed.versionCode,
  );

  const apkUrl = release?.apkDownloadUrl ?? null;
  const fallbackReleasesUrl = release?.releaseUrl ?? 'https://github.com/Chirannn/relax/releases';

  const handleAndroidAction = async () => {
    if (hasNewerApk && updaterPlugin && apkUrl) {
      setUpdatingApk(true);
      setUpdateMsg(null);
      try {
        await updaterPlugin.downloadAndInstallUpdate({
          url: apkUrl,
          sha256: release?.sha256 ?? undefined,
        });
        setUpdateMsg('Update downloaded. Approve the Android installer prompt to update in place.');
      } catch (err) {
        setUpdateMsg(err instanceof Error ? err.message : 'Failed to start in-app update.');
      } finally {
        setUpdatingApk(false);
      }
      return;
    }

    const targetUrl = apkUrl ?? fallbackReleasesUrl;
    window.open(targetUrl, '_blank', 'noopener,noreferrer');
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Download RELAX App"
      className="rounded-2xl border-white/[0.12] bg-[#0e0e0e]"
    >
      <div className="space-y-4">
        <div className="flex items-start gap-3 rounded-xl border border-white/[0.08] bg-white/[0.02] p-3.5">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-white text-black">
            {platform === 'desktop' ? <Laptop className="h-5 w-5" /> : <Smartphone className="h-5 w-5" />}
          </span>
          <div className="space-y-1 min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <p className="text-sm font-semibold text-white">Install on Mobile &amp; Desktop</p>
              {release?.latestVersion && <Badge variant="outline">v{release.latestVersion}</Badge>}
            </div>
            <p className="text-xs text-relax-text-secondary leading-relaxed">
              Standalone monochrome RELAX app with background audio support, offline shell caching, and live updates.
            </p>
          </div>
        </div>

        {installed && (
          <div className="flex items-center justify-between rounded-xl border border-white/[0.08] bg-black/40 px-3.5 py-2 text-xs">
            <span className="text-relax-text-secondary">Installed Android Version</span>
            <span className="font-medium text-white">
              v{installed.versionName} ({installed.versionCode})
            </span>
          </div>
        )}

        {error && (
          <div className="flex items-center justify-between gap-2 rounded-xl border border-white/15 bg-black/50 px-3 py-2 text-xs text-relax-text-secondary">
            <span>{error}</span>
            <Button variant="ghost" size="sm" onClick={() => void loadRelease(true)}>
              Retry
            </Button>
          </div>
        )}

        {updateMsg && (
          <div className="rounded-xl border border-white/15 bg-white/[0.04] px-3 py-2 text-xs text-white">
            {updateMsg}
          </div>
        )}

        <div className="space-y-2.5">
          {/* Primary action based on platform, always keeping actionable buttons visible */}
          {platform === 'desktop' && !isStandalone && installPrompt && (
            <Button
              variant="primary"
              className="w-full rounded-full"
              leftIcon={<Download className="h-4 w-4" />}
              onClick={() => void onInstallPwa()}
            >
              Install Desktop App
            </Button>
          )}

          {platform === 'android' ? (
            <Button
              variant="primary"
              className="w-full rounded-full"
              disabled={loading || updatingApk}
              leftIcon={
                loading || updatingApk ? (
                  <RefreshCw className="h-4 w-4 animate-spin" />
                ) : (
                  <Download className="h-4 w-4" />
                )
              }
              onClick={() => void handleAndroidAction()}
            >
              {hasNewerApk
                ? `Update App (v${release?.latestVersion})`
                : loading
                  ? 'Checking Latest Android APK...'
                  : apkUrl
                    ? `Download Android APK${release?.apkSizeBytes ? ` (${formatBytes(release.apkSizeBytes)})` : ''}`
                    : 'Open Official Android Releases'}
            </Button>
          ) : (
            <Button
              variant={installPrompt ? 'secondary' : 'primary'}
              className="w-full rounded-full"
              disabled={loading}
              leftIcon={
                loading ? <RefreshCw className="h-4 w-4 animate-spin" /> : <Download className="h-4 w-4" />
              }
              onClick={() => void handleAndroidAction()}
            >
              {loading
                ? 'Checking Android Release...'
                : apkUrl
                  ? `Download Android APK${release?.latestVersion ? ` v${release.latestVersion}` : ''}`
                  : 'Open Official Android Releases'}
            </Button>
          )}

          {!isStandalone && installPrompt && platform !== 'desktop' && (
            <Button
              variant="secondary"
              className="w-full rounded-full"
              leftIcon={<Download className="h-4 w-4" />}
              onClick={() => void onInstallPwa()}
            >
              Install Web App
            </Button>
          )}
        </div>

        {isStandalone ? (
          <div className="rounded-xl border border-white/[0.12] bg-white/[0.05] px-4 py-2.5 text-xs font-medium text-white">
            RELAX is running in standalone app mode.
          </div>
        ) : !installPrompt && (
          <div className="space-y-1.5 rounded-xl border border-white/[0.08] bg-black/40 p-3.5 text-xs text-relax-text-secondary">
            <p className="font-semibold text-white">Browser Install Steps</p>
            {platform === 'ios' ? (
              <p>
                <span className="text-white font-medium">iPhone / iPad (Safari):</span> Tap{' '}
                <span className="text-white">Share</span> and choose{' '}
                <span className="text-white">Add to Home Screen</span>.
              </p>
            ) : (
              <p>
                <span className="text-white font-medium">Chrome / Edge:</span> Open the browser menu (
                <span className="font-mono text-white">⋮</span>) and choose{' '}
                <span className="text-white">Install app</span> or{' '}
                <span className="text-white">Add to Home screen</span>.
              </p>
            )}
          </div>
        )}

        <div className="flex items-center justify-between gap-2 rounded-xl border border-white/[0.08] bg-black/40 px-3 py-2">
          <span className="truncate text-xs font-mono text-relax-text-muted">
            {typeof window !== 'undefined' ? window.location.origin : ''}
          </span>
          <Button
            variant="secondary"
            size="sm"
            className="rounded-full shrink-0"
            leftIcon={linkCopied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
            onClick={() => void onCopyLink()}
          >
            {linkCopied ? 'Copied' : 'Copy Link'}
          </Button>
        </div>
      </div>
    </Modal>
  );
}
