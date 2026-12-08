import { LocalDb } from "./db";
import { Vault } from "./vault";
import { HttpError } from "./errors";
import { isFile, type AppContext, type FileResult, type SessionUser } from "./context";
import { Router } from "./router";
import { projectRoutes } from "./routes/projects";
import { libraryRoutes } from "./routes/library";
import { assetRoutes } from "./routes/assets";
import { aiRoutes } from "./routes/ai";
import { dataRoutes, profileCache } from "./routes/data";
import { getSetting } from "./services/settings";

export { HttpError, isFile };
export type { FileResult };

export interface Core {
  ctx: AppContext;
  handle(method: string, url: string, body?: unknown): Promise<unknown>;
  close(): Promise<void>;
}

export const DEFAULT_NAME = "Você";

export async function createCore(opts: { dbName?: string; maxUploadMb?: number } = {}): Promise<Core> {
  const db = new LocalDb(opts.dbName);
  await db.open();
  const profile = await getSetting<{ name?: string }>(db, "profile", {});
  profileCache.name = profile.name ?? "";
  const user = (): SessionUser => ({ id: "local", name: profileCache.name || DEFAULT_NAME, email: "", role: "admin" });
  const ctx: AppContext = { db, vault: new Vault(db), config: { maxUploadBytes: (opts.maxUploadMb ?? 25) * 1024 * 1024 }, user };
  const router = new Router();
  projectRoutes(router, ctx);
  libraryRoutes(router, ctx);
  assetRoutes(router, ctx);
  aiRoutes(router, ctx);
  dataRoutes(router, ctx);
  router.get("/api/health", async () => ({ ok: true, database: "indexeddb" }));
  return {
    ctx,
    handle: (method, url, body) => router.handle(method.toUpperCase(), url, body),
    close: () => db.close(),
  };
}
