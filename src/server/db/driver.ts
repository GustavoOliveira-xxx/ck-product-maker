import { mkdirSync } from "node:fs";
import { dirname } from "node:path";
import pg from "pg";

export type Dialect = "sqlite" | "postgres";
export type Param = string | number | boolean | null | Buffer | Uint8Array;

export interface Db {
  dialect: Dialect;
  all<T = Record<string, unknown>>(sql: string, params?: Param[]): Promise<T[]>;
  get<T = Record<string, unknown>>(sql: string, params?: Param[]): Promise<T | undefined>;
  run(sql: string, params?: Param[]): Promise<{ changes: number }>;
  exec(sql: string): Promise<void>;
  tx<T>(fn: (db: Db) => Promise<T>): Promise<T>;
  close(): Promise<void>;
}

function toPg(sql: string): string {
  let i = 0;
  return sql.replace(/\?/g, () => `$${++i}`);
}

function normalizeRow<T>(row: Record<string, unknown>): T {
  for (const k of Object.keys(row)) {
    const v = row[k];
    if (v instanceof Uint8Array && !Buffer.isBuffer(v)) row[k] = Buffer.from(v);
    else if (typeof v === "bigint") row[k] = Number(v);
  }
  return row as T;
}

class Mutex {
  private chain: Promise<void> = Promise.resolve();
  private held = false;
  get locked() {
    return this.held;
  }
  async wait() {
    while (this.held) await this.chain;
  }
  async acquire(): Promise<() => void> {
    let release!: () => void;
    const prev = this.chain;
    this.chain = new Promise<void>((r) => (release = r));
    await prev;
    this.held = true;
    return () => {
      this.held = false;
      release();
    };
  }
}

export async function openSqlite(path: string): Promise<Db> {
  const { DatabaseSync } = await import("node:sqlite");
  if (path !== ":memory:") mkdirSync(dirname(path), { recursive: true });
  const raw = new DatabaseSync(path);
  raw.exec("PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON; PRAGMA busy_timeout = 5000;");
  const mutex = new Mutex();
  const bind = (params: Param[]) => params.map((p) => (typeof p === "boolean" ? (p ? 1 : 0) : p)) as never[];
  const make = (inTx: boolean): Db => {
    const guard = async () => {
      if (!inTx) await mutex.wait();
    };
    const db: Db = {
      dialect: "sqlite",
      async all(sql, params = []) {
        await guard();
        return raw.prepare(sql).all(...bind(params)).map((r) => normalizeRow(r as Record<string, unknown>));
      },
      async get(sql, params = []) {
        await guard();
        const r = raw.prepare(sql).get(...bind(params));
        return r ? normalizeRow(r as Record<string, unknown>) : undefined;
      },
      async run(sql, params = []) {
        await guard();
        const r = raw.prepare(sql).run(...bind(params));
        return { changes: Number(r.changes) };
      },
      async exec(sql) {
        await guard();
        raw.exec(sql);
      },
      async tx(fn) {
        if (inTx) return fn(db);
        const release = await mutex.acquire();
        try {
          raw.exec("BEGIN IMMEDIATE");
          const out = await fn(make(true));
          raw.exec("COMMIT");
          return out;
        } catch (e) {
          try {
            raw.exec("ROLLBACK");
          } catch {}
          throw e;
        } finally {
          release();
        }
      },
      async close() {
        raw.close();
      },
    };
    return db;
  };
  return make(false);
}

export async function openPostgres(url: string): Promise<Db> {
  const ssl = /sslmode=require|neon\.tech|render\.com|supabase/.test(url) ? { rejectUnauthorized: false } : undefined;
  const pool = new pg.Pool({ connectionString: url, ssl, max: 10 });
  await pool.query("SELECT 1");
  const make = (q: pg.Pool | pg.PoolClient, inTx: boolean): Db => {
    const db: Db = {
      dialect: "postgres",
      async all(sql, params = []) {
        const r = await q.query(toPg(sql), params as unknown[]);
        return r.rows.map((x) => normalizeRow(x));
      },
      async get(sql, params = []) {
        const r = await q.query(toPg(sql), params as unknown[]);
        return r.rows[0] ? normalizeRow(r.rows[0]) : undefined;
      },
      async run(sql, params = []) {
        const r = await q.query(toPg(sql), params as unknown[]);
        return { changes: r.rowCount ?? 0 };
      },
      async exec(sql) {
        await q.query(sql);
      },
      async tx(fn) {
        if (inTx) return fn(db);
        const client = await pool.connect();
        try {
          await client.query("BEGIN");
          const out = await fn(make(client, true));
          await client.query("COMMIT");
          return out;
        } catch (e) {
          await client.query("ROLLBACK").catch(() => undefined);
          throw e;
        } finally {
          client.release();
        }
      },
      async close() {
        if (!inTx) await pool.end();
      },
    };
    return db;
  };
  return make(pool, false);
}

export async function openDb(opts: { databaseUrl?: string; sqlitePath: string }): Promise<Db> {
  return opts.databaseUrl ? openPostgres(opts.databaseUrl) : openSqlite(opts.sqlitePath);
}
