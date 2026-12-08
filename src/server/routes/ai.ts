import type { FastifyInstance } from "fastify";
import { z } from "zod";
import { nowIso, uid } from "../../shared/ids";
import { agentRoles } from "../../shared/methodology";
import { maskKey } from "../crypto";
import { badRequest, notFound } from "../errors";
import { parseBody, requireUser } from "../context";
import { ProviderError, providerCatalog, type ProviderId } from "../ai/providers";
import { aiPreferences, aiStatus, decryptRow, describeAiError, envProviders, providerModels, resolveProvider, setSetting, testProvider, userProviders, type ProviderRow } from "../ai/service";

const providerIds = ["anthropic", "openai", "gemini", "openrouter"] as const;
const baseUrl = z.string().trim().max(300).refine((v) => !v || /^https:\/\/[^\s]+$/i.test(v) || /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?(\/[^\s]*)?$/i.test(v), "Use uma URL HTTPS válida.").default("");

function view(row: ProviderRow, apiKey: string) {
  return { id: row.id, provider: row.provider, label: row.label, model: row.model, baseUrl: row.base_url, isDefault: !!row.is_default, status: row.status, lastError: row.last_error, lastTestedAt: row.last_tested_at, keyPreview: maskKey(apiKey), hasKey: !!apiKey, origin: "user" as const, createdAt: row.created_at };
}

