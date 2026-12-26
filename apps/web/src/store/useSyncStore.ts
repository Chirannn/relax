import { create } from 'zustand';
import {
  HandoffStateMachine,
  OfflineOutboxManager,
  SyncDiagnostics,
} from '@relax/sync-core';
import type {
  ConnectSessionState,
  HandoffState,
  PairingCodeInfo,
  RegisteredDeviceInfo,
  RemoteCommandType,
  SyncActionType,
  SyncConflictItem,
  SyncDiagnosticEntry,
  SyncEntityType,
  SyncOperation,
  SyncPreferences,
  SyncStatusSummary,
} from '@relax/shared-types';
import { streamingApiClient } from './useStreamingStore';
import { useAuthStore } from './useAuthStore';
import { playbackController } from './usePlayerShellStore';

const DEVICE_ID_STORAGE_KEY = 'relax.connect.deviceId.v1';

function getOrCreateLocalDeviceId(): string {
  if (typeof window !== 'undefined') {
    try {
      const existing = window.localStorage.getItem(DEVICE_ID_STORAGE_KEY);
      if (existing) return existing;
      const generated = `web_${Math.random().toString(36).slice(2, 10)}`;
      window.localStorage.setItem(DEVICE_ID_STORAGE_KEY, generated);
      return generated;
    } catch {
      return 'web-local';
    }
  }
  return 'web-local';
}

const outboxManager = new OfflineOutboxManager();
const handoffMachine = new HandoffStateMachine();
const diagnostics = new SyncDiagnostics(100);

const DEFAULT_PREFERENCES: SyncPreferences = {
  syncLibrary: true,
  syncPlaylists: true,
  syncListeningHistory: true,
  syncSpokenProgress: true,
  syncPreferences: true,
  wifiOnlySync: false,
  allowRemoteControl: true,
  localDiscoveryEnabled: false,
};

interface SyncStoreState {
  currentDeviceId: string;
  devices: RegisteredDeviceInfo[];
  connectSession: ConnectSessionState | null;
  handoff: HandoffState | null;
  pairingCode: PairingCodeInfo | null;
  syncStatus: SyncStatusSummary;
  syncPreferences: SyncPreferences;
  outbox: SyncOperation[];
  conflicts: SyncConflictItem[];
  diagnostics: SyncDiagnosticEntry[];
  loading: boolean;
  error: string | null;

  refreshAll: () => Promise<void>;
  registerCurrentDevice: (deviceName?: string) => Promise<void>;
  renameDevice: (deviceId: string, deviceName: string) => Promise<void>;
  revokeDevice: (deviceId: string) => Promise<void>;
  createPairingCode: () => Promise<void>;
  claimPairingCode: (code: string, deviceName: string) => Promise<void>;
  enqueueOperation: (
    entityType: SyncEntityType,
    entityId: string,
    action: SyncActionType,
    payload: Record<string, unknown>,
  ) => void;
  syncNow: () => Promise<void>;
  updateSyncPreferences: (patch: Partial<SyncPreferences>) => Promise<void>;
  sendRemoteCommand: (
    targetDeviceId: string,
    command: RemoteCommandType,
    extras?: {
      positionSeconds?: number;
      shuffle?: boolean;
      repeatMode?: 'off' | 'all' | 'one';
      playbackSpeed?: number;
    },
  ) => Promise<void>;
  transferPlaybackToDevice: (toDeviceId: string) => Promise<void>;
  clearDiagnostics: () => void;
}

const initialDeviceId = getOrCreateLocalDeviceId();

