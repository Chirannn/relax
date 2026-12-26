export interface OfflineBlobStore {
  putBlob(id: string, blob: Blob): Promise<void>;
  getBlob(id: string): Promise<Blob | null>;
  deleteBlob(id: string): Promise<void>;
  clearAll(): Promise<void>;
}

export class InMemoryOfflineBlobStore implements OfflineBlobStore {
  private map = new Map<string, Blob>();

  async putBlob(id: string, blob: Blob): Promise<void> {
    this.map.set(id, blob);
  }

  async getBlob(id: string): Promise<Blob | null> {
    return this.map.get(id) ?? null;
  }

  async deleteBlob(id: string): Promise<void> {
    this.map.delete(id);
  }

  async clearAll(): Promise<void> {
    this.map.clear();
  }
}

export class IndexedDbOfflineBlobStore implements OfflineBlobStore {
  private readonly dbName = 'relax-offline-media';
  private readonly storeName = 'blobs';

  private openDb(): Promise<IDBDatabase> {
    return new Promise((resolve, reject) => {
      if (typeof indexedDB === 'undefined') {
        reject(new Error('IndexedDB unavailable'));
        return;
      }
      const req = indexedDB.open(this.dbName, 1);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(this.storeName)) {
          db.createObjectStore(this.storeName);
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
  }

  async putBlob(id: string, blob: Blob): Promise<void> {
    const db = await this.openDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(this.storeName, 'readwrite');
      tx.objectStore(this.storeName).put(blob, id);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  }

  async getBlob(id: string): Promise<Blob | null> {
    const db = await this.openDb();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(this.storeName, 'readonly');
      const req = tx.objectStore(this.storeName).get(id);
      req.onsuccess = () => resolve((req.result as Blob | undefined) ?? null);
      req.onerror = () => reject(req.error);
    });
  }

  async deleteBlob(id: string): Promise<void> {
    const db = await this.openDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(this.storeName, 'readwrite');
      tx.objectStore(this.storeName).delete(id);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  }

  async clearAll(): Promise<void> {
    const db = await this.openDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(this.storeName, 'readwrite');
      tx.objectStore(this.storeName).clear();
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  }
}

export class StorageBudgetGuard {
  hasSufficientBudget(params: {
    currentManagedBytes: number;
    expectedBytes: number | null;
    budgetMb: number;
  }): boolean {
    if (params.budgetMb <= 0) return true; // No app limit
    const budgetBytes = params.budgetMb * 1024 * 1024;
    const needed = params.expectedBytes && params.expectedBytes > 0 ? params.expectedBytes : 0;
    return params.currentManagedBytes + needed <= budgetBytes;
  }
}
