import type AnthropicType from "@anthropic-ai/sdk";

type AnthropicModule = typeof import("@anthropic-ai/sdk");

let sdk: Promise<AnthropicModule> | null = null;

function loadSdk() {
  if (!sdk) sdk = import("@anthropic-ai/sdk");
  return sdk;
}

export type ProviderId = "anthropic" | "openai" | "gemini" | "openrouter";

export interface ProviderConfig {
  provider: ProviderId;
  apiKey: string;
  model: string;
  baseUrl?: string;
}

export interface ChatMessage {
  role: "user" | "assistant";
  content: string;
}

export interface ChatRequest {
  system: string;
  messages: ChatMessage[];
  json?: boolean;
  maxTokens?: number;
  timeoutMs?: number;
}

export interface ChatResult {
  text: string;
  model: string;
}

export class ProviderError extends Error {
  constructor(public kind: "auth" | "rate_limit" | "unavailable" | "bad_request" | "refusal" | "timeout" | "network" | "invalid_output", message: string, public status?: number) {
    super(message);
  }
}

export const providerCatalog: Record<ProviderId, { label: string; defaultModel: string; suggestedModels: string[]; keyHint: string; docs: string }> = {
  anthropic: { label: "Anthropic (Claude)", defaultModel: "claude-opus-5-5", suggestedModels: ["claude-opus-5-5", "claude-sonnet-5-5", "claude-haiku-5-5"], keyHint: "sk-ant-...", docs: "https://platform.claude.com" },
  openai: { label: "OpenAI", defaultModel: "", suggestedModels: [], keyHint: "sk-...", docs: "https://platform.openai.com" },
  gemini: { label: "Google Gemini", defaultModel: "gemini-2.5-flash", suggestedModels: ["gemini-2.5-flash", "gemini-2.5-pro"], keyHint: "AIza...", docs: "https://aistudio.google.com" },
  openrouter: { label: "OpenRouter", defaultModel: "openrouter/auto", suggestedModels: ["openrouter/auto"], keyHint: "sk-or-...", docs: "https://openrouter.ai" },
};

function statusError(status: number, body: string): ProviderError {
  const detail = body.slice(0, 300);
  if (status === 401 || status === 403) return new ProviderError("auth", `Credencial recusada pelo provedor (${status}). Verifique a chave de API. ${detail}`, status);
  if (status === 429) return new ProviderError("rate_limit", `Limite de uso do provedor atingido (429). Tente novamente em instantes.`, status);
  if (status >= 500) return new ProviderError("unavailable", `Provedor indisponível (${status}).`, status);
  return new ProviderError("bad_request", `Requisição recusada pelo provedor (${status}): ${detail}`, status);
}

async function postJson(url: string, headers: Record<string, string>, body: unknown, timeoutMs: number): Promise<unknown> {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const res = await fetch(url, { method: "POST", headers: { "content-type": "application/json", ...headers }, body: JSON.stringify(body), signal: ctrl.signal });
    const text = await res.text();
    if (!res.ok) throw statusError(res.status, text);
    return JSON.parse(text);
  } catch (e) {
    if (e instanceof ProviderError) throw e;
    if ((e as Error).name === "AbortError") throw new ProviderError("timeout", "O provedor não respondeu dentro do tempo limite.");
    throw new ProviderError("network", `Falha de rede ao contatar o provedor: ${(e as Error).message}. Verifique a conexão e se o provedor aceita chamadas diretas do navegador.`);
  } finally {
    clearTimeout(timer);
  }
}

async function getJson(url: string, headers: Record<string, string>, timeoutMs = 20000): Promise<unknown> {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const res = await fetch(url, { headers, signal: ctrl.signal });
    const text = await res.text();
    if (!res.ok) throw statusError(res.status, text);
    return JSON.parse(text);
  } catch (e) {
    if (e instanceof ProviderError) throw e;
    if ((e as Error).name === "AbortError") throw new ProviderError("timeout", "O provedor não respondeu dentro do tempo limite.");
    throw new ProviderError("network", `Falha de rede ao contatar o provedor: ${(e as Error).message}. Verifique a conexão e se o provedor aceita chamadas diretas do navegador.`);
  } finally {
    clearTimeout(timer);
  }
}

