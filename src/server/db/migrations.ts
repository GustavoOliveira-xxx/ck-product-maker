import type { Db, Dialect } from "./driver";

const blob = (d: Dialect) => (d === "postgres" ? "BYTEA" : "BLOB");

const migrations: Array<{ version: number; up: (d: Dialect) => string[] }> = [
  {
    version: 1,
    up: (d) => [
      `CREATE TABLE users (id TEXT PRIMARY KEY, email TEXT NOT NULL UNIQUE, name TEXT NOT NULL, password_hash TEXT NOT NULL, role TEXT NOT NULL DEFAULT 'member', created_at TEXT NOT NULL, last_login_at TEXT)`,
      `CREATE TABLE sessions (id TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE, created_at TEXT NOT NULL, expires_at TEXT NOT NULL, user_agent TEXT, ip TEXT)`,
      `CREATE INDEX idx_sessions_user ON sessions(user_id)`,
      `CREATE TABLE projects (id TEXT PRIMARY KEY, owner_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE, name TEXT NOT NULL, description TEXT NOT NULL DEFAULT '', template_id TEXT NOT NULL DEFAULT 'blank', status TEXT NOT NULL, phase TEXT NOT NULL, progress INTEGER NOT NULL DEFAULT 0, revision INTEGER NOT NULL DEFAULT 1, spec TEXT NOT NULL, pending_count INTEGER NOT NULL DEFAULT 0, document_count INTEGER NOT NULL DEFAULT 0, created_at TEXT NOT NULL, updated_at TEXT NOT NULL, last_opened_at TEXT NOT NULL, deleted_at TEXT)`,
      `CREATE INDEX idx_projects_owner ON projects(owner_id, updated_at)`,
      `CREATE TABLE project_versions (id TEXT PRIMARY KEY, project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE, version INTEGER NOT NULL, summary TEXT NOT NULL, sections TEXT NOT NULL, reason TEXT NOT NULL DEFAULT '', author_id TEXT, author_name TEXT NOT NULL, spec TEXT NOT NULL, created_at TEXT NOT NULL, UNIQUE (project_id, version))`,
      `CREATE TABLE activity (id TEXT PRIMARY KEY, owner_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE, project_id TEXT, type TEXT NOT NULL, message TEXT NOT NULL, created_at TEXT NOT NULL)`,
      `CREATE INDEX idx_activity_owner ON activity(owner_id, created_at)`,
      `CREATE TABLE assets (id TEXT PRIMARY KEY, owner_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE, project_id TEXT REFERENCES projects(id) ON DELETE CASCADE, kind TEXT NOT NULL, name TEXT NOT NULL, mime_type TEXT NOT NULL, size INTEGER NOT NULL, label TEXT NOT NULL DEFAULT '', notes TEXT NOT NULL DEFAULT '', sha256 TEXT NOT NULL, content ${blob(d)} NOT NULL, created_at TEXT NOT NULL)`,
      `CREATE INDEX idx_assets_owner ON assets(owner_id, project_id)`,
      `CREATE TABLE ai_providers (id TEXT PRIMARY KEY, owner_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE, provider TEXT NOT NULL, label TEXT NOT NULL, model TEXT NOT NULL, api_key_enc TEXT NOT NULL DEFAULT '', base_url TEXT NOT NULL DEFAULT '', is_default INTEGER NOT NULL DEFAULT 0, status TEXT NOT NULL DEFAULT 'untested', last_error TEXT NOT NULL DEFAULT '', last_tested_at TEXT, created_at TEXT NOT NULL, updated_at TEXT NOT NULL)`,
      `CREATE TABLE settings (owner_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE, key TEXT NOT NULL, value TEXT NOT NULL, PRIMARY KEY (owner_id, key))`,
      `CREATE TABLE identities (id TEXT PRIMARY KEY, owner_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE, name TEXT NOT NULL, description TEXT NOT NULL DEFAULT '', identity TEXT NOT NULL, created_at TEXT NOT NULL, updated_at TEXT NOT NULL)`,
      `CREATE TABLE ai_logs (id TEXT PRIMARY KEY, owner_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE, project_id TEXT, agent TEXT NOT NULL, provider TEXT NOT NULL, model TEXT NOT NULL, ok INTEGER NOT NULL, error TEXT NOT NULL DEFAULT '', input_chars INTEGER NOT NULL DEFAULT 0, output_chars INTEGER NOT NULL DEFAULT 0, duration_ms INTEGER NOT NULL DEFAULT 0, created_at TEXT NOT NULL)`,
      `CREATE INDEX idx_ai_logs_owner ON ai_logs(owner_id, created_at)`,
    ],
  },
];

export async function migrate(db: Db): Promise<number> {
  await db.exec(`CREATE TABLE IF NOT EXISTS schema_migrations (version INTEGER PRIMARY KEY, applied_at TEXT NOT NULL)`);
  const rows = await db.all<{ version: number }>("SELECT version FROM schema_migrations");
  const done = new Set(rows.map((r) => Number(r.version)));
  let applied = 0;
  for (const m of migrations) {
    if (done.has(m.version)) continue;
    await db.tx(async (t) => {
      for (const sql of m.up(db.dialect)) await t.exec(sql);
      await t.run("INSERT INTO schema_migrations (version, applied_at) VALUES (?, ?)", [m.version, new Date().toISOString()]);
    });
    applied++;
  }
  return applied;
}
