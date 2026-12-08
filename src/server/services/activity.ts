import type { Db } from "../db/driver";
import { nowIso, uid } from "../../shared/ids";

export async function logActivity(db: Db, ownerId: string, projectId: string | null, type: string, message: string) {
  await db.run("INSERT INTO activity (id, owner_id, project_id, type, message, created_at) VALUES (?, ?, ?, ?, ?, ?)", [uid("act"), ownerId, projectId, type, message.slice(0, 500), nowIso()]);
}

export async function recentActivity(db: Db, ownerId: string, limit = 20) {
  return db.all<{ id: string; project_id: string | null; type: string; message: string; created_at: string }>("SELECT id, project_id, type, message, created_at FROM activity WHERE owner_id = ? ORDER BY created_at DESC LIMIT ?", [ownerId, limit]);
}
