import { useEffect, useState } from 'react';
import {
  Laptop,
  Link2,
  MonitorSpeaker,
  Pause,
  Play,
  RefreshCw,
  ShieldAlert,
  SkipBack,
  SkipForward,
  Smartphone,
  Terminal,
  Trash2,
} from 'lucide-react';
import {
  Badge,
  Button,
  Container,
  Input,
  Panel,
  Section,
  Toggle,
} from '@relax/ui';
import { useAuthStore } from '../store/useAuthStore';
import { useSyncStore } from '../store/useSyncStore';

export function ConnectPage() {
  const { status: authStatus } = useAuthStore();
  const {
    currentDeviceId,
    devices,
    connectSession,
    handoff,
    pairingCode,
    syncStatus,
    syncPreferences,
    outbox,
    conflicts,
    diagnostics,
    loading,
    error,
    refreshAll,
    registerCurrentDevice,
    revokeDevice,
    createPairingCode,
    claimPairingCode,
    syncNow,
    updateSyncPreferences,
    sendRemoteCommand,
    transferPlaybackToDevice,
    clearDiagnostics,
  } = useSyncStore();

  const [newDeviceName, setNewDeviceName] = useState('RELAX Web Player');
  const [claimCodeInput, setClaimCodeInput] = useState('');
  const [claimDeviceName, setClaimDeviceName] = useState('Paired Browser');

  useEffect(() => {
    void refreshAll();
  }, [authStatus, refreshAll]);

  const activeDeviceId = connectSession?.activeDeviceId ?? null;

  return (
    <Container className="py-6 space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-relax-border pb-4">
        <div>
          <div className="flex items-center gap-2">
            <MonitorSpeaker className="h-5 w-5 text-relax-text" />
            <h1 className="text-2xl font-semibold tracking-tight text-relax-text">
              RELAX Connect &amp; Sync
            </h1>
          </div>
          <p className="text-sm text-relax-text-secondary mt-1">
            Cross-device playback handoff, remote control, and offline-first synchronization.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <Badge variant="outline">
            Device: {currentDeviceId}
          </Badge>
          <Badge variant="outline">
            Rev {syncStatus.revision}
          </Badge>
          <Button
            variant="primary"
            size="sm"
            onClick={() => void syncNow()}
            disabled={authStatus !== 'authenticated' || syncStatus.isSyncing}
          >
            <RefreshCw className="h-3.5 w-3.5 mr-1.5" />
            {syncStatus.isSyncing ? 'Syncing...' : 'Sync Now'}
          </Button>
        </div>
      </div>

      {authStatus !== 'authenticated' && (
        <Panel className="border-relax-border bg-relax-bg-secondary space-y-2">
          <div className="flex items-center gap-2 text-sm font-medium text-relax-text">
            <ShieldAlert className="h-4 w-4" />
            <span>Guest Mode Active — Local Offline Outbox Preserved</span>
          </div>
          <p className="text-xs text-relax-text-secondary">
            Local music playback and offline queuing continue to work without an account. Sign in to enable RELAX Connect device handoff and cross-device synchronization.
          </p>
        </Panel>
      )}

      {error && (
        <Panel className="border-relax-border bg-relax-elevated text-xs text-relax-text">
          {error}
        </Panel>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <Section title="Connected &amp; Registered Devices">
          <Panel className="space-y-4">
            <div className="flex flex-wrap items-center gap-2">
              <Input
                value={newDeviceName}
                onChange={(e) => setNewDeviceName(e.target.value)}
                placeholder="This device name"
                aria-label="Current device name"
                className="flex-1 min-w-[180px]"
              />
              <Button
                variant="secondary"
                size="sm"
                onClick={() => void registerCurrentDevice(newDeviceName)}
                disabled={authStatus !== 'authenticated' || loading}
              >
                Register This Device
              </Button>
            </div>

            {devices.length === 0 ? (
              <p className="text-xs text-relax-text-secondary">
                No registered devices yet. Register this browser or pair another device.
              </p>
            ) : (
              <div className="space-y-2">
                {devices.map((device) => {
                  const isActive = activeDeviceId === device.id;
                  const isCurrent = device.id === currentDeviceId || device.isCurrentDevice;
                  return (
                    <div
                      key={device.id}
                      className="flex flex-wrap items-center justify-between gap-3 rounded-md border border-relax-border bg-relax-bg-secondary p-3"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        {device.deviceType === 'android' || device.deviceType === 'ios' ? (
                          <Smartphone className="h-4 w-4 text-relax-text shrink-0" />
                        ) : (
                          <Laptop className="h-4 w-4 text-relax-text shrink-0" />
                        )}
                        <div className="min-w-0">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="text-sm font-medium text-relax-text truncate">
                              {device.deviceName}
                            </span>
                            {isCurrent && <Badge variant="outline">This Device</Badge>}
                            {isActive && <Badge variant="default">Active Playback</Badge>}
                            <Badge variant="outline">{device.presenceStatus}</Badge>
                          </div>
                          <p className="text-xs text-relax-text-muted mt-0.5">
                            {device.operatingSystem} · v{device.appVersion} · Max {device.capabilities.maxAudioQuality}
                          </p>
                        </div>
                      </div>

                      <div className="flex items-center gap-2">
                        {device.isAuthorized && !isActive && device.id !== currentDeviceId && (
                          <Button
                            variant="secondary"
                            size="sm"
                            onClick={() => void transferPlaybackToDevice(device.id)}
                          >
                            Transfer Playback
                          </Button>
                        )}
                        {device.isAuthorized && (
                          <Button
                            variant="ghost"
                            size="sm"
                            aria-label={`Revoke ${device.deviceName}`}
                            onClick={() => void revokeDevice(device.id)}
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </Button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </Panel>
        </Section>

        <Section title="Remote Playback &amp; Handoff">
          <Panel className="space-y-4">
            <div className="rounded-md border border-relax-border bg-relax-bg-secondary p-3 space-y-2">
              <div className="flex items-center justify-between text-xs text-relax-text-secondary">
                <span>Active Device</span>
                <span className="text-relax-text font-medium">
                  {connectSession?.activeDeviceName ?? 'None selected'}
                </span>
              </div>
              <div className="flex items-center justify-between text-xs text-relax-text-secondary">
                <span>Session Track</span>
                <span className="text-relax-text truncate max-w-[240px]">
                  {connectSession?.trackTitle
                    ? `${connectSession.trackTitle}${connectSession.trackArtist ? ` — ${connectSession.trackArtist}` : ''}`
                    : 'Idle'}
                </span>
              </div>
              {handoff && (
                <div className="flex items-center justify-between text-xs text-relax-text-secondary">
                  <span>Last Handoff</span>
                  <Badge variant="outline">{handoff.status}</Badge>
                </div>
              )}
            </div>

            <div className="flex items-center gap-2">
              <Button
                variant="secondary"
                size="sm"
                disabled={!activeDeviceId || authStatus !== 'authenticated'}
                onClick={() =>
                  activeDeviceId && void sendRemoteCommand(activeDeviceId, 'previous')
                }
                aria-label="Remote previous"
              >
                <SkipBack className="h-4 w-4" />
              </Button>
              <Button
                variant="primary"
                size="sm"
                disabled={!activeDeviceId || authStatus !== 'authenticated'}
                onClick={() =>
                  activeDeviceId &&
                  void sendRemoteCommand(
                    activeDeviceId,
                    connectSession?.isPlaying ? 'pause' : 'play',
                  )
                }
                aria-label="Remote play or pause"
              >
                {connectSession?.isPlaying ? (
                  <Pause className="h-4 w-4 mr-1.5" />
                ) : (
                  <Play className="h-4 w-4 mr-1.5" />
                )}
                {connectSession?.isPlaying ? 'Pause Remote' : 'Play Remote'}
              </Button>
              <Button
                variant="secondary"
                size="sm"
                disabled={!activeDeviceId || authStatus !== 'authenticated'}
                onClick={() =>
                  activeDeviceId && void sendRemoteCommand(activeDeviceId, 'next')
                }
                aria-label="Remote next"
              >
                <SkipForward className="h-4 w-4" />
              </Button>
            </div>

            <div className="border-t border-relax-border pt-3 space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-relax-text flex items-center gap-1.5">
                  <Link2 className="h-3.5 w-3.5" />
                  Device Pairing (Single-Use Code)
                </span>
                <Button
                  variant="secondary"
                  size="sm"
                  disabled={authStatus !== 'authenticated'}
                  onClick={() => void createPairingCode()}
                >
                  Generate Code
                </Button>
              </div>
              {pairingCode && (
                <div className="rounded-md border border-relax-border bg-relax-bg-secondary p-2.5 flex items-center justify-between">
                  <span className="text-xs text-relax-text-secondary">Pairing Code</span>
                  <span className="font-mono text-sm font-semibold tracking-widest text-relax-text">
                    {pairingCode.code}
                  </span>
                </div>
              )}
              <div className="flex flex-wrap items-center gap-2">
                <Input
                  value={claimCodeInput}
                  onChange={(e) => setClaimCodeInput(e.target.value)}
                  placeholder="Enter 6-char code"
                  aria-label="Pairing code input"
                  className="w-36"
                />
                <Input
                  value={claimDeviceName}
                  onChange={(e) => setClaimDeviceName(e.target.value)}
                  placeholder="Device label"
                  aria-label="Pairing device label"
                  className="flex-1 min-w-[140px]"
                />
                <Button
                  variant="secondary"
                  size="sm"
                  disabled={authStatus !== 'authenticated' || !claimCodeInput.trim()}
                  onClick={() =>
                    void claimPairingCode(claimCodeInput.trim(), claimDeviceName.trim() || 'Paired Device')
                  }
                >
                  Pair
                </Button>
              </div>
            </div>
          </Panel>
        </Section>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <Section title="Synchronization Preferences &amp; Outbox">
          <Panel className="space-y-3">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <div className="flex items-center justify-between rounded border border-relax-border p-2.5">
                <span className="text-relax-text">Sync Library</span>
                <Toggle
                  checked={syncPreferences.syncLibrary}
                  onChange={(checked) => void updateSyncPreferences({ syncLibrary: checked })}
                />
              </div>
              <div className="flex items-center justify-between rounded border border-relax-border p-2.5">
                <span className="text-relax-text">Sync Playlists</span>
                <Toggle
                  checked={syncPreferences.syncPlaylists}
                  onChange={(checked) => void updateSyncPreferences({ syncPlaylists: checked })}
                />
              </div>
              <div className="flex items-center justify-between rounded border border-relax-border p-2.5">
                <span className="text-relax-text">Sync Spoken Progress</span>
                <Toggle
                  checked={syncPreferences.syncSpokenProgress}
                  onChange={(checked) =>
                    void updateSyncPreferences({ syncSpokenProgress: checked })
                  }
                />
              </div>
              <div className="flex items-center justify-between rounded border border-relax-border p-2.5">
                <span className="text-relax-text">Allow Remote Control</span>
                <Toggle
                  checked={syncPreferences.allowRemoteControl}
                  onChange={(checked) =>
                    void updateSyncPreferences({ allowRemoteControl: checked })
                  }
                />
              </div>
            </div>

            <div className="flex items-center justify-between text-xs text-relax-text-secondary border-t border-relax-border pt-3">
              <span>Pending Offline Outbox Operations: {syncStatus.pendingOperations}</span>
              <span>Conflicts Resolved: {conflicts.length}</span>
            </div>
            {outbox.length > 0 && (
              <div className="space-y-1 max-h-32 overflow-y-auto">
                {outbox.map((op) => (
                  <div
                    key={op.operationId}
                    className="flex items-center justify-between text-xs rounded border border-relax-border px-2.5 py-1.5"
                  >
                    <span className="text-relax-text">
                      {op.action} · {op.entityType}:{op.entityId}
                    </span>
                    <Badge variant="outline">{op.status}</Badge>
                  </div>
                ))}
              </div>
            )}
          </Panel>
        </Section>

        <Section title="Synchronization Diagnostics">
          <Panel className="space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-xs text-relax-text-secondary flex items-center gap-1.5">
                <Terminal className="h-3.5 w-3.5" />
                Sanitized Sync &amp; Connect Events
              </span>
              <Button variant="ghost" size="sm" onClick={clearDiagnostics}>
                Clear
              </Button>
            </div>
            {diagnostics.length === 0 ? (
              <p className="text-xs text-relax-text-muted">No diagnostic events recorded yet.</p>
            ) : (
              <div className="space-y-1.5 max-h-48 overflow-y-auto">
                {diagnostics.map((entry) => (
                  <div
                    key={entry.id}
                    className="flex items-center justify-between gap-2 rounded border border-relax-border bg-relax-bg-secondary px-2.5 py-1.5 text-xs"
                  >
                    <span className="text-relax-text truncate">{entry.message}</span>
                    <Badge variant="outline">{entry.category}</Badge>
                  </div>
                ))}
              </div>
            )}
          </Panel>
        </Section>
      </div>
    </Container>
  );
}