export const useSyncStore = create<SyncStoreState>((set, get) => ({
  currentDeviceId: initialDeviceId,
  devices: [],
  connectSession: null,
  handoff: null,
  pairingCode: null,
  syncStatus: {
    accountId: null,
    currentDeviceId: initialDeviceId,
    revision: 0,
    pendingOperations: outboxManager.getPending().length,
    failedOperations: 0,
    lastSyncedAt: null,
    isOnline: typeof navigator !== 'undefined' ? navigator.onLine : true,
    isSyncing: false,
    conflictsResolved: 0,
  },
  syncPreferences: DEFAULT_PREFERENCES,
  outbox: outboxManager.getAll(),
  conflicts: [],
  diagnostics: diagnostics.getEntries(),
  loading: false,
  error: null,

  refreshAll: async () => {
    const authState = useAuthStore.getState();
    if (authState.status !== 'authenticated') {
      set({
        devices: [],
        connectSession: null,
        error: null,
        syncStatus: {
          ...get().syncStatus,
          accountId: null,
          pendingOperations: outboxManager.getPending().length,
        },
      });
      return;
    }

    set({ loading: true, error: null });
    try {
      const [status, prefs, devices, session] = await Promise.all([
        streamingApiClient.getSyncStatus(get().currentDeviceId),
        streamingApiClient.getSyncPreferences(),
        streamingApiClient.listConnectDevices(),
        streamingApiClient.getConnectSession(),
      ]);
      const pending = outboxManager.getPending();
      set({
        syncStatus: {
          ...status,
          pendingOperations: pending.length,
          failedOperations: pending.filter((op) => op.status === 'failed').length,
          conflictsResolved: get().conflicts.length,
        },
        syncPreferences: prefs,
        devices,
        connectSession: session,
        loading: false,
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to refresh sync state';
      diagnostics.record('error', 'connect', msg);
      set({
        loading: false,
        error: msg,
        diagnostics: diagnostics.getEntries(),
      });
    }
  },

  registerCurrentDevice: async (deviceName = 'RELAX Web Player') => {
    const authState = useAuthStore.getState();
    if (authState.status !== 'authenticated') return;
    set({ loading: true, error: null });
    try {
      await streamingApiClient.registerConnectDevice({
        deviceId: get().currentDeviceId,
        deviceName,
        deviceType: 'web',
        operatingSystem:
          typeof navigator !== 'undefined' ? navigator.platform || 'Web' : 'Web',
        appVersion: '0.1.0',
        canPlayAudio: true,
        canReceiveRemoteCommands: true,
        canTransferPlayback: true,
        canSyncLibrary: true,
        canPlayLocalFiles: true,
      });
      diagnostics.record('info', 'connect', `Registered device ${get().currentDeviceId}`);
      set({ diagnostics: diagnostics.getEntries() });
      await get().refreshAll();
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to register device';
      diagnostics.record('error', 'connect', msg);
      set({ loading: false, error: msg, diagnostics: diagnostics.getEntries() });
    }
  },

  renameDevice: async (deviceId, deviceName) => {
    try {
      await streamingApiClient.updateConnectDevice(deviceId, { deviceName });
      diagnostics.record('info', 'connect', `Renamed device ${deviceId}`);
      set({ diagnostics: diagnostics.getEntries() });
      await get().refreshAll();
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to rename device';
      set({ error: msg });
    }
  },

  revokeDevice: async (deviceId) => {
    try {
      await streamingApiClient.revokeConnectDevice(deviceId);
      diagnostics.record('warn', 'connect', `Revoked device authorization for ${deviceId}`);
      set({ diagnostics: diagnostics.getEntries() });
      await get().refreshAll();
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to revoke device';
      set({ error: msg });
    }
  },

  createPairingCode: async () => {
    try {
      const pairingCode = await streamingApiClient.createPairingCode(
        get().currentDeviceId,
      );
      diagnostics.record('info', 'connect', 'Created single-use device pairing code');
      set({ pairingCode, diagnostics: diagnostics.getEntries(), error: null });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to create pairing code';
      set({ error: msg });
    }
  },

  claimPairingCode: async (code, deviceName) => {
    try {
      await streamingApiClient.claimPairingCode({
        code,
        deviceName,
        deviceType: 'web',
        operatingSystem:
          typeof navigator !== 'undefined' ? navigator.platform || 'Web' : 'Web',
      });
      diagnostics.record('info', 'connect', `Claimed pairing code for ${deviceName}`);
      set({ diagnostics: diagnostics.getEntries(), error: null });
      await get().refreshAll();
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to claim pairing code';
      set({ error: msg });
    }
  },

  enqueueOperation: (entityType, entityId, action, payload) => {
    const op = outboxManager.enqueue({
      deviceId: get().currentDeviceId,
      entityType,
      entityId,
      action,
      payload,
      baseRevision: get().syncStatus.revision,
    });
    diagnostics.record(
      'info',
      'outbox',
      `Queued ${op.action} for ${op.entityType}:${op.entityId}`,
    );
    const pending = outboxManager.getPending();
    set({
      outbox: outboxManager.getAll(),
      diagnostics: diagnostics.getEntries(),
      syncStatus: {
        ...get().syncStatus,
        pendingOperations: pending.length,
      },
    });
  },

  syncNow: async () => {
    const authState = useAuthStore.getState();
    if (authState.status !== 'authenticated') return;

    const pending = outboxManager.getPending();
    set({
      syncStatus: { ...get().syncStatus, isSyncing: true },
      error: null,
    });

    try {
      if (pending.length > 0) {
        const ids = pending.map((op) => op.operationId);
        outboxManager.markInFlight(ids);
        const res = await streamingApiClient.pushSyncOperations(pending);
        outboxManager.markApplied(res.appliedOperationIds);
        diagnostics.record(
          'info',
          'delta',
          `Synced ${res.appliedOperationIds.length} operations to revision ${res.revision}`,
        );
        set({
          conflicts: [...res.conflicts, ...get().conflicts].slice(0, 50),
        });
      }

      const snapshot = await streamingApiClient.getSyncSnapshot(
        get().syncStatus.revision,
      );
      const remaining = outboxManager.getPending();
      set({
        outbox: outboxManager.getAll(),
        syncPreferences: snapshot.preferences,
        diagnostics: diagnostics.getEntries(),
        syncStatus: {
          ...get().syncStatus,
          revision: snapshot.revision,
          lastSyncedAt: snapshot.lastSyncedAt ?? new Date().toISOString(),
          pendingOperations: remaining.length,
          failedOperations: remaining.filter((o) => o.status === 'failed').length,
          isSyncing: false,
          conflictsResolved: get().conflicts.length,
        },
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Sync failed';
      outboxManager.markFailed(
        pending.map((op) => op.operationId),
        msg,
      );
      diagnostics.record('error', 'delta', msg);
      const remaining = outboxManager.getPending();
      set({
        outbox: outboxManager.getAll(),
        diagnostics: diagnostics.getEntries(),
        error: msg,
        syncStatus: {
          ...get().syncStatus,
          isSyncing: false,
          pendingOperations: remaining.length,
          failedOperations: remaining.filter((o) => o.status === 'failed').length,
        },
      });
    }
  },

  updateSyncPreferences: async (patch) => {
    const prev = get().syncPreferences;
    const optimistic = { ...prev, ...patch };
    set({ syncPreferences: optimistic });
    const authState = useAuthStore.getState();
    if (authState.status !== 'authenticated') return;
    try {
      const updated = await streamingApiClient.updateSyncPreferences(patch);
      set({ syncPreferences: updated });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to update sync preferences';
      set({ syncPreferences: prev, error: msg });
    }
  },

  sendRemoteCommand: async (targetDeviceId, command, extras) => {
    try {
      const res = await streamingApiClient.sendRemoteCommand({
        commandId: `cmd_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
        targetDeviceId,
        senderDeviceId: get().currentDeviceId,
        command,
        ...extras,
      });
      diagnostics.record('info', 'connect', `Sent ${command} to ${targetDeviceId}`);
      set({
        connectSession: res.session,
        diagnostics: diagnostics.getEntries(),
        error: null,
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Remote command failed';
      diagnostics.record('error', 'connect', msg);
      set({ error: msg, diagnostics: diagnostics.getEntries() });
    }
  },

  transferPlaybackToDevice: async (toDeviceId) => {
    const playerState = playbackController.getState();
    const fromDeviceId = get().currentDeviceId;
    const trackArtist =
      playerState.currentTrack?.artists.map((a) => a.name).join(', ') ?? null;
    const positionSeconds = Math.max(0, playerState.positionMs / 1000);
    try {
      const preparing = handoffMachine.start({
        fromDeviceId,
        toDeviceId,
        trackId: playerState.currentTrack?.id ?? null,
        trackTitle: playerState.currentTrack?.title ?? null,
        trackArtist,
        positionSeconds,
        wasPlaying: playerState.status === 'playing',
      });
      set({ handoff: preparing, error: null });

      const transferring = handoffMachine.transition('transferring');
      set({ handoff: transferring });

      const res = await streamingApiClient.transferPlaybackHandoff({
        fromDeviceId,
        toDeviceId,
        trackId: playerState.currentTrack?.id ?? null,
        trackTitle: playerState.currentTrack?.title ?? null,
        trackArtist,
        positionSeconds,
        wasPlaying: playerState.status === 'playing',
        confirmImmediate: true,
      });

      handoffMachine.transition('resumed');
      const confirmed = handoffMachine.transition('confirmed');
      if (playerState.status === 'playing') {
        playbackController.engine.pause();
      }
      diagnostics.record('info', 'handoff', `Transferred playback to ${toDeviceId}`);
      set({
        handoff: confirmed,
        connectSession: res.session,
        diagnostics: diagnostics.getEntries(),
      });
      await get().refreshAll();
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Playback handoff failed';
      const rolledBack = handoffMachine.getState()
        ? handoffMachine.rollback(msg)
        : null;
      diagnostics.record('error', 'handoff', msg);
      set({
        handoff: rolledBack,
        error: msg,
        diagnostics: diagnostics.getEntries(),
      });
    }
  },

  clearDiagnostics: () => {
    diagnostics.clear();
    set({ diagnostics: [] });
  },
}));
