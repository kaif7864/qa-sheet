import { Sheet, SheetTemplate } from '../types/sheet';

const DB_NAME = 'qa_sheet_studio_db';
const DB_VERSION = 1;
const SHEETS_STORE = 'sheets';
const TEMPLATES_STORE = 'templates';
const META_STORE = 'meta';

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(SHEETS_STORE)) {
        db.createObjectStore(SHEETS_STORE, { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains(TEMPLATES_STORE)) {
        db.createObjectStore(TEMPLATES_STORE, { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains(META_STORE)) {
        db.createObjectStore(META_STORE, { keyPath: 'key' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error ?? new Error('Failed to open IndexedDB'));
  });
}

function runTx<T>(
  storeName: string,
  mode: IDBTransactionMode,
  fn: (store: IDBObjectStore) => IDBRequest<T>
): Promise<T> {
  return openDb().then(
    (db) =>
      new Promise<T>((resolve, reject) => {
        const tx = db.transaction(storeName, mode);
        const store = tx.objectStore(storeName);
        const req = fn(store);
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => reject(req.error ?? new Error('IndexedDB transaction failed'));
        tx.oncomplete = () => db.close();
      })
  );
}

export async function getAllSheets(): Promise<Sheet[]> {
  const list = await runTx<Sheet[]>(SHEETS_STORE, 'readonly', (s) => s.getAll());
  return (list ?? []).sort((a, b) => b.updatedAt - a.updatedAt);
}

export async function saveSheetLocal(sheet: Sheet): Promise<void> {
  await runTx(SHEETS_STORE, 'readwrite', (s) => s.put(sheet));
}

export async function deleteSheetLocal(sheetId: string): Promise<void> {
  await runTx(SHEETS_STORE, 'readwrite', (s) => s.delete(sheetId));
}

export async function getCustomTemplates(): Promise<SheetTemplate[]> {
  const list = await runTx<SheetTemplate[]>(TEMPLATES_STORE, 'readonly', (s) => s.getAll());
  return list ?? [];
}

export async function saveCustomTemplate(template: SheetTemplate): Promise<void> {
  await runTx(TEMPLATES_STORE, 'readwrite', (s) => s.put(template));
}

export async function deleteCustomTemplate(templateId: string): Promise<void> {
  await runTx(TEMPLATES_STORE, 'readwrite', (s) => s.delete(templateId));
}

export async function getMetaValue<T>(key: string): Promise<T | undefined> {
  const row = await runTx<{ key: string; value: T } | undefined>(META_STORE, 'readonly', (s) =>
    s.get(key)
  );
  return row?.value;
}

export async function setMetaValue<T>(key: string, value: T): Promise<void> {
  await runTx(META_STORE, 'readwrite', (s) => s.put({ key, value }));
}

export interface OfflineSyncQueue {
  unsyncedSheetIds: string[];
  unsyncedRowKeys: string[];
  dirtyRowKeys: string[];
  pendingDeleteRowKeys: string[];
  dirtySheetMetaIds: string[];
}

const EMPTY_QUEUE: OfflineSyncQueue = {
  unsyncedSheetIds: [],
  unsyncedRowKeys: [],
  dirtyRowKeys: [],
  pendingDeleteRowKeys: [],
  dirtySheetMetaIds: [],
};

export async function getOfflineSyncQueue(): Promise<OfflineSyncQueue> {
  const stored = await getMetaValue<Partial<OfflineSyncQueue>>('offlineSyncQueue');
  return {
    unsyncedSheetIds: stored?.unsyncedSheetIds ?? EMPTY_QUEUE.unsyncedSheetIds,
    unsyncedRowKeys: stored?.unsyncedRowKeys ?? EMPTY_QUEUE.unsyncedRowKeys,
    dirtyRowKeys: stored?.dirtyRowKeys ?? EMPTY_QUEUE.dirtyRowKeys,
    pendingDeleteRowKeys: stored?.pendingDeleteRowKeys ?? EMPTY_QUEUE.pendingDeleteRowKeys,
    dirtySheetMetaIds: stored?.dirtySheetMetaIds ?? EMPTY_QUEUE.dirtySheetMetaIds,
  };
}

export async function saveOfflineSyncQueue(queue: OfflineSyncQueue): Promise<void> {
  await setMetaValue('offlineSyncQueue', queue);
}
