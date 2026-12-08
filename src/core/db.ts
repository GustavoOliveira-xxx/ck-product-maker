export const storeNames = ["projects", "versions", "activity", "assets", "assetData", "settings", "identities", "providers", "aiLogs", "meta"] as const;
export type StoreName = (typeof storeNames)[number];

const indexes: Partial<Record<StoreName, string[]>> = {
  versions: ["projectId"],
  activity: ["createdAt"],
  aiLogs: ["createdAt"],
};

function wrap<T>(req: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

export class Table<T extends object> {
  constructor(private db: LocalDb, private name: StoreName) {}

  private async store(mode: IDBTransactionMode) {
    const idb = await this.db.open();
    return idb.transaction(this.name, mode).objectStore(this.name);
  }

  async get(key: string): Promise<T | undefined> {
    return wrap((await this.store("readonly")).get(key)) as Promise<T | undefined>;
  }

  async all(): Promise<T[]> {
    return wrap((await this.store("readonly")).getAll()) as Promise<T[]>;
  }

  async where(index: string, value: string): Promise<T[]> {
    return wrap((await this.store("readonly")).index(index).getAll(value)) as Promise<T[]>;
  }

  async put(value: T, key?: string): Promise<void> {
    await wrap((await this.store("readwrite")).put(value, key));
  }

  async delete(key: string): Promise<boolean> {
    const s = await this.store("readwrite");
    const exists = (await wrap(s.count(key))) > 0;
    if (exists) await wrap(s.delete(key));
    return exists;
  }

  async clear(): Promise<void> {
    await wrap((await this.store("readwrite")).clear());
  }
}

export class LocalDb {
  private handle: Promise<IDBDatabase> | null = null;
  private queue: Promise<unknown> = Promise.resolve();

  constructor(public name = "ck-product-maker") {}

  open(): Promise<IDBDatabase> {
    if (!this.handle) {
      this.handle = new Promise((resolve, reject) => {
        const req = indexedDB.open(this.name, 1);
        req.onupgradeneeded = () => {
          const db = req.result;
          for (const s of storeNames) {
            if (db.objectStoreNames.contains(s)) continue;
            const keyPath = s === "settings" || s === "meta" ? undefined : "id";
            const os = db.createObjectStore(s, keyPath ? { keyPath } : undefined);
            for (const ix of indexes[s] ?? []) os.createIndex(ix, ix);
          }
        };
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => reject(req.error);
        req.onblocked = () => reject(new Error("O banco local está bloqueado por outra aba. Feche as outras abas do CK Product Maker."));
      });
    }
    return this.handle;
  }

  table<T extends object>(name: StoreName) {
    return new Table<T>(this, name);
  }

  exclusive<T>(fn: () => Promise<T>): Promise<T> {
    const locks = (globalThis.navigator as Navigator | undefined)?.locks;
    const run = () => (locks ? locks.request(`${this.name}:write`, fn) : fn());
    const next = this.queue.then(run, run);
    this.queue = next.catch(() => undefined);
    return next as Promise<T>;
  }

  async close() {
    if (this.handle) (await this.handle).close();
    this.handle = null;
  }
}
