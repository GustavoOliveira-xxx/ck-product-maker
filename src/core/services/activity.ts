import type { LocalDb } from "../db";
import { nowIso, uid } from "../../shared/ids";

export interface ActivityRow {
  id: string;
  projectId: string | null;
  type: string;
  message: string;
  createdAt: string;
}

export async function logActivity(db: LocalDb, projectId: string | null, type: string, message: string) {
  await db.table<ActivityRow>("activity").put({ id: uid("act"), projectId, type, message: message.slice(0, 500), createdAt: nowIso() });
}

export async function recentActivity(db: LocalDb, limit = 20) {
  const rows = await db.table<ActivityRow>("activity").all();
  return rows
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
    .slice(0, limit)
    .map((r) => ({ id: r.id, project_id: r.projectId, type: r.type, message: r.message, created_at: r.createdAt }));
}
