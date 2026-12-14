const DB_NAME = "segdoc-draft-sync";
const STORE_NAME = "pending-drafts";
const DB_VERSION = 1;

export type PendingDraft<T = unknown> = {
  key: string;
  revision: string;
  payload: T;
  createdAt: number;
  updatedAt: number;
  attempts: number;
  nextAttemptAt: number;
};

export interface DraftQueueStorage {
  get<T = unknown>(key: string): Promise<PendingDraft<T> | null>;
  put<T = unknown>(entry: PendingDraft<T>): Promise<void>;
  removeIfRevision(key: string, revision: string): Promise<boolean>;
  remove(key: string): Promise<void>;
  listDue(now?: number): Promise<PendingDraft[]>;
}

const openDatabase = (): Promise<IDBDatabase> =>
  new Promise((resolve, reject) => {
    if (typeof indexedDB === "undefined") {
      reject(new Error("Armazenamento local indisponível."));
      return;
    }
    const request = indexedDB.open(DB_NAME, DB_VERSION);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME, { keyPath: "key" });
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error || new Error("Falha ao abrir fila local."));
  });

const requestResult = <T>(request: IDBRequest<T>): Promise<T> =>
  new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error || new Error("Falha na fila local."));
  });

export const createIndexedDbDraftQueue = (): DraftQueueStorage => ({
  async get(key) {
    const db = await openDatabase();
    try {
      const tx = db.transaction(STORE_NAME, "readonly");
      return ((await requestResult(tx.objectStore(STORE_NAME).get(key))) as PendingDraft | undefined) || null;
    } finally {
      db.close();
    }
  },
  async put(entry) {
    const db = await openDatabase();
    try {
      const tx = db.transaction(STORE_NAME, "readwrite");
      await requestResult(tx.objectStore(STORE_NAME).put(entry));
    } finally {
      db.close();
    }
  },
  async removeIfRevision(key, revision) {
    const db = await openDatabase();
    try {
      const tx = db.transaction(STORE_NAME, "readwrite");
      const store = tx.objectStore(STORE_NAME);
      const current = await requestResult<PendingDraft | undefined>(store.get(key));
      if (!current || current.revision !== revision) return false;
      await requestResult(store.delete(key));
      return true;
    } finally {
      db.close();
    }
  },
  async remove(key) {
    const db = await openDatabase();
    try {
      const tx = db.transaction(STORE_NAME, "readwrite");
      await requestResult(tx.objectStore(STORE_NAME).delete(key));
    } finally {
      db.close();
    }
  },
  async listDue(now = Date.now()) {
    const db = await openDatabase();
    try {
      const tx = db.transaction(STORE_NAME, "readonly");
      const rows = (await requestResult<PendingDraft[]>(tx.objectStore(STORE_NAME).getAll())) || [];
      return rows.filter((r) => r.nextAttemptAt <= now).sort((a, b) => a.updatedAt - b.updatedAt);
    } finally {
      db.close();
    }
  },
});

const defaultQueue = createIndexedDbDraftQueue();

/** Grava (ou substitui) o rascunho local — write-ahead antes do banco. */
export async function enqueueDraft<T>(
  key: string,
  payload: T,
  previous?: PendingDraft<T> | null,
  now = Date.now(),
): Promise<PendingDraft<T>> {
  const entry: PendingDraft<T> = {
    key,
    revision: crypto.randomUUID(),
    payload,
    createdAt: previous?.createdAt ?? now,
    updatedAt: now,
    attempts: 0,
    nextAttemptAt: now,
  };
  await defaultQueue.put(entry);
  return entry;
}

export async function readDraft<T>(key: string): Promise<PendingDraft<T> | null> {
  return defaultQueue.get<T>(key);
}

export async function clearDraft(key: string, revision?: string): Promise<void> {
  if (revision) {
    await defaultQueue.removeIfRevision(key, revision);
    return;
  }
  await defaultQueue.remove(key);
}

export async function markDraftRetry(key: string, attempts: number, now = Date.now()): Promise<void> {
  const current = await defaultQueue.get(key);
  if (!current) return;
  const delay = Math.min(60_000, 1_000 * 2 ** Math.min(attempts, 5));
  await defaultQueue.put({
    ...current,
    attempts,
    nextAttemptAt: now + delay,
  });
}

export const isLikelyOfflineError = (error: unknown) => {
  if (typeof navigator !== "undefined" && !navigator.onLine) return true;
  const message = error instanceof Error
    ? error.message
    : error && typeof error === "object" && "message" in error
      ? String((error as { message?: unknown }).message || "")
      : String(error || "");
  return /offline|failed to fetch|network|timeout|ERR_INTERNET|Load failed/i.test(message);
};
