import { afterEach, describe, expect, it } from "vitest";
import type { FastifyInstance } from "fastify";
import { unzipSync, strFromU8 } from "fflate";
import { makeApp, registered, PNG, type Client } from "./helpers";

let app: FastifyInstance;
afterEach(async () => { await app?.close(); });

async function specified(c: Client) {
  let p = (await c.post("/api/projects", { name: "Loja Fácil", idea: "Sistema para lojas cadastrarem produtos, controlarem estoque e venderem online." })).json.project;
  p = (await c.post(`/api/projects/${p.id}/discovery/synthesize`, { baseRevision: p.revision, mode: "local" })).json.project;
  for (const k of ["architecture", "data-model", "ux", "flows", "roadmap", "identity"]) p = (await c.post(`/api/projects/${p.id}/generate/${k}`, { baseRevision: p.revision, mode: "local" })).json.project;
  return p;
}

describe("documentos e exportação", () => {
  it("lista documentos, prompts e auditoria", async () => {
    app = await makeApp();
    const c = await registered(app);
    const p = await specified(c);
    const r = await c.get(`/api/projects/${p.id}/documents`);
    expect(r.json.documents.length).toBeGreaterThanOrEqual(19);
    expect(r.json.prompts.length).toBe(5);
    expect(r.json.audit).toHaveProperty("score");
    const prompt = await c.get(`/api/projects/${p.id}/prompts/claude-code`);
    expect(prompt.json.content).toMatch(/CLAUDE\.md/);
  });

  it("edição manual de documento, validação de JSON e retorno ao gerado", async () => {
    app = await makeApp();
    const c = await registered(app);
    let p = await specified(c);
    const bad = await c.put(`/api/projects/${p.id}/documents/design-tokens`, { content: "{ não é json", baseRevision: p.revision });
    expect(bad.status).toBe(400);
    const ok = await c.put(`/api/projects/${p.id}/documents/vision`, { content: "# Visão revisada manualmente", baseRevision: p.revision });
    expect(ok.status).toBe(200);
    p = ok.json.project;
    const doc = await c.get(`/api/projects/${p.id}/documents/vision`);
    expect(doc.json.document.edited).toBe(true);
    expect(doc.json.document.content).toBe("# Visão revisada manualmente");
    expect(doc.json.generated).toMatch(/Loja Fácil/);
    p = (await c.post(`/api/projects/${p.id}/documents/vision/reset`, { baseRevision: p.revision })).json.project;
    expect((await c.get(`/api/projects/${p.id}/documents/vision`)).json.document.edited).toBe(false);
  });

  it("revisão por IA sem provedor configurado é recusada com mensagem clara", async () => {
    app = await makeApp();
    const c = await registered(app);
    const p = await specified(c);
    const r = await c.post(`/api/projects/${p.id}/documents/vision/revise`, { instruction: "Deixe mais objetivo" });
    expect(r.status).toBe(400);
    expect(r.json.error.message).toMatch(/provedor/i);
  });

  it("exporta ZIP com a estrutura exigida, referências e prompts", async () => {
    app = await makeApp();
    const c = await registered(app);
    const p = await specified(c);
    const up = await c.upload({ kind: "logo", projectId: p.id, label: "Logo" }, { name: "logo.png", type: "image/png", content: PNG });
    expect(up.status).toBe(200);
    const spec = structuredClone(p.spec);
    spec.identity.logoAssetIds = [up.json.asset.id];
    expect((await c.put(`/api/projects/${p.id}/spec`, { spec, baseRevision: p.revision, summary: "Logo" })).status).toBe(200);
    const res = await app.inject({ method: "GET", url: `/api/projects/${p.id}/export?format=zip&targets=claude-code,codex,generic,design-ai,image-ai&references=1`, headers: { cookie: c.cookie } });
    expect(res.statusCode).toBe(200);
    expect(res.headers["content-type"]).toMatch(/zip/);
    const files = Object.keys(unzipSync(new Uint8Array(res.rawPayload)));
    const root = files[0].split("/")[0];
    const rel = files.map((f) => f.slice(root.length + 1));
    for (const f of ["README.md", "project/01-project-vision.md", "project/09-development-roadmap.md", "project/10-validation-report.md", "identity/VISUAL_IDENTITY_BRIEF.md", "identity/VISUAL_DESIGN_AI_PROMPT.md", "identity/design-tokens.json", "ai-agents/CLAUDE.md", "ai-agents/AGENTS.md", "ai-agents/IMPLEMENTATION_GUIDE.md", "ai-agents/TASKS.md", "ai-agents/prompts/claude-code.md", "ai-agents/prompts/codex.md"]) expect(rel).toContain(f);
    expect(rel.some((f) => f.startsWith("identity/references/") && f.endsWith(".png"))).toBe(true);
  });

  it("exporta JSON e Markdown", async () => {
    app = await makeApp();
    const c = await registered(app);
    const p = await specified(c);
    const json = await app.inject({ method: "GET", url: `/api/projects/${p.id}/export?format=json`, headers: { cookie: c.cookie } });
    expect(JSON.parse(json.body)).toMatchObject({ format: "ck-product-maker/spec", project: { name: "Loja Fácil" } });
    const md = await app.inject({ method: "GET", url: `/api/projects/${p.id}/export?format=md`, headers: { cookie: c.cookie } });
    expect(md.body).toMatch(/project\/02-requirements\.md/);
    const zipped = unzipSync(new Uint8Array((await app.inject({ method: "GET", url: `/api/projects/${p.id}/export?format=zip`, headers: { cookie: c.cookie } })).rawPayload));
    const claude = Object.entries(zipped).find(([k]) => k.endsWith("ai-agents/CLAUDE.md"))!;
    expect(strFromU8(claude[1])).toMatch(/Loja Fácil/);
  });
});
