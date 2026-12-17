import { CollectionBinder, HallOfFame, SavedRunState } from '../types/game';

const DB_NAME = 'chrome_court_vault_db';
const DB_VERSION = 1;
const STORE_NAME = 'kv';

type VaultKey = 'hof' | 'binder' | 'active_run';

let dbPromise: Promise<IDBDatabase | null> | null = null;
let activeRunWriteEpoch = 0;

export function getActiveRunWriteEpoch(): number {
  return activeRunWriteEpoch;
}

export function bumpActiveRunWriteEpoch(): number {
  activeRunWriteEpoch += 1;
  return activeRunWriteEpoch;
}

export function requestPersistentStorage(): void {
  try {
    if (typeof navigator !== 'undefined' && navigator.storage?.persist) {
      void navigator.storage.persist().catch(() => {});
    }
  } catch {
    // Ignore unsupported environments
  }
}

function openDb(): Promise<IDBDatabase | null> {
  if (typeof indexedDB === 'undefined') return Promise.resolve(null);
  if (dbPromise) return dbPromise;

  dbPromise = new Promise<IDBDatabase | null>((resolve) => {
    try {
      const req = indexedDB.open(DB_NAME, DB_VERSION);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(STORE_NAME)) {
          db.createObjectStore(STORE_NAME);
        }
      };
      req.onsuccess = () => {
        const db = req.result;
        db.onclose = () => {
          dbPromise = null;
        };
        db.onversionchange = () => {
          db.close();
          dbPromise = null;
        };
        resolve(db);
      };
      req.onerror = () => {
        dbPromise = null;
        resolve(null);
      };
      req.onblocked = () => {
        dbPromise = null;
        resolve(null);
      };
    } catch {
      dbPromise = null;
      resolve(null);
    }
  });

  return dbPromise;
}

function idbGet<T>(db: IDBDatabase, key: VaultKey): Promise<T | null> {
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const req = tx.objectStore(STORE_NAME).get(key);
      req.onsuccess = () => resolve((req.result as T | undefined) ?? null);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

async function idbPut(key: VaultKey, value: unknown, requiredEpoch?: number): Promise<void> {
  try {
    const db = await openDb();
    if (!db) return;
    if (requiredEpoch !== undefined && requiredEpoch !== activeRunWriteEpoch) return;
    await new Promise<void>((resolve) => {
      try {
        const tx = db.transaction(STORE_NAME, 'readwrite');
        tx.objectStore(STORE_NAME).put(value, key);
        tx.oncomplete = () => resolve();
        tx.onerror = () => resolve();
        tx.onabort = () => resolve();
      } catch {
        dbPromise = null;
        resolve();
      }
    });
  } catch {
    // Graceful no-op in Private Browsing / quota failure
  }
}

async function idbDelete(key: VaultKey, requiredEpoch?: number): Promise<void> {
  try {
    const db = await openDb();
    if (!db) return;
    if (requiredEpoch !== undefined && requiredEpoch !== activeRunWriteEpoch) return;
    await new Promise<void>((resolve) => {
      try {
        const tx = db.transaction(STORE_NAME, 'readwrite');
        tx.objectStore(STORE_NAME).delete(key);
        tx.oncomplete = () => resolve();
        tx.onerror = () => resolve();
        tx.onabort = () => resolve();
      } catch {
        dbPromise = null;
        resolve();
      }
    });
  } catch {
    // Graceful no-op
  }
}

export interface IdbVaultSnapshot {
  available: boolean;
  hof: unknown | null;
  binder: unknown | null;
  activeRun: unknown | null;
}

export async function readIdbVaultWithTimeout(timeoutMs = 1500): Promise<IdbVaultSnapshot> {
  const fallback: IdbVaultSnapshot = {
    available: false,
    hof: null,
    binder: null,
    activeRun: null,
  };
  if (typeof indexedDB === 'undefined') return fallback;

  let timerId: ReturnType<typeof setTimeout> | null = null;
  const timeoutPromise = new Promise<IdbVaultSnapshot>((resolve) => {
    timerId = globalThis.setTimeout(() => resolve(fallback), timeoutMs);
  });

  const readPromise = (async (): Promise<IdbVaultSnapshot> => {
    const db = await openDb();
    if (!db) return fallback;
    const [hof, binder, activeRun] = await Promise.all([
      idbGet<HallOfFame>(db, 'hof'),
      idbGet<CollectionBinder>(db, 'binder'),
      idbGet<SavedRunState>(db, 'active_run'),
    ]);
    return { available: true, hof, binder, activeRun };
  })();

  try {
    return await Promise.race([readPromise, timeoutPromise]);
  } finally {
    if (timerId !== null) globalThis.clearTimeout(timerId);
  }
}

export function mirrorHofToIdb(hof: HallOfFame): void {
  void idbPut('hof', hof);
}

export function mirrorBinderToIdb(binder: CollectionBinder): void {
  void idbPut('binder', binder);
}

export function mirrorActiveRunToIdb(run: SavedRunState, epoch: number): void {
  void idbPut('active_run', run, epoch);
}

export function deleteActiveRunFromIdb(epoch: number): void {
  void idbDelete('active_run', epoch);
}