async function anthropicClient(cfg: ProviderConfig, timeoutMs: number): Promise<{ client: AnthropicType; Anthropic: AnthropicModule["default"] }> {
  const Anthropic = (await loadSdk()).default;
  return { Anthropic, client: new Anthropic({ apiKey: cfg.apiKey, baseURL: cfg.baseUrl || undefined, timeout: timeoutMs, maxRetries: 2, dangerouslyAllowBrowser: true }) };
}

function mapAnthropicError(Anthropic: AnthropicModule["default"], e: unknown): ProviderError {
  if (e instanceof Anthropic.AuthenticationError || e instanceof Anthropic.PermissionDeniedError) return new ProviderError("auth", "Credencial recusada pela Anthropic. Verifique a chave de API.", e.status);
  if (e instanceof Anthropic.RateLimitError) return new ProviderError("rate_limit", "Limite de uso da Anthropic atingido. Tente novamente em instantes.", 429);
  if (e instanceof Anthropic.BadRequestError || e instanceof Anthropic.NotFoundError) return new ProviderError("bad_request", `Requisição recusada pela Anthropic: ${e.message}`, e.status);
  if (e instanceof Anthropic.APIConnectionTimeoutError) return new ProviderError("timeout", "A Anthropic não respondeu dentro do tempo limite.");
  if (e instanceof Anthropic.APIConnectionError) return new ProviderError("network", `Falha de rede ao contatar a Anthropic: ${e.message}`);
  if (e instanceof Anthropic.APIError) return new ProviderError("unavailable", `Erro da Anthropic (${e.status}): ${e.message}`, e.status);
  return new ProviderError("network", (e as Error).message);
}

async function callAnthropic(cfg: ProviderConfig, req: ChatRequest): Promise<ChatResult> {
  const { client, Anthropic } = await anthropicClient(cfg, req.timeoutMs ?? 300000);
  try {
    const stream = client.beta.messages.stream({
      model: cfg.model,
      max_tokens: req.maxTokens ?? 16000,
      system: req.system,
      messages: req.messages,
      thinking: { type: "adaptive" },
      output_config: { effort: "medium" },
      betas: ["server-side-fallback-2026-07-01"],
      fallbacks: "default",
    });
    const msg = await stream.finalMessage();
    if (msg.stop_reason === "refusal") throw new ProviderError("refusal", "O modelo recusou esta solicitação.");
    const text = msg.content.filter((b) => b.type === "text").map((b) => (b as { text: string }).text).join("");
    if (msg.stop_reason === "max_tokens" && !text) throw new ProviderError("invalid_output", "A resposta excedeu o limite de tokens.");
    return { text, model: msg.model };
  } catch (e) {
    if (e instanceof ProviderError) throw e;
    throw mapAnthropicError(Anthropic, e);
  }
}

async function callOpenAiCompatible(cfg: ProviderConfig, req: ChatRequest, base: string, extraHeaders: Record<string, string> = {}): Promise<ChatResult> {
  const body: Record<string, unknown> = {
    model: cfg.model,
    messages: [{ role: "system", content: req.system }, ...req.messages],
    max_completion_tokens: req.maxTokens ?? 16000,
  };
  if (req.json) body.response_format = { type: "json_object" };
  const data = (await postJson(`${base}/chat/completions`, { authorization: `Bearer ${cfg.apiKey}`, ...extraHeaders }, body, req.timeoutMs ?? 240000)) as { choices?: Array<{ message?: { content?: string }; finish_reason?: string }>; model?: string };
  const choice = data.choices?.[0];
  if (choice?.finish_reason === "content_filter") throw new ProviderError("refusal", "O provedor bloqueou esta solicitação.");
  return { text: choice?.message?.content ?? "", model: data.model ?? cfg.model };
}