export async function aiRoutes(app: FastifyInstance) {
  const db = () => app.ctx.db;

  app.get("/api/ai/catalog", async (req) => {
    requireUser(req);
    return { providers: providerIds.map((id) => ({ id, ...providerCatalog[id] })), agents: Object.entries(agentRoles).map(([id, r]) => ({ id, ...r })) };
  });

  app.get("/api/ai/status", async (req) => {
    const u = requireUser(req);
    return await aiStatus(app.ctx, u.id);
  });

  app.get("/api/ai/providers", async (req) => {
    const u = requireUser(req);
    const rows = await userProviders(db(), u.id);
    const env = envProviders(app.ctx.config).map((p) => ({ id: p.id, provider: p.provider, label: p.label, model: p.model, baseUrl: "", isDefault: false, status: "env", lastError: "", lastTestedAt: null, keyPreview: maskKey(p.apiKey), hasKey: true, origin: "env" as const, createdAt: null }));
    return { providers: rows.map((r) => view(r, decryptRow(app.ctx.vault, r).apiKey)), env, preferences: await aiPreferences(db(), u.id) };
  });

  app.post("/api/ai/providers", async (req) => {
    const u = requireUser(req);
    const body = parseBody(z.object({ provider: z.enum(providerIds), label: z.string().trim().max(120).default(""), model: z.string().trim().min(1, "Informe o modelo.").max(200), apiKey: z.string().trim().min(8, "Informe a chave de API.").max(500), baseUrl, isDefault: z.boolean().default(false) }), req.body);
    const id = uid("aip");
    const now = nowIso();
    const existing = await userProviders(db(), u.id);
    const makeDefault = body.isDefault || existing.length === 0;
    await db().tx(async (t) => {
      if (makeDefault) await t.run("UPDATE ai_providers SET is_default = 0 WHERE owner_id = ?", [u.id]);
      await t.run("INSERT INTO ai_providers (id, owner_id, provider, label, model, api_key_enc, base_url, is_default, status, last_error, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'untested', '', ?, ?)", [id, u.id, body.provider, body.label || providerCatalog[body.provider as ProviderId].label, body.model, app.ctx.vault.encrypt(body.apiKey), body.baseUrl, makeDefault ? 1 : 0, now, now]);
    });
    const row = (await userProviders(db(), u.id)).find((r) => r.id === id)!;
    return { provider: view(row, body.apiKey) };
  });

  app.patch<{ Params: { id: string } }>("/api/ai/providers/:id", async (req) => {
    const u = requireUser(req);
    const body = parseBody(z.object({ label: z.string().trim().max(120).optional(), model: z.string().trim().min(1).max(200).optional(), apiKey: z.string().trim().max(500).optional(), baseUrl: baseUrl.optional() }), req.body);
    const row = (await userProviders(db(), u.id)).find((r) => r.id === req.params.id);
    if (!row) throw notFound("Provedor não encontrado.");
    const enc = body.apiKey ? app.ctx.vault.encrypt(body.apiKey) : row.api_key_enc;
    await db().run("UPDATE ai_providers SET label = ?, model = ?, api_key_enc = ?, base_url = ?, status = ?, updated_at = ? WHERE id = ? AND owner_id = ?", [body.label ?? row.label, body.model ?? row.model, enc, body.baseUrl ?? row.base_url, body.apiKey || body.model ? "untested" : row.status, nowIso(), row.id, u.id]);
    const next = (await userProviders(db(), u.id)).find((r) => r.id === row.id)!;
    return { provider: view(next, decryptRow(app.ctx.vault, next).apiKey) };
  });

  app.post<{ Params: { id: string } }>("/api/ai/providers/:id/default", async (req) => {
    const u = requireUser(req);
    const row = (await userProviders(db(), u.id)).find((r) => r.id === req.params.id);
    if (!row) throw notFound("Provedor não encontrado.");
    await db().tx(async (t) => {
      await t.run("UPDATE ai_providers SET is_default = 0 WHERE owner_id = ?", [u.id]);
      await t.run("UPDATE ai_providers SET is_default = 1 WHERE id = ? AND owner_id = ?", [row.id, u.id]);
    });
    return { ok: true };
  });

  app.delete<{ Params: { id: string } }>("/api/ai/providers/:id", async (req) => {
    const u = requireUser(req);
    const r = await db().run("DELETE FROM ai_providers WHERE id = ? AND owner_id = ?", [req.params.id, u.id]);
    if (!r.changes) throw notFound("Provedor não encontrado.");
    const rest = await userProviders(db(), u.id);
    if (rest.length && !rest.some((x) => x.is_default)) await db().run("UPDATE ai_providers SET is_default = 1 WHERE id = ?", [rest[0].id]);
    return { ok: true };
  });

  app.post<{ Params: { id: string } }>("/api/ai/providers/:id/test", { config: { rateLimit: { max: 12, timeWindow: "1 minute" } } }, async (req) => {
    const u = requireUser(req);
    const p = await resolveProvider(app.ctx, u.id, req.params.id);
    if (!p) throw notFound("Provedor não encontrado.");
    try {
      const r = await testProvider(p);
      if (p.origin === "user") await db().run("UPDATE ai_providers SET status = 'ok', last_error = '', last_tested_at = ? WHERE id = ? AND owner_id = ?", [nowIso(), p.id, u.id]);
      return { ok: true, reply: r.reply, models: r.models.slice(0, 200) };
    } catch (e) {
      const msg = describeAiError(e);
      if (p.origin === "user") await db().run("UPDATE ai_providers SET status = 'error', last_error = ?, last_tested_at = ? WHERE id = ? AND owner_id = ?", [msg.slice(0, 1000), nowIso(), p.id, u.id]);
      return { ok: false, error: msg, kind: e instanceof ProviderError ? e.kind : "network" };
    }
  });

  app.get<{ Params: { id: string } }>("/api/ai/providers/:id/models", async (req) => {
    const u = requireUser(req);
    const p = await resolveProvider(app.ctx, u.id, req.params.id);
    if (!p) throw notFound("Provedor não encontrado.");
    try {
      return { models: await providerModels(p) };
    } catch (e) {
      throw badRequest(describeAiError(e));
    }
  });

  app.put("/api/ai/preferences", async (req) => {
    const u = requireUser(req);
    const body = parseBody(z.object({ enabled: z.boolean(), discovery: z.boolean(), generation: z.boolean(), allowLocalFallback: z.boolean() }), req.body);
    await setSetting(db(), u.id, "ai", body);
    return { preferences: body };
  });

  app.get<{ Querystring: { limit?: string } }>("/api/ai/logs", async (req) => {
    const u = requireUser(req);
    const limit = Math.min(200, Math.max(1, Number(req.query.limit) || 50));
    const rows = await db().all<{ id: string; project_id: string | null; agent: string; provider: string; model: string; ok: number; error: string; input_chars: number; output_chars: number; duration_ms: number; created_at: string }>("SELECT * FROM ai_logs WHERE owner_id = ? ORDER BY created_at DESC LIMIT ?", [u.id, limit]);
    return { logs: rows.map((r) => ({ id: r.id, projectId: r.project_id, agent: r.agent, provider: r.provider, model: r.model, ok: !!Number(r.ok), error: r.error, inputChars: Number(r.input_chars), outputChars: Number(r.output_chars), durationMs: Number(r.duration_ms), createdAt: r.created_at })) };
  });
}
