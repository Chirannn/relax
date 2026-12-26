import type {
  SyncActionType,
  SyncEntityType,
  SyncOperation,
} from '@relax/shared-types';

const STORAGE_KEY = 'relax.sync.outbox.v1';

export interface OutboxStorageAdapter {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

class MemoryOutboxStorage implements OutboxStorageAdapter {
  private data = new Map<string, string>();
  getItem(key: string): string | null {
    return this.data.get(key) ?? null;
  }
  setItem(key: string, value: string): void {
    this.data.set(key, value);
  }
}

function getDefaultStorage(): OutboxStorageAdapter {
  if (typeof globalThis !== 'undefined' && 'localStorage' in globalThis) {
    try {
      const storage = (globalThis as { localStorage?: OutboxStorageAdapter }).localStorage;
      if (storage && typeof storage.getItem === 'function') {
        return storage;
      }
    } catch {
      // Fallback to in-memory storage when localStorage is restricted
    }
  }
  return new MemoryOutboxStorage();
}

export class OfflineOutboxManager {
  private operations: SyncOperation[] = [];
  private storage: OutboxStorageAdapter;
  private storageKey: string;

  constructor(storage?: OutboxStorageAdapter, storageKey = STORAGE_KEY) {
    this.storage = storage ?? getDefaultStorage();
    this.storageKey = storageKey;
    this.load();
  }

  private load(): void {
    const raw = this.storage.getItem(this.storageKey);
    if (!raw) {
      this.operations = [];
      return;
    }
    try {
      const parsed = JSON.parse(raw) as SyncOperation[];
      this.operations = Array.isArray(parsed) ? parsed : [];
    } catch {
      this.operations = [];
    }
  }

  private persist(): void {
    this.storage.setItem(this.storageKey, JSON.stringify(this.operations));
  }

  enqueue(input: {
    operationId?: string;
    deviceId: string;
    entityType: SyncEntityType;
    entityId: string;
    action: SyncActionType;
    payload: Record<string, unknown>;
    baseRevision: number;
    clientTimestamp?: number;
  }): SyncOperation {
    const now = input.clientTimestamp ?? Date.now();
    // Deduplicate pending operations targeting the exact same entity & action
    const existingIndex = this.operations.findIndex(
      (op) =>
        op.status === 'pending' &&
        op.entityType === input.entityType &&
        op.entityId === input.entityId &&
        op.action === input.action,
    );

    const nextOp: SyncOperation = {
      operationId:
        input.operationId ??
        `op_${now}_${Math.random().toString(36).slice(2, 8)}`,
      deviceId: input.deviceId,
      entityType: input.entityType,
      entityId: input.entityId,
      action: input.action,
      payload: input.payload,
      baseRevision: input.baseRevision,
      clientTimestamp: now,
      status: 'pending',
      retryCount: 0,
      errorMessage: null,
    };

    if (existingIndex >= 0) {
      const prev = this.operations[existingIndex];
      this.operations[existingIndex] = {
        ...nextOp,
        operationId: prev.operationId,
      };
    } else {
      this.operations.push(nextOp);
    }

    this.persist();
    return existingIndex >= 0
      ? this.operations[existingIndex]
      : nextOp;
  }

  getPending(): SyncOperation[] {
    return this.operations.filter(
      (op) => op.status === 'pending' || op.status === 'failed',
    );
  }

  getAll(): SyncOperation[] {
    return [...this.operations];
  }

  markInFlight(operationIds: string[]): void {
    const ids = new Set(operationIds);
    this.operations = this.operations.map((op) =>
      ids.has(op.operationId) ? { ...op, status: 'in_flight' } : op,
    );
    this.persist();
  }

  markApplied(operationIds: string[]): void {
    const ids = new Set(operationIds);
    this.operations = this.operations.filter((op) => !ids.has(op.operationId));
    this.persist();
  }

  markFailed(operationIds: string[], errorMessage: string): void {
    const ids = new Set(operationIds);
    this.operations = this.operations.map((op) =>
      ids.has(op.operationId)
        ? {
            ...op,
            status: 'failed',
            retryCount: op.retryCount + 1,
            errorMessage,
          }
        : op,
    );
    this.persist();
  }

  clear(): void {
    this.operations = [];
    this.persist();
  }
}
