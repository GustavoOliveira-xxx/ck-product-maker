import type { LocalDb } from "../db";

export async function getSetting<T>(db: LocalDb, key: string, fallback: T): Promise<T> {
  const v = await db.table<{ value: T }>("settings").get(key);
  return v ? v.value : fallback;
}

export async function setSetting(db: LocalDb, key: string, value: unknown) {
  await db.table<{ value: unknown }>("settings").put({ value }, key);
}
