import type { Db } from "../db/driver";
import type { AppConfig } from "../config";
import type { Vault } from "../crypto";
import { nowIso, uid } from "../../shared/ids";
import { chat, listModels, ProviderError, providerCatalog, testConnection, type ProviderConfig, type ProviderId } from "./providers";
import { extractJson, type AgentTask } from "./agents";

export interface ResolvedProvider extends ProviderConfig {
  id: string;
  label: string;
  origin: "user" | "env";
}

export interface ProviderRow {
  id: string;
  owner_id: string;
  provider: ProviderId;
  label: string;
  model: string;
  api_key_enc: string;
  base_url: string;
  is_default: number;
  status: string;
  last_error: string;
  last_tested_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface AiDeps {
  db: Db;
  config: AppConfig;
  vault: Vault;
}

export type ChatFn = (cfg: ProviderConfig, req: Parameters<typeof chat>[1]) => ReturnType<typeof chat>;

let chatImpl: ChatFn = chat;

let modelsImpl: typeof listModels = listModels;

export function setChatImplementation(fn: ChatFn | null, models?: typeof listModels | null) {
  chatImpl = fn ?? chat;
  modelsImpl = models ?? (fn ? async () => [] : listModels);
}

export function testProvider(cfg: ProviderConfig) {
  return testConnection(cfg, { chat: chatImpl, listModels: modelsImpl });
}

export function providerModels(cfg: ProviderConfig) {
  return modelsImpl(cfg);
}

export function envProviders(config: AppConfig): ResolvedProvider[] {
  const out: ResolvedProvider[] = [];
  const order: ProviderId[] = ["anthropic", "openai", "gemini", "openrouter"];
  for (const p of order) {
    const key = config.envKeys[p];
    if (!key) continue;
    const model = (p === "openai" ? process.env.OPENAI_MODEL : process.env[`${p.toUpperCase()}_MODEL`]) || providerCatalog[p].defaultModel;
    if (!model) continue;
    out.push({ id: `env:${p}`, provider: p, apiKey: key, model, label: `${providerCatalog[p].label} (variável de ambiente)`, origin: "env" });
  }
  return out;
}

export async function userProviders(db: Db, ownerId: string): Promise<ProviderRow[]> {
  return db.all<ProviderRow>("SELECT * FROM ai_providers WHERE owner_id = ? ORDER BY is_default DESC, created_at ASC", [ownerId]);
}

export async function getSetting<T>(db: Db, ownerId: string, key: string, fallback: T): Promise<T> {
  const row = await db.get<{ value: string }>("SELECT value FROM settings WHERE owner_id = ? AND key = ?", [ownerId, key]);
  if (!row) return fallback;
  try {
    return JSON.parse(row.value) as T;
  } catch {
    return fallback;
  }
}

export async function setSetting(db: Db, ownerId: string, key: string, value: unknown) {
  const v = JSON.stringify(value);
  const ex = await db.get("SELECT 1 AS x FROM settings WHERE owner_id = ? AND key = ?", [ownerId, key]);
  if (ex) await db.run("UPDATE settings SET value = ? WHERE owner_id = ? AND key = ?", [v, ownerId, key]);
  else await db.run("INSERT INTO settings (owner_id, key, value) VALUES (?, ?, ?)", [ownerId, key, v]);
}

export interface AiPreferences {
  enabled: boolean;
  discovery: boolean;
  generation: boolean;
  allowLocalFallback: boolean;
}

export const defaultAiPreferences: AiPreferences = { enabled: true, discovery: true, generation: true, allowLocalFallback: true };

export async function aiPreferences(db: Db, ownerId: string): Promise<AiPreferences> {
  return { ...defaultAiPreferences, ...(await getSetting<Partial<AiPreferences>>(db, ownerId, "ai", {})) };
}

export function decryptRow(vault: Vault, row: ProviderRow): ResolvedProvider {
  let apiKey = "";
  try {
    apiKey = vault.decrypt(row.api_key_enc);
  } catch {
    apiKey = "";
  }
  return { id: row.id, provider: row.provider, apiKey, model: row.model, baseUrl: row.base_url || undefined, label: row.label, origin: "user" };
}

export async function resolveProvider(deps: AiDeps, ownerId: string, providerId?: string): Promise<ResolvedProvider | null> {
  const rows = await userProviders(deps.db, ownerId);
  if (providerId) {
    if (providerId.startsWith("env:")) return envProviders(deps.config).find((p) => p.id === providerId) ?? null;
    const row = rows.find((r) => r.id === providerId);
    return row ? decryptRow(deps.vault, row) : null;
  }
  const def = rows.find((r) => r.is_default) ?? rows[0];
  if (def) {
    const p = decryptRow(deps.vault, def);
    if (p.apiKey) return p;
  }
  return envProviders(deps.config)[0] ?? null;
}

export interface AiStatus {
  available: boolean;
  enabled: boolean;
  provider: { id: string; label: string; provider: ProviderId; model: string; origin: "user" | "env" } | null;
}

export async function aiStatus(deps: AiDeps, ownerId: string): Promise<AiStatus> {
  const prefs = await aiPreferences(deps.db, ownerId);
  const p = await resolveProvider(deps, ownerId);
  return { available: !!p, enabled: prefs.enabled, provider: p ? { id: p.id, label: p.label, provider: p.provider, model: p.model, origin: p.origin } : null };
}

export async function logAi(db: Db, entry: { ownerId: string; projectId: string | null; agent: string; provider: string; model: string; ok: boolean; error: string; inputChars: number; outputChars: number; durationMs: number }) {
  await db.run("INSERT INTO ai_logs (id, owner_id, project_id, agent, provider, model, ok, error, input_chars, output_chars, duration_ms, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)", [uid("ail"), entry.ownerId, entry.projectId, entry.agent, entry.provider, entry.model, entry.ok ? 1 : 0, entry.error.slice(0, 1000), entry.inputChars, entry.outputChars, entry.durationMs, nowIso()]);
}

export async function runAgent<T>(deps: AiDeps, ownerId: string, projectId: string | null, provider: ResolvedProvider, task: AgentTask<T>): Promise<T> {
  const started = Date.now();
  const inputChars = task.system.length + task.user.length;
  let outputChars = 0;
  try {
    const res = await chatImpl(provider, { system: task.system, messages: [{ role: "user", content: task.user }], json: true, maxTokens: task.maxTokens });
    outputChars = res.text.length;
    const parsed = task.schema.safeParse(extractJson(res.text));
    if (!parsed.success) throw new ProviderError("invalid_output", "A resposta da IA não seguiu o formato esperado.");
    await logAi(deps.db, { ownerId, projectId, agent: task.role, provider: provider.provider, model: res.model || provider.model, ok: true, error: "", inputChars, outputChars, durationMs: Date.now() - started });
    return parsed.data;
  } catch (e) {
    const err = e instanceof ProviderError ? e : new ProviderError("network", e instanceof Error ? e.message : String(e));
    await logAi(deps.db, { ownerId, projectId, agent: task.role, provider: provider.provider, model: provider.model, ok: false, error: `${err.kind}: ${err.message}`, inputChars, outputChars, durationMs: Date.now() - started });
    throw err;
  }
}

export function describeAiError(e: unknown): string {
  if (e instanceof ProviderError) {
    const prefix: Record<ProviderError["kind"], string> = {
      auth: "Falha de autenticação no provedor de IA",
      rate_limit: "Limite de uso do provedor de IA atingido",
      unavailable: "Provedor de IA indisponível",
      bad_request: "O provedor de IA recusou a solicitação",
      refusal: "O modelo recusou a solicitação",
      timeout: "O provedor de IA demorou demais para responder",
      network: "Falha de comunicação com o provedor de IA",
      invalid_output: "A IA retornou um conteúdo fora do formato",
    };
    return `${prefix[e.kind]}: ${e.message}`;
  }
  return e instanceof Error ? e.message : String(e);
}
