import { afterEach, describe, expect, it } from "vitest";
import type { Core } from "../../src/core";
import { makeApp, Client } from "./helpers";
import { setChatImplementation } from "../../src/core/ai/service";
import { ProviderError } from "../../src/core/ai/providers";

let app: Core;
afterEach(async () => { setChatImplementation(null); await app?.close(); });

const KEY = "sk-ant-teste-1234567890-segredo";

async function withProvider(c: Client) {
  const r = await c.post("/api/ai/providers", { provider: "anthropic", label: "Claude", model: "claude-opus-5-5", apiKey: KEY });
  expect(r.status).toBe(200);
  return r.json.provider;
}

describe("provedores de IA", () => {
  it("guarda a chave criptografada e nunca a devolve", async () => {
    app = await makeApp();
    const c = new Client(app);
    const p = await withProvider(c);
    const list = await c.get("/api/ai/providers");
    for (const body of [JSON.stringify(p), JSON.stringify(list.json)]) expect(body).not.toContain(KEY);
    expect(list.json.providers[0]).toMatchObject({ provider: "anthropic", isDefault: true, hasKey: true });
    const raw = await app.ctx.db.table<{ apiKeyEnc: string }>("providers").all();
    expect(raw[0].apiKeyEnc).not.toContain(KEY);
    expect(raw[0].apiKeyEnc).toMatch(/^v1\./);
    const backup = await c.file("/api/data/export");
    expect(new TextDecoder().decode(backup.data)).not.toContain(KEY);
    expect(new TextDecoder().decode(backup.data)).not.toContain(raw[0].apiKeyEnc);
    expect((await c.get("/api/ai/status")).json).toMatchObject({ available: true, enabled: true });
    expect((await c.del(`/api/ai/providers/${p.id}`)).status).toBe(200);
    expect((await c.get("/api/ai/status")).json.available).toBe(false);
  });

  it("testa conexão usando a implementação configurada", async () => {
    app = await makeApp();
    const c = new Client(app);
    const p = await withProvider(c);
    setChatImplementation(async () => ({ text: "ok", model: "claude-opus-5-5" }));
    const r = await c.post(`/api/ai/providers/${p.id}/test`, {});
    expect(r.status).toBe(200);
    expect(r.json.ok).toBe(true);
  });
});

describe("motores com IA", () => {
  it("descoberta usa a IA e sugestões não são aprovadas automaticamente", async () => {
    app = await makeApp();
    const c = new Client(app);
    await withProvider(c);
    let seen = "";
    setChatImplementation(async (_cfg, req) => {
      seen = req.system + req.messages[0].content;
      return { text: JSON.stringify({ acknowledgement: "Entendi.", facts: [{ dimension: "roles", statement: "Médicos atendem pacientes.", origin: "user" }, { dimension: "roles", statement: "Provavelmente há recepcionistas.", origin: "inference" }], suggestions: ["Confirmação de consulta por WhatsApp"], contradictions: [], risks: [{ description: "Dados de saúde são sensíveis.", impact: "high", mitigation: "Criptografia e LGPD." }], question: { text: "Quem pode cancelar consultas?", context: "Define permissões.", dimension: "roles", options: ["Paciente", "Recepção"] } }), model: "claude-opus-5-5" };
    });
    let p = (await c.post("/api/projects", { name: "Clínica", idea: "Agenda para clínicas." })).json.project;
    const r = await c.post(`/api/projects/${p.id}/discovery/answer`, { answer: "Médicos atendem pacientes.", dimension: "roles", baseRevision: p.revision, mode: "auto" });
    expect(r.status).toBe(200);
    expect(r.json.engine).toBe("ai");
    p = r.json.project;
    expect(seen).toMatch(/Médicos atendem pacientes/);
    const k = p.spec.knowledge;
    expect(k.find((x: { statement: string }) => x.statement.includes("recepcionistas")).status).toBe("needs_validation");
    expect(k.find((x: { statement: string }) => x.statement.includes("WhatsApp")).status).toBe("suggested");
    expect(p.spec.risks.some((x: { description: string }) => x.description.includes("sensíveis"))).toBe(true);
    expect(p.spec.discovery.messages.at(-1).content).toMatch(/cancelar consultas/);
    const logs = await c.get("/api/ai/logs");
    expect(logs.json.logs[0]).toMatchObject({ ok: true, provider: "anthropic" });
  });

  it("falha da IA cai no motor local com aviso", async () => {
    app = await makeApp();
    const c = new Client(app);
    await withProvider(c);
    setChatImplementation(async () => { throw new ProviderError("unavailable", "Serviço fora do ar", 503); });
    const p = (await c.post("/api/projects", { name: "Clínica", idea: "Agenda para clínicas agendarem consultas." })).json.project;
    const r = await c.post(`/api/projects/${p.id}/discovery/synthesize`, { baseRevision: p.revision, mode: "auto" });
    expect(r.status).toBe(200);
    expect(r.json.engine).toBe("local");
    expect(r.json.warning).toMatch(/motor local/);
    expect((await c.get("/api/ai/logs")).json.logs[0]).toMatchObject({ ok: false });
  });

  it("sem fallback permitido a falha é informada e nada é salvo", async () => {
    app = await makeApp();
    const c = new Client(app);
    await withProvider(c);
    await c.put("/api/ai/preferences", { enabled: true, discovery: true, generation: true, allowLocalFallback: false });
    setChatImplementation(async () => ({ text: "isto não é json", model: "x" }));
    const p = (await c.post("/api/projects", { name: "Clínica", idea: "Agenda." })).json.project;
    const r = await c.post(`/api/projects/${p.id}/generate/architecture`, { baseRevision: p.revision, mode: "auto" });
    expect(r.status).toBe(400);
    expect(r.json.error.message).toMatch(/formato/);
    expect((await c.get(`/api/projects/${p.id}`)).json.project.revision).toBe(p.revision);
  });

  it("modo local ignora o provedor configurado", async () => {
    app = await makeApp();
    const c = new Client(app);
    await withProvider(c);
    let called = false;
    setChatImplementation(async () => { called = true; return { text: "{}", model: "x" }; });
    const p = (await c.post("/api/projects", { name: "Clínica", idea: "Agenda." })).json.project;
    const r = await c.post(`/api/projects/${p.id}/generate/ux`, { baseRevision: p.revision, mode: "local" });
    expect(r.json.engine).toBe("local");
    expect(called).toBe(false);
  });

  it("revisão de documento por IA devolve proposta sem aplicar", async () => {
    app = await makeApp();
    const c = new Client(app);
    await withProvider(c);
    setChatImplementation(async () => ({ text: JSON.stringify({ content: "# Visão revisada pela IA\n\nTexto." }), model: "x" }));
    const p = (await c.post("/api/projects", { name: "Clínica", idea: "Agenda." })).json.project;
    const r = await c.post(`/api/projects/${p.id}/documents/vision/revise`, { instruction: "Mais objetivo" });
    expect(r.status).toBe(200);
    expect(r.json.proposal).toMatch(/revisada pela IA/);
    expect((await c.get(`/api/projects/${p.id}/documents/vision`)).json.document.edited).toBe(false);
  });
});
