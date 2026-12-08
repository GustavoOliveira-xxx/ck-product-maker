import type { FastifyInstance } from "fastify";
import { z } from "zod";
import { identitySchema, type ProjectSpec } from "../../shared/schema";
import { templates } from "../../shared/templates";
import { patterns } from "../../shared/patterns";
import { phases, documents, agentRoles, FRAMEWORK_NAME } from "../../shared/methodology";
import { ckIdentity, designTokens } from "../../shared/identity";
import { deliveryTargets } from "../../shared/delivery";
import { nowIso, uid } from "../../shared/ids";
import { notFound } from "../errors";
import { parseBody, requireUser } from "../context";
import { getSetting, setSetting } from "../ai/service";
import { getProject, saveSpec } from "../services/projects";
import { listAssets } from "../services/assets";

const logoVariants = ["principal", "mono", "light", "dark", "symbol", "transparent"] as const;

export const uiSettingsSchema = z.object({
  motion: z.enum(["full", "reduced", "off"]).default("full"),
  background: z.enum(["aurora", "particles", "grid", "minimal"]).default("aurora"),
  three: z.boolean().default(true),
  density: z.enum(["comfortable", "compact"]).default("comfortable"),
});

export const vinhetaSettingsSchema = z.object({
  enabled: z.boolean().default(true),
  source: z.enum(["official", "custom"]).default("official"),
  frequency: z.enum(["session", "daily", "always", "never"]).default("session"),
  durationMs: z.number().int().min(1500).max(20000).default(6500),
  sound: z.boolean().default(false),
});

export const exportSettingsSchema = z.object({
  includeReferences: z.boolean().default(true),
  targets: z.array(z.enum(["claude-code", "codex", "generic", "design-ai", "image-ai"])).default(["claude-code", "generic"]),
});

const brandSchema = z.object({
  logos: z.partialRecord(z.enum(logoVariants), z.string().max(60).nullable()).default({}),
  vinhetaAssetId: z.string().max(60).nullable().default(null),
});

