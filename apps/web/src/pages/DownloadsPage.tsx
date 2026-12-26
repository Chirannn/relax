import { useState } from 'react';
import { Download, HardDrive, Pause, Play, RotateCcw, Trash2, WifiOff } from 'lucide-react';
import { Badge, Button, Container, Divider, Modal, Panel, Select, Stack, Toggle } from '@relax/ui';
import type { StreamingQuality } from '@relax/shared-types';
import { useOfflineStore } from '../store/useOfflineStore';

function formatBytes(bytes: number): string {
  if (bytes <= 0) return '0 B';
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function DownloadsPage() {
  const {
    records,
    settings,
    storageSummary,
    setOfflineMode,
    updateSettings,
    pauseDownload,
    resumeDownload,
    cancelDownload,
    retryDownload,
    removeDownload,
    removeAllManagedDownloads,
    playDownloaded,
  } = useOfflineStore();

  const [confirmClearOpen, setConfirmClearOpen] = useState(false);

  return (
    <Container>
      <Stack gap="lg">
        <header className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-relax-border pb-6">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-relax-text-muted">
              Offline Playback & Storage
            </p>
            <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-relax-text mt-1">
              Downloads & Offline Mode
            </h1>
          </div>
          <div className="flex items-center gap-3">
            <Badge variant="outline">
              <HardDrive className="h-3 w-3 mr-1" />
              {formatBytes(storageSummary.managedBytes)} / {settings.storageBudgetMb} MB
            </Badge>
            <Toggle
              checked={settings.offlineMode}
              onChange={setOfflineMode}
              label="Offline Mode"
            />
          </div>
        </header>

        {settings.offlineMode && (
          <Panel className="flex items-center gap-3 text-xs text-relax-text-secondary">
            <WifiOff className="h-4 w-4 text-relax-text shrink-0" />
            <span>
              Application Offline Mode is active. Nonessential online requests and background downloads are paused; local and verified downloaded content remains playable.
            </span>
          </Panel>
        )}

        {/* Storage & Download Preferences */}
        <Panel className="space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold text-relax-text">Storage & Download Policy</h2>
            <Button
              variant="outline"
              size="sm"
              disabled={records.length === 0}
              onClick={() => setConfirmClearOpen(true)}
            >
              Remove All Managed Downloads
            </Button>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 text-xs">
            <div className="border border-relax-border p-3">
              <div className="text-relax-text-muted">Music Downloads</div>
              <div className="text-base font-semibold text-relax-text mt-1">
                {formatBytes(storageSummary.musicBytes)}
              </div>
            </div>
            <div className="border border-relax-border p-3">
              <div className="text-relax-text-muted">Podcast Downloads</div>
              <div className="text-base font-semibold text-relax-text mt-1">
                {formatBytes(storageSummary.podcastBytes)}
              </div>
            </div>
            <div className="border border-relax-border p-3">
              <div className="text-relax-text-muted">Audiobook Downloads</div>
              <div className="text-base font-semibold text-relax-text mt-1">
                {formatBytes(storageSummary.audiobookBytes)}
              </div>
            </div>
          </div>

          <Divider />

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <Toggle
              checked={settings.wifiOnly}
              onChange={(wifiOnly) => updateSettings({ wifiOnly })}
              label="Wi-Fi only downloads"
            />
            <Toggle
              checked={settings.smartDownloadsEnabled}
              onChange={(smartDownloadsEnabled) => updateSettings({ smartDownloadsEnabled })}
              label="Smart Downloads (opt-in)"
            />
            <Select
              label="Storage Budget"
              value={String(settings.storageBudgetMb)}
              onChange={(e) => updateSettings({ storageBudgetMb: Number(e.target.value) })}
              options={[
                { value: '500', label: '500 MB' },
                { value: '1024', label: '1 GB' },
                { value: '2048', label: '2 GB' },
                { value: '5120', label: '5 GB' },
                { value: '10240', label: '10 GB' },
                { value: '0', label: 'No app limit' },
              ]}
            />
            <Select
              label="Podcast Download Quality"
              value={settings.podcastQuality}
              onChange={(e) => updateSettings({ podcastQuality: e.target.value as StreamingQuality })}
              options={[
                { value: 'data_saver', label: 'Data Saver' },
                { value: 'normal', label: 'Normal' },
                { value: 'high', label: 'High' },
              ]}
            />
          </div>
        </Panel>

        {/* Download Queue & Completed List */}
        <Panel className="space-y-3">
          <h2 className="text-sm font-semibold text-relax-text flex items-center gap-2">
            <Download className="h-4 w-4" /> Managed Downloads ({records.length})
          </h2>
          {records.length === 0 ? (
            <p className="text-sm text-relax-text-secondary">
              No managed downloads yet. User-owned local music remains in Library → Local Music.
            </p>
          ) : (
            <div className="divide-y divide-relax-border border border-relax-border">
              {records.map((rec) => (
                <div key={rec.id} className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 p-3">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="text-sm font-medium text-relax-text truncate">{rec.title}</span>
                      <Badge variant="outline">{rec.status}</Badge>
                      {rec.integrityVerified && <Badge variant="outline">SHA-256 OK</Badge>}
                    </div>
                    <p className="text-xs text-relax-text-muted mt-0.5">
                      {rec.category} · {rec.providerId} · {formatBytes(rec.downloadedBytes)}
                      {rec.error ? ` · ${rec.error}` : ''}
                    </p>
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0">
                    {rec.status === 'completed' && (
                      <Button
                        variant="primary"
                        size="sm"
                        leftIcon={<Play className="h-3 w-3" />}
                        onClick={() => void playDownloaded(rec)}
                      >
                        Play
                      </Button>
                    )}
                    {rec.status === 'downloading' && (
                      <Button variant="outline" size="sm" onClick={() => pauseDownload(rec.id)} leftIcon={<Pause className="h-3 w-3" />}>
                        Pause
                      </Button>
                    )}
                    {rec.status === 'paused' && (
                      <Button variant="outline" size="sm" onClick={() => resumeDownload(rec.id)}>
                        Resume
                      </Button>
                    )}
                    {(rec.status === 'failed' || rec.status === 'waiting_for_storage') && (
                      <Button variant="outline" size="sm" onClick={() => retryDownload(rec.id)} leftIcon={<RotateCcw className="h-3 w-3" />}>
                        Retry
                      </Button>
                    )}
                    {(rec.status === 'queued' || rec.status === 'downloading') && (
                      <Button variant="ghost" size="sm" onClick={() => cancelDownload(rec.id)}>
                        Cancel
                      </Button>
                    )}
                    <Button
                      variant="ghost"
                      size="sm"
                      aria-label={`Remove ${rec.title}`}
                      onClick={() => void removeDownload(rec.id)}
                      leftIcon={<Trash2 className="h-3 w-3" />}
                    >
                      Remove
                    </Button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </Panel>
      </Stack>

      <Modal
        open={confirmClearOpen}
        onClose={() => setConfirmClearOpen(false)}
        title="Remove All Managed Downloads"
      >
        <div className="space-y-4">
          <p className="text-sm text-relax-text-secondary">
            This removes all RELAX-managed offline downloads from application storage. Original user-owned local music and audiobooks on your device are never deleted.
          </p>
          <div className="flex justify-end gap-2">
            <Button variant="ghost" size="sm" onClick={() => setConfirmClearOpen(false)}>
              Cancel
            </Button>
            <Button
              variant="primary"
              size="sm"
              onClick={() => {
                void removeAllManagedDownloads();
                setConfirmClearOpen(false);
              }}
            >
              Confirm Removal
            </Button>
          </div>
        </div>
      </Modal>
    </Container>
  );
}
