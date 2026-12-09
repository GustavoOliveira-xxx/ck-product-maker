import { z } from "../../shared/zod-locale";
import { nowIso } from "../../shared/ids";
import { parseSpec } from "../../shared/schema";
import { badRequest } from "../errors";
import { fileResult, parseBody, type AppContext } from "../context";
import type { Router } from "../router";
import { storeNames, type StoreName } from "../db";
import { getSetting, setSetting } from "../services/settings";
import { logActivity } from "../services/activity";
import type { AssetDataRow, AssetRow } from "../services/assets";
import type { ProjectRow, VersionRow } from "../services/projects";

export const BACKUP_FORMAT = "ck-product-maker/backup";

const toB64 = (bytes: Uint8Array) => {
  let s = "";
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(s);
};

const fromB64 = (s: string) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));

const settingKeys = ["ui", "vinheta", "export", "brand", "ai", "profile"];

const backupSchema = z.object({
  format: z.literal(BACKUP_FORMAT),
  version: z.literal(1),
  projects: z.array(z.record(z.string(), z.unknown())).default([]),
  versions: z.array(z.record(z.string(), z.unknown())).default([]),
  activity: z.array(z.record(z.string(), z.unknown())).default([]),
  identities: z.array(z.record(z.string(), z.unknown())).default([]),
  settings: z.record(z.string(), z.unknown()).default({}),
  assets: z.array(z.object({ id: z.string(), data: z.string() }).passthrough()).default([]),
});

export function dataRoutes(app: Router, ctx: AppContext) {
  const t = <T extends object>(name: StoreName) => ctx.db.table<T>(name);

  app.get("/api/auth/me", async () => ({ user: ctx.user() }));

  app.put("/api/auth/profile", async (req) => {
    const body = parseBody(z.object({ name: z.string().trim().min(2, "Informe seu nome.").max(120) }), req.body);
    await setSetting(ctx.db, "profile", { name: body.name });
    profileCache.name = body.name;
    return { user: ctx.user() };
  });

  app.get("/api/data/summary", async () => {
    const assets = await t<AssetRow>("assets").all();
    const estimate = await globalThis.navigator?.storage?.estimate?.().catch(() => null);
    return {
      projects: (await t<ProjectRow>("projects").all()).filter((p) => !p.deletedAt).length,
      versions: (await t<VersionRow>("versions").all()).length,
      identities: (await t("identities").all()).length,
      assets: assets.length,
      assetBytes: assets.reduce((a, x) => a + x.size, 0),
      usage: estimate?.usage ?? null,
      quota: estimate?.quota ?? null,
      persisted: (await globalThis.navigator?.storage?.persisted?.().catch(() => false)) ?? false,
    };
  });

  app.get("/api/data/export", async () => {
    const data = await t<AssetDataRow>("assetData").all();
    const byId = new Map(data.map((d) => [d.id, d]));
    const settings: Record<string, unknown> = {};
    for (const k of settingKeys) {
      const v = await getSetting(ctx.db, k, undefined as unknown);
      if (v !== undefined) settings[k] = v;
    }
    const payload = {
      format: BACKUP_FORMAT,
      version: 1,
      exportedAt: nowIso(),
      projects: (await t<ProjectRow>("projects").all()).filter((p) => !p.deletedAt),
      versions: await t("versions").all(),
      activity: await t("activity").all(),
      identities: await t("identities").all(),
      settings,
      assets: (await t<AssetRow>("assets").all()).map((a) => ({ ...a, data: byId.get(a.id) ? toB64(new Uint8Array(byId.get(a.id)!.bytes)) : "" })),
    };
    const day = nowIso().slice(0, 10);
    return fileResult(`ck-product-maker-backup-${day}.json`, "application/json; charset=utf-8", JSON.stringify(payload));
  });

  app.post("/api/data/import", async (req) => {
    let raw: unknown = req.body;
    if (typeof raw === "string") {
      try {
        raw = JSON.parse(raw);
      } catch {
        throw badRequest("O arquivo não é um JSON válido.");
      }
    }
    const parsed = backupSchema.safeParse(raw);
    if (!parsed.success) throw badRequest("Arquivo de backup inválido ou de outra aplicação.");
    const b = parsed.data;
    return ctx.db.exclusive(async () => {
      let projects = 0;
      for (const p of b.projects) {
        if (typeof p.id !== "string") continue;
        await t("projects").put({ ...(p as unknown as ProjectRow), spec: parseSpec(p.spec), deletedAt: null });
        projects++;
      }
      for (const v of b.versions) if (typeof v.id === "string") await t("versions").put({ ...(v as unknown as VersionRow), spec: parseSpec(v.spec) });
      for (const a of b.activity) if (typeof a.id === "string") await t("activity").put(a);
      for (const i of b.identities) if (typeof i.id === "string") await t("identities").put(i);
      for (const [k, v] of Object.entries(b.settings)) if (settingKeys.includes(k)) await setSetting(ctx.db, k, v);
      let assets = 0;
      for (const a of b.assets) {
        if (!a.data) continue;
        const { data, ...meta } = a;
        const bytes = fromB64(data);
        await t<AssetDataRow>("assetData").put({ id: a.id, bytes: bytes.slice().buffer as ArrayBuffer });
        await t("assets").put(meta as unknown as AssetRow);
        assets++;
      }
      const profile = await getSetting<{ name?: string }>(ctx.db, "profile", {});
      if (profile.name) profileCache.name = profile.name;
      await logActivity(ctx.db, null, "data.imported", `Backup importado: ${projects} projeto(s) e ${assets} arquivo(s).`);
      return { ok: true, projects, assets, identities: b.identities.length };
    });
  });

  app.delete("/api/data", async (req) => {
    parseBody(z.object({ confirm: z.literal("APAGAR", { message: "Digite APAGAR para confirmar." }) }), req.body);
    await ctx.db.exclusive(async () => {
      for (const s of storeNames) if (s !== "meta") await t(s).clear();
    });
    profileCache.name = "";
    return { ok: true };
  });

  app.post("/api/data/persist", async () => {
    const ok = (await globalThis.navigator?.storage?.persist?.().catch(() => false)) ?? false;
    return { persisted: ok };
  });
}

export const profileCache = { name: "" };