export async function libraryRoutes(app: FastifyInstance) {
  const db = () => app.ctx.db;

  app.get("/api/meta", async () => ({
    framework: FRAMEWORK_NAME,
    phases,
    documents,
    agents: agentRoles,
    deliveryTargets,
    templates: templates.map((t) => ({ id: t.id, name: t.name, tagline: t.tagline, description: t.description, productType: t.productType, icon: t.icon, modules: t.modules.map((m) => m[0]), roles: t.roles.map((r) => r[0]), features: t.features.length, requirements: t.requirements.length, entities: t.entities.map((e) => e[0]) })),
    patterns: patterns.map((p) => ({ id: p.id, name: p.name, category: p.category, description: p.description, module: p.module, requirements: p.requirements.length, features: p.features.map((f) => f.name), entities: p.entities.map((e) => e.name) })),
  }));

  app.get("/api/settings", async (req) => {
    const u = requireUser(req);
    return {
      ui: uiSettingsSchema.parse(await getSetting(db(), u.id, "ui", {})),
      vinheta: vinhetaSettingsSchema.parse(await getSetting(db(), u.id, "vinheta", {})),
      export: exportSettingsSchema.parse(await getSetting(db(), u.id, "export", {})),
      brand: brandSchema.parse(await getSetting(db(), u.id, "brand", {})),
      limits: { maxUploadMb: Math.round(app.ctx.config.maxUploadBytes / 1024 / 1024) },
    };
  });

  app.put("/api/settings", async (req) => {
    const u = requireUser(req);
    const body = parseBody(z.object({ ui: uiSettingsSchema.optional(), vinheta: vinhetaSettingsSchema.optional(), export: exportSettingsSchema.optional(), brand: brandSchema.optional() }), req.body);
    for (const [k, v] of Object.entries(body)) if (v) await setSetting(db(), u.id, k, v);
    return { ok: true };
  });

  app.get("/api/brand", async (req) => {
    const u = requireUser(req);
    const brand = brandSchema.parse(await getSetting(db(), u.id, "brand", {}));
    const assets = await listAssets(db(), u.id, { library: true });
    const byId = new Map(assets.map((a) => [a.id, a]));
    const logos = Object.fromEntries(logoVariants.map((v) => {
      const custom = brand.logos[v] ? byId.get(brand.logos[v]!) : undefined;
      return [v, custom ? { source: "custom", url: custom.url, assetId: custom.id } : null];
    }));
    const vinheta = brand.vinhetaAssetId ? byId.get(brand.vinhetaAssetId) : undefined;
    return {
      official: { principal: "/brand/logo-ck-origem.webp", principalPng: "/brand/logo-ck-origem.png", symbol: "/brand/ck-logo.svg", vinheta: "/brand/ck-vinheta.js", emblem: "/brand/ck-emblema.js" },
      logos,
      vinheta: vinheta ? { source: "custom", url: vinheta.url, mimeType: vinheta.mimeType, assetId: vinheta.id } : { source: "official" },
      identity: ckIdentity(),
      tokens: designTokens(ckIdentity()),
    };
  });

  app.get("/api/identities", async (req) => {
    const u = requireUser(req);
    const rows = await db().all<{ id: string; name: string; description: string; identity: string; created_at: string; updated_at: string }>("SELECT * FROM identities WHERE owner_id = ? ORDER BY updated_at DESC", [u.id]);
    return { identities: rows.map((r) => ({ id: r.id, name: r.name, description: r.description, identity: identitySchema.parse(JSON.parse(r.identity)), createdAt: r.created_at, updatedAt: r.updated_at })), builtin: [{ id: "ck", name: "CK Group (identidade base)", description: "Identidade oficial da CK Group: roxo profundo, dourado e tipografia Space Grotesk, Manrope e Russo One.", identity: ckIdentity() }] };
  });

  app.post("/api/identities", async (req) => {
    const u = requireUser(req);
    const body = parseBody(z.object({ name: z.string().trim().min(2).max(120), description: z.string().max(1000).default(""), identity: z.unknown().optional(), projectId: z.string().max(60).optional() }), req.body);
    let identity = body.identity ? identitySchema.parse(body.identity) : null;
    if (body.projectId) identity = (await getProject(db(), u.id, body.projectId)).spec.identity;
    if (!identity) identity = identitySchema.parse({});
    const id = uid("idn");
    const now = nowIso();
    await db().run("INSERT INTO identities (id, owner_id, name, description, identity, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?)", [id, u.id, body.name, body.description, JSON.stringify({ ...identity, libraryId: "", approved: false }), now, now]);
    return { id };
  });

  app.put<{ Params: { id: string } }>("/api/identities/:id", async (req) => {
    const u = requireUser(req);
    const body = parseBody(z.object({ name: z.string().trim().min(2).max(120), description: z.string().max(1000).default(""), identity: z.unknown() }), req.body);
    const identity = identitySchema.parse(body.identity);
    const r = await db().run("UPDATE identities SET name = ?, description = ?, identity = ?, updated_at = ? WHERE id = ? AND owner_id = ?", [body.name, body.description, JSON.stringify(identity), nowIso(), req.params.id, u.id]);
    if (!r.changes) throw notFound("Identidade não encontrada.");
    return { ok: true };
  });

  app.delete<{ Params: { id: string } }>("/api/identities/:id", async (req) => {
    const u = requireUser(req);
    const r = await db().run("DELETE FROM identities WHERE id = ? AND owner_id = ?", [req.params.id, u.id]);
    if (!r.changes) throw notFound("Identidade não encontrada.");
    return { ok: true };
  });

  app.post<{ Params: { id: string } }>("/api/projects/:id/identity/apply", async (req) => {
    const u = requireUser(req);
    const body = parseBody(z.object({ identityId: z.string().min(1).max(60), baseRevision: z.number().int().min(1), reason: z.string().max(1000).optional(), keepCharacters: z.boolean().default(true) }), req.body);
    const project = await getProject(db(), u.id, req.params.id);
    let identity;
    if (body.identityId === "ck") identity = ckIdentity();
    else {
      const row = await db().get<{ identity: string }>("SELECT identity FROM identities WHERE id = ? AND owner_id = ?", [body.identityId, u.id]);
      if (!row) throw notFound("Identidade não encontrada.");
      identity = identitySchema.parse(JSON.parse(row.identity));
    }
    const spec: ProjectSpec = JSON.parse(JSON.stringify(project.spec));
    const cur = spec.identity;
    spec.identity = { ...identity, mode: body.identityId === "ck" ? "ck" : identity.mode, libraryId: body.identityId, approved: false, characters: body.keepCharacters ? [...cur.characters, ...identity.characters.filter((c) => !cur.characters.some((x) => x.id === c.id))] : identity.characters, logoAssetIds: identity.logoAssetIds.length ? identity.logoAssetIds : cur.logoAssetIds, referenceAssetIds: [...new Set([...cur.referenceAssetIds, ...identity.referenceAssetIds])] };
    return { project: await saveSpec(db(), { id: u.id, name: u.name }, project.id, { spec, baseRevision: body.baseRevision, summary: "Identidade aplicada da biblioteca", reason: body.reason }) };
  });
}
