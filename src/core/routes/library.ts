import { z } from "../../shared/zod-locale";
import { identitySchema, type ProjectSpec } from "../../shared/schema";
import { templates } from "../../shared/templates";
import { patterns } from "../../shared/patterns";
import { phases, documents, agentRoles, FRAMEWORK_NAME } from "../../shared/methodology";
import { ckIdentity, designTokens } from "../../shared/identity";
import { deliveryTargets } from "../../shared/delivery";
import { nowIso, uid } from "../../shared/ids";
import { notFound } from "../errors";
import { parseBody, type AppContext } from "../context";
import type { Router } from "../router";
import { getSetting, setSetting } from "../services/settings";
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

export interface IdentityRow {
  id: string;
  name: string;
  description: string;
  identity: unknown;
  createdAt: string;
  updatedAt: string;
}

export const publicPath = (p: string) => `${import.meta.env?.BASE_URL ?? "/"}${p}`;

export function libraryRoutes(app: Router, ctx: AppContext) {
  const db = () => ctx.db;
  const identities = () => ctx.db.table<IdentityRow>("identities");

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
    return {
      ui: uiSettingsSchema.parse(await getSetting(db(), "ui", {})),
      vinheta: vinhetaSettingsSchema.parse(await getSetting(db(), "vinheta", {})),
      export: exportSettingsSchema.parse(await getSetting(db(), "export", {})),
      brand: brandSchema.parse(await getSetting(db(), "brand", {})),
      limits: { maxUploadMb: Math.round(ctx.config.maxUploadBytes / 1024 / 1024) },
    };
  });

  app.put("/api/settings", async (req) => {
    const body = parseBody(z.object({ ui: uiSettingsSchema.optional(), vinheta: vinhetaSettingsSchema.optional(), export: exportSettingsSchema.optional(), brand: brandSchema.optional() }), req.body);
    for (const [k, v] of Object.entries(body)) if (v) await setSetting(db(), k, v);
    return { ok: true };
  });

  app.get("/api/brand", async (req) => {
    const brand = brandSchema.parse(await getSetting(db(), "brand", {}));
    const assets = await listAssets(db(), { library: true });
    const byId = new Map(assets.map((a) => [a.id, a]));
    const logos = Object.fromEntries(logoVariants.map((v) => {
      const custom = brand.logos[v] ? byId.get(brand.logos[v]!) : undefined;
      return [v, custom ? { source: "custom", url: custom.url, assetId: custom.id } : null];
    }));
    const vinheta = brand.vinhetaAssetId ? byId.get(brand.vinhetaAssetId) : undefined;
    return {
      official: { principal: publicPath("brand/logo-ck-origem.webp"), principalPng: publicPath("brand/logo-ck-origem.png"), symbol: publicPath("brand/ck-logo.svg"), vinheta: publicPath("brand/ck-vinheta.js"), emblem: publicPath("brand/ck-emblema.json") },
      logos,
      vinheta: vinheta ? { source: "custom", url: vinheta.url, mimeType: vinheta.mimeType, assetId: vinheta.id } : { source: "official" },
      identity: ckIdentity(),
      tokens: designTokens(ckIdentity()),
    };
  });

  app.get("/api/identities", async (req) => {
    const rows = (await identities().all()).sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
    return { identities: rows.map((r) => ({ id: r.id, name: r.name, description: r.description, identity: identitySchema.parse(r.identity), createdAt: r.createdAt, updatedAt: r.updatedAt })), builtin: [{ id: "ck", name: "CK Group (identidade base)", description: "Identidade oficial da CK Group: roxo profundo, dourado e tipografia Space Grotesk, Manrope e Russo One.", identity: ckIdentity() }] };
  });

  app.post("/api/identities", async (req) => {
    const body = parseBody(z.object({ name: z.string().trim().min(2).max(120), description: z.string().max(20000).default(""), identity: z.unknown().optional(), projectId: z.string().max(60).optional() }), req.body);
    let identity = body.identity ? identitySchema.parse(body.identity) : null;
    if (body.projectId) identity = (await getProject(db(), body.projectId)).spec.identity;
    if (!identity) identity = identitySchema.parse({});
    const id = uid("idn");
    const now = nowIso();
    await identities().put({ id, name: body.name, description: body.description, identity: { ...identity, libraryId: "", approved: false }, createdAt: now, updatedAt: now });
    return { id };
  });

  app.put("/api/identities/:id", async (req) => {
    const body = parseBody(z.object({ name: z.string().trim().min(2).max(120), description: z.string().max(20000).default(""), identity: z.unknown() }), req.body);
    const identity = identitySchema.parse(body.identity);
    const cur = await identities().get(req.params.id);
    if (!cur) throw notFound("Identidade não encontrada.");
    await identities().put({ ...cur, name: body.name, description: body.description, identity, updatedAt: nowIso() });
    return { ok: true };
  });

  app.delete("/api/identities/:id", async (req) => {
    if (!(await identities().delete(req.params.id))) throw notFound("Identidade não encontrada.");
    return { ok: true };
  });

  app.post("/api/projects/:id/identity/apply", async (req) => {
    const body = parseBody(z.object({ identityId: z.string().min(1).max(60), baseRevision: z.number().int().min(1), reason: z.string().max(5000).optional(), keepCharacters: z.boolean().default(true) }), req.body);
    const project = await getProject(db(), req.params.id);
    let identity;
    if (body.identityId === "ck") identity = ckIdentity();
    else {
      const row = await identities().get(body.identityId);
      if (!row) throw notFound("Identidade não encontrada.");
      identity = identitySchema.parse(row.identity);
    }
    const spec: ProjectSpec = JSON.parse(JSON.stringify(project.spec));
    const cur = spec.identity;
    spec.identity = { ...identity, mode: body.identityId === "ck" ? "ck" : identity.mode, libraryId: body.identityId, approved: false, characters: body.keepCharacters ? [...cur.characters, ...identity.characters.filter((c) => !cur.characters.some((x) => x.id === c.id))] : identity.characters, logoAssetIds: identity.logoAssetIds.length ? identity.logoAssetIds : cur.logoAssetIds, referenceAssetIds: [...new Set([...cur.referenceAssetIds, ...identity.referenceAssetIds])] };
    return { project: await saveSpec(db(), ctx.user().name, project.id, { spec, baseRevision: body.baseRevision, summary: "Identidade aplicada da biblioteca", reason: body.reason }) };
  });
}
