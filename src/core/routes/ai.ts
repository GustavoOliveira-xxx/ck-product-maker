import { z } from "../../shared/zod-locale";
import { nowIso, uid } from "../../shared/ids";
import { agentRoles } from "../../shared/methodology";
import { maskKey } from "../vault";
import { badRequest, notFound } from "../errors";
import { parseBody, type AppContext } from "../context";
import type { Router } from "../router";
import { ProviderError, providerCatalog, type ProviderId } from "../ai/providers";
import { aiPreferences, aiStatus, decryptRow, describeAiError, providerModels, providersTable, resolveProvider, testProvider, userProviders, type AiLogRow, type ProviderRow } from "../ai/service";
import { setSetting } from "../services/settings";

const providerIds = ["anthropic", "openai", "gemini", "openrouter"] as const;
const baseUrl = z.string().trim().max(300).refine((v) => !v || /^https:\/\/[^\s]+$/i.test(v) || /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?(\/[^\s]*)?$/i.test(v), "Use uma URL HTTPS válida.").default("");

function view(row: ProviderRow, apiKey: string) {
  return { id: row.id, provider: row.provider, label: row.label, model: row.model, baseUrl: row.baseUrl, isDefault: row.isDefault, status: row.status, lastError: row.lastError, lastTestedAt: row.lastTestedAt, keyPreview: maskKey(apiKey), hasKey: !!apiKey, origin: "user" as const, createdAt: row.createdAt };
}

export function aiRoutes(app: Router, ctx: AppContext) {
  const table = () => providersTable(ctx.db);

  async function setDefault(id: string) {
    for (const r of await table().all()) if (r.isDefault !== (r.id === id)) await table().put({ ...r, isDefault: r.id === id });
  }

  async function find(id: string) {
    const row = await table().get(id);
    if (!row) throw notFound("Provedor não encontrado.");
    return row;
  }

  app.get("/api/ai/catalog", async () => ({ providers: providerIds.map((id) => ({ id, ...providerCatalog[id] })), agents: Object.entries(agentRoles).map(([id, r]) => ({ id, ...r })) }));

  app.get("/api/ai/status", async () => aiStatus(ctx));

  app.get("/api/ai/providers", async () => {
    const rows = await userProviders(ctx.db);
    const providers = await Promise.all(rows.map(async (r) => view(r, (await decryptRow(ctx, r)).apiKey)));
    return { providers, env: [], preferences: await aiPreferences(ctx.db) };
  });

  app.post("/api/ai/providers", async (req) => {
    const body = parseBody(z.object({ provider: z.enum(providerIds), label: z.string().trim().max(120).default(""), model: z.string().trim().min(1, "Informe o modelo.").max(200), apiKey: z.string().trim().min(8, "Informe a chave de API.").max(500), baseUrl, isDefault: z.boolean().default(false) }), req.body);
    const id = uid("aip");
    const now = nowIso();
    const existing = await userProviders(ctx.db);
    const makeDefault = body.isDefault || existing.length === 0;
    const row: ProviderRow = { id, provider: body.provider, label: body.label || providerCatalog[body.provider as ProviderId].label, model: body.model, apiKeyEnc: await ctx.vault.encrypt(body.apiKey), baseUrl: body.baseUrl, isDefault: false, status: "untested", lastError: "", lastTestedAt: null, createdAt: now, updatedAt: now };
    await table().put(row);
    if (makeDefault) await setDefault(id);
    return { provider: view(await find(id), body.apiKey) };
  });

  app.patch("/api/ai/providers/:id", async (req) => {
    const body = parseBody(z.object({ label: z.string().trim().max(120).optional(), model: z.string().trim().min(1).max(200).optional(), apiKey: z.string().trim().max(500).optional(), baseUrl: baseUrl.optional() }), req.body);
    const row = await find(req.params.id);
    const next: ProviderRow = { ...row, label: body.label ?? row.label, model: body.model ?? row.model, apiKeyEnc: body.apiKey ? await ctx.vault.encrypt(body.apiKey) : row.apiKeyEnc, baseUrl: body.baseUrl ?? row.baseUrl, status: body.apiKey || body.model ? "untested" : row.status, updatedAt: nowIso() };
    await table().put(next);
    return { provider: view(next, (await decryptRow(ctx, next)).apiKey) };
  });

  app.post("/api/ai/providers/:id/default", async (req) => {
    await find(req.params.id);
    await setDefault(req.params.id);
    return { ok: true };
  });

  app.delete("/api/ai/providers/:id", async (req) => {
    if (!(await table().delete(req.params.id))) throw notFound("Provedor não encontrado.");
    const rest = await userProviders(ctx.db);
    if (rest.length && !rest.some((x) => x.isDefault)) await setDefault(rest[0].id);
    return { ok: true };
  });

  app.post("/api/ai/providers/:id/test", async (req) => {
    const p = await resolveProvider(ctx, req.params.id);
    if (!p) throw notFound("Provedor não encontrado.");
    const row = await find(p.id);
    try {
      const r = await testProvider(p);
      await table().put({ ...row, status: "ok", lastError: "", lastTestedAt: nowIso() });
      return { ok: true, reply: r.reply, models: r.models.slice(0, 200) };
    } catch (e) {
      const msg = describeAiError(e);
      await table().put({ ...row, status: "error", lastError: msg.slice(0, 1000), lastTestedAt: nowIso() });
      return { ok: false, error: msg, kind: e instanceof ProviderError ? e.kind : "network" };
    }
  });

  app.get("/api/ai/providers/:id/models", async (req) => {
    const p = await resolveProvider(ctx, req.params.id);
    if (!p) throw notFound("Provedor não encontrado.");
    try {
      return { models: await providerModels(p) };
    } catch (e) {
      throw badRequest(describeAiError(e));
    }
  });

  app.put("/api/ai/preferences", async (req) => {
    const body = parseBody(z.object({ enabled: z.boolean(), discovery: z.boolean(), generation: z.boolean(), allowLocalFallback: z.boolean() }), req.body);
    await setSetting(ctx.db, "ai", body);
    return { preferences: body };
  });

  app.get("/api/ai/logs", async (req) => {
    const limit = Math.min(200, Math.max(1, Number(req.query.limit) || 50));
    const rows = await ctx.db.table<AiLogRow>("aiLogs").all();
    return { logs: rows.sort((a, b) => b.createdAt.localeCompare(a.createdAt)).slice(0, limit) };
  });
}