async function callGemini(cfg: ProviderConfig, req: ChatRequest): Promise<ChatResult> {
  const base = cfg.baseUrl || "https://generativelanguage.googleapis.com/v1beta";
  const body = {
    systemInstruction: { parts: [{ text: req.system }] },
    contents: req.messages.map((m) => ({ role: m.role === "assistant" ? "model" : "user", parts: [{ text: m.content }] })),
    generationConfig: { maxOutputTokens: req.maxTokens ?? 16000, ...(req.json ? { responseMimeType: "application/json" } : {}) },
  };
  const data = (await postJson(`${base}/models/${encodeURIComponent(cfg.model)}:generateContent`, { "x-goog-api-key": cfg.apiKey }, body, req.timeoutMs ?? 240000)) as { candidates?: Array<{ content?: { parts?: Array<{ text?: string }> }; finishReason?: string }>; promptFeedback?: { blockReason?: string } };
  if (data.promptFeedback?.blockReason) throw new ProviderError("refusal", `O Gemini bloqueou a solicitação (${data.promptFeedback.blockReason}).`);
  const c = data.candidates?.[0];
  if (c?.finishReason === "SAFETY") throw new ProviderError("refusal", "O Gemini bloqueou a resposta por segurança.");
  return { text: (c?.content?.parts ?? []).map((p) => p.text ?? "").join(""), model: cfg.model };
}

export async function chat(cfg: ProviderConfig, req: ChatRequest): Promise<ChatResult> {
  if (!cfg.apiKey) throw new ProviderError("auth", "Nenhuma chave de API configurada para este provedor.");
  if (!cfg.model) throw new ProviderError("bad_request", "Selecione um modelo para este provedor.");
  switch (cfg.provider) {
    case "anthropic":
      return callAnthropic(cfg, req);
    case "openai":
      return callOpenAiCompatible(cfg, req, cfg.baseUrl || "https://api.openai.com/v1");
    case "openrouter":
      return callOpenAiCompatible(cfg, req, cfg.baseUrl || "https://openrouter.ai/api/v1", { "x-title": "CK Product Maker" });
    case "gemini":
      return callGemini(cfg, req);
  }
}

export async function listModels(cfg: ProviderConfig): Promise<string[]> {
  if (!cfg.apiKey) throw new ProviderError("auth", "Nenhuma chave de API configurada para este provedor.");
  switch (cfg.provider) {
    case "anthropic": {
      const { client, Anthropic } = await anthropicClient(cfg, 20000);
      try {
        const out: string[] = [];
        for await (const m of client.models.list()) out.push(m.id);
        return out;
      } catch (e) {
        throw mapAnthropicError(Anthropic, e);
      }
    }
    case "openai":
    case "openrouter": {
      const base = cfg.baseUrl || (cfg.provider === "openai" ? "https://api.openai.com/v1" : "https://openrouter.ai/api/v1");
      const data = (await getJson(`${base}/models`, { authorization: `Bearer ${cfg.apiKey}` })) as { data?: Array<{ id: string }> };
      return (data.data ?? []).map((m) => m.id).sort();
    }
    case "gemini": {
      const base = cfg.baseUrl || "https://generativelanguage.googleapis.com/v1beta";
      const data = (await getJson(`${base}/models?pageSize=200`, { "x-goog-api-key": cfg.apiKey })) as { models?: Array<{ name: string; supportedGenerationMethods?: string[] }> };
      return (data.models ?? []).filter((m) => m.supportedGenerationMethods?.includes("generateContent")).map((m) => m.name.replace(/^models\//, ""));
    }
  }
}

export async function testConnection(cfg: ProviderConfig, impl: { chat: typeof chat; listModels: typeof listModels } = { chat, listModels }): Promise<{ ok: true; models: string[]; reply: string }> {
  let models: string[] = [];
  try {
    models = await impl.listModels(cfg);
  } catch (e) {
    if (e instanceof ProviderError && e.kind === "auth") throw e;
  }
  const res = await impl.chat(cfg, { system: "Responda apenas com a palavra OK.", messages: [{ role: "user", content: "Teste de conexão do CK Product Maker." }], maxTokens: 2000, timeoutMs: 60000 });
  return { ok: true, models, reply: res.text.trim().slice(0, 100) };
}
