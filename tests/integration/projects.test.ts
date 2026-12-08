import { afterEach, describe, expect, it } from "vitest";
import type { FastifyInstance } from "fastify";
import { makeApp, registered, type Client } from "./helpers";

let app: FastifyInstance;
afterEach(async () => { await app?.close(); });

async function create(c: Client, name = "Agenda Clínica") {
  const r = await c.post("/api/projects", { name, idea: "Sistema para clínicas agendarem consultas, enviarem lembretes por WhatsApp e controlarem pagamentos." });
  expect(r.status).toBe(200);
  return r.json.project;
}

describe("projetos", () => {
  it("cria projeto com descoberta iniciada e isola entre usuários", async () => {
    app = await makeApp({ registration: "open" });
    const a = await registered(app, "a@example.com");
    const b = await registered(app, "b@example.com");
    const p = await create(a);
    expect(p.spec.discovery.messages.length).toBeGreaterThan(0);
    expect((await b.get(`/api/projects/${p.id}`)).status).toBe(404);
    expect((await b.put(`/api/projects/${p.id}/spec`, { spec: p.spec, baseRevision: p.revision, summary: "x" })).status).toBe(404);
    expect((await b.get("/api/projects")).json.projects).toEqual([]);
    expect((await a.get("/api/projects")).json.projects.length).toBe(1);
  });

  it("controla concorrência por revisão", async () => {
    app = await makeApp();
    const c = await registered(app);
    const p = await create(c);
    const spec = { ...p.spec, constraints: ["Orçamento baixo"] };
    const ok = await c.put(`/api/projects/${p.id}/spec`, { spec, baseRevision: p.revision, summary: "Restrições" });
    expect(ok.status).toBe(200);
    expect(ok.json.project.revision).toBe(p.revision + 1);
    const stale = await c.put(`/api/projects/${p.id}/spec`, { spec, baseRevision: p.revision, summary: "Restrições" });
    expect(stale.status).toBe(409);
    expect(stale.json.error.code).toBe("revision_conflict");
  });

  it("exige motivo para alterar item aprovado e registra no histórico", async () => {
    app = await makeApp();
    const c = await registered(app);
    let p = await create(c);
    p = (await c.post(`/api/projects/${p.id}/discovery/synthesize`, { baseRevision: p.revision, mode: "local" })).json.project;
    const spec = structuredClone(p.spec);
    spec.requirements[0].status = "approved";
    p = (await c.put(`/api/projects/${p.id}/spec`, { spec, baseRevision: p.revision, summary: "Aprovação" })).json.project;
    const changed = structuredClone(p.spec);
    changed.requirements[0].title = "Título alterado";
    const blocked = await c.put(`/api/projects/${p.id}/spec`, { spec: changed, baseRevision: p.revision, summary: "Edição" });
    expect(blocked.status).toBe(409);
    expect(blocked.json.error.code).toBe("approval_reason_required");
    expect(blocked.json.error.details.violations[0]).toMatchObject({ id: changed.requirements[0].id, change: "modified" });
    const ok = await c.put(`/api/projects/${p.id}/spec`, { spec: changed, baseRevision: p.revision, summary: "Edição", reason: "Cliente pediu ajuste" });
    expect(ok.status).toBe(200);
    const versions = (await c.get(`/api/projects/${p.id}/versions`)).json.versions;
    expect(versions[0].reason).toMatch(/Cliente pediu ajuste/);
  });

  it("percorre descoberta, geração, validação e conclusão bloqueada", async () => {
    app = await makeApp();
    const c = await registered(app);
    let p = await create(c);
    const dim = p.spec.discovery.currentDimension;
    let r = await c.post(`/api/projects/${p.id}/discovery/answer`, { answer: "Recepcionistas, médicos e pacientes.", dimension: dim, baseRevision: p.revision, mode: "auto" });
    expect(r.status).toBe(200);
    expect(r.json.engine).toBe("local");
    p = r.json.project;
    r = await c.post(`/api/projects/${p.id}/discovery/skip`, { baseRevision: p.revision });
    p = r.json.project;
    r = await c.post(`/api/projects/${p.id}/discovery/synthesize`, { baseRevision: p.revision, mode: "auto" });
    p = r.json.project;
    expect(p.spec.features.length).toBeGreaterThan(0);
    for (const kind of ["architecture", "data-model", "ux", "flows", "acceptance", "roadmap", "identity"]) {
      r = await c.post(`/api/projects/${p.id}/generate/${kind}`, { baseRevision: p.revision, mode: "local" });
      expect(r.status, kind).toBe(200);
      p = r.json.project;
    }
    expect(p.spec.dataModel.entities.length).toBeGreaterThan(0);
    expect(p.spec.roadmap.epics.length).toBeGreaterThan(0);
    expect(p.spec.identity.primary.length).toBeGreaterThan(0);
    expect(p.spec.features.every((f: { acceptanceCriteria: string[] }) => f.acceptanceCriteria.length > 0)).toBe(true);
    r = await c.post(`/api/projects/${p.id}/validate`, { baseRevision: p.revision, mode: "local" });
    p = r.json.project;
    expect(p.spec.validation.runAt).not.toBe("");
    const critical = p.spec.validation.issues.filter((i: { severity: string }) => i.severity === "critical").length;
    const done = await c.patch(`/api/projects/${p.id}`, { status: "completed" });
    if (critical > 0) expect(done.json.error.code).toBe("critical_pending");
    else expect(done.json.project.status).toBe("completed");
    expect((await c.get("/api/dashboard")).json.totals.projects).toBe(1);
  });

  it("versões: restaura com motivo e compara documentos", async () => {
    app = await makeApp();
    const c = await registered(app);
    let p = await create(c);
    const v1 = p.revision;
    p = (await c.post(`/api/projects/${p.id}/discovery/synthesize`, { baseRevision: p.revision, mode: "local" })).json.project;
    const cmp = await c.get(`/api/projects/${p.id}/compare?from=${v1}&to=${p.revision}&doc=requirements`);
    expect(cmp.status).toBe(200);
    expect(cmp.json.sections).toEqual(expect.arrayContaining(["requirements", "features"]));
    expect(cmp.json.stats.added).toBeGreaterThan(0);
    expect((await c.post(`/api/projects/${p.id}/versions/${v1}/restore`, { reason: "" })).status).toBe(400);
    const restored = await c.post(`/api/projects/${p.id}/versions/${v1}/restore`, { reason: "Voltar ao início" });
    expect(restored.json.project.revision).toBe(p.revision + 1);
    expect(restored.json.project.spec.features.length).toBe(0);
  });

  it("duplica, busca e aplica padrão", async () => {
    app = await makeApp();
    const c = await registered(app);
    let p = await create(c);
    p = (await c.post(`/api/projects/${p.id}/patterns/audit-log`, { baseRevision: p.revision })).json.project;
    expect(p.spec.requirements.length).toBeGreaterThan(0);
    const hits = await c.get(`/api/projects/${p.id}/search?q=auditoria`);
    expect(hits.json.hits.length).toBeGreaterThan(0);
    const global = await c.get(`/api/search?q=clínicas`);
    expect(global.status).toBe(200);
    const dup = await c.post(`/api/projects/${p.id}/duplicate`, {});
    expect(dup.json.project.id).not.toBe(p.id);
    expect(dup.json.project.spec.requirements.length).toBe(p.spec.requirements.length);
  });
});
