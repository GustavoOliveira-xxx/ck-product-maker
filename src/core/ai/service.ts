import type { AppContext } from "../context";
import type { LocalDb } from "../db";
import { nowIso, uid } from "../../shared/ids";
import { getSetting } from "../services/settings";
import { chat, listModels, ProviderError, testConnection, type ProviderConfig, type ProviderId } from "./providers";
import { extractJson, type AgentTask } from "./agents";

export interface ResolvedProvider extends ProviderConfig {
  id: string;
  label: string;
  origin: "user";
}

export interface ProviderRow {
  id: string;
  provider: ProviderId;
  label: string;
  model: string;
  apiKeyEnc: string;
  baseUrl: string;
  isDefault: boolean;
  status: string;
  lastError: string;
  lastTestedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface AiLogRow {
  id: string;
  projectId: string | null;
  agent: string;
  provider: string;
  model: string;
  ok: boolean;
  error: string;
  inputChars: number;
  outputChars: number;
  durationMs: number;
  createdAt: string;
}

export type AiDeps = AppContext;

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

export const providersTable = (db: LocalDb) => db.table<ProviderRow>("providers");

export async function userProviders(db: LocalDb): Promise<ProviderRow[]> {
  const rows = await providersTable(db).all();
  return rows.sort((a, b) => Number(b.isDefault) - Number(a.isDefault) || a.createdAt.localeCompare(b.createdAt));
}

export interface AiPreferences {
  enabled: boolean;
  discovery: boolean;
  generation: boolean;
  allowLocalFallback: boolean;
}

export const defaultAiPreferences: AiPreferences = { enabled: true, discovery: true, generation: true, allowLocalFallback: true };

export async function aiPreferences(db: LocalDb): Promise<AiPreferences> {
  return { ...defaultAiPreferences, ...(await getSetting<Partial<AiPreferences>>(db, "ai", {})) };
}

export async function decryptRow(deps: AiDeps, row: ProviderRow): Promise<ResolvedProvider> {
  let apiKey = "";
  try {
    apiKey = await deps.vault.decrypt(row.apiKeyEnc);
  } catch {
    apiKey = "";
  }
  return { id: row.id, provider: row.provider, apiKey, model: row.model, baseUrl: row.baseUrl || undefined, label: row.label, origin: "user" };
}

export async function resolveProvider(deps: AiDeps, providerId?: string): Promise<ResolvedProvider | null> {
  const rows = await userProviders(deps.db);
  if (providerId) {
    const row = rows.find((r) => r.id === providerId);
    return row ? decryptRow(deps, row) : null;
  }
  const def = rows.find((r) => r.isDefault) ?? rows[0];
  if (!def) return null;
  const p = await decryptRow(deps, def);
  return p.apiKey ? p : null;
}

export interface AiStatus {
  available: boolean;
  enabled: boolean;
  provider: { id: string; label: string; provider: ProviderId; model: string; origin: "user" } | null;
}

export async function aiStatus(deps: AiDeps): Promise<AiStatus> {
  const prefs = await aiPreferences(deps.db);
  const p = await resolveProvider(deps);
  return { available: !!p, enabled: prefs.enabled, provider: p ? { id: p.id, label: p.label, provider: p.provider, model: p.model, origin: p.origin } : null };
}

export async function logAi(db: LocalDb, entry: Omit<AiLogRow, "id" | "createdAt">) {
  await db.table<AiLogRow>("aiLogs").put({ ...entry, error: entry.error.slice(0, 1000), id: uid("ail"), createdAt: nowIso() });
}

export async function runAgent<T>(deps: AiDeps, projectId: string | null, provider: ResolvedProvider, task: AgentTask<T>): Promise<T> {
  const started = Date.now();
  const inputChars = task.system.length + task.user.length;
  let outputChars = 0;
  try {
    const res = await chatImpl(provider, { system: task.system, messages: [{ role: "user", content: task.user }], json: true, maxTokens: task.maxTokens });
    outputChars = res.text.length;
    const parsed = task.schema.safeParse(extractJson(res.text));
    if (!parsed.success) throw new ProviderError("invalid_output", "A resposta da IA não seguiu o formato esperado.");
    await logAi(deps.db, { projectId, agent: task.role, provider: provider.provider, model: res.model || provider.model, ok: true, error: "", inputChars, outputChars, durationMs: Date.now() - started });
    return parsed.data;
  } catch (e) {
    const err = e instanceof ProviderError ? e : new ProviderError("network", e instanceof Error ? e.message : String(e));
    await logAi(deps.db, { projectId, agent: task.role, provider: provider.provider, model: provider.model, ok: false, error: `${err.kind}: ${err.message}`, inputChars, outputChars, durationMs: Date.now() - started });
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
