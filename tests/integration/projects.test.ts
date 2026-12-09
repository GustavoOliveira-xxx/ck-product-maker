import { afterEach, describe, expect, it } from "vitest";
import type { Core } from "../../src/core";
import { makeApp, Client } from "./helpers";

let app: Core;
afterEach(async () => { await app?.close(); });

async function create(c: Client, name = "Agenda Clínica") {
  const r = await c.post("/api/projects", { name, idea: "Sistema para clínicas agendarem consultas, enviarem lembretes por WhatsApp e controlarem pagamentos." });
  expect(r.status).toBe(200);
  return r.json.project;
}

describe("projetos", () => {
  it("cria projeto com descoberta iniciada e lista", async () => {
    app = await makeApp();
    const a = new Client(app);
    const p = await create(a);
    expect(p.spec.discovery.messages.length).toBeGreaterThan(0);
    expect((await a.get("/api/projects")).json.projects.length).toBe(1);
    expect((await a.get("/api/projects/prj_nao_existe")).status).toBe(404);
    expect((await a.del(`/api/projects/${p.id}`)).status).toBe(200);
    expect((await a.get("/api/projects")).json.projects).toEqual([]);
  });

  it("aceita ideia e descrição longas e explica em português quando passa do limite", async () => {
    app = await makeApp();
    const c = new Client(app);
    const paragraph = "A plataforma organiza, orienta e conecta o estudante às possibilidades do seu futuro, com acompanhamento da escola e dos responsáveis. ";
    const idea = paragraph.repeat(260);
    const description = paragraph.repeat(80);
    expect(idea.length).toBeGreaterThan(30000);
    expect(description.length).toBeGreaterThan(10000);
    const r = await c.post("/api/projects", { name: "EvoluCK", idea, description });
    expect(r.status).toBe(200);
    let p = r.json.project;
    expect(p.spec.discovery.messages.some((m: { content: string }) => m.content === idea.trim())).toBe(true);
    const answer = await c.post(`/api/projects/${p.id}/discovery/answer`, { answer: paragraph.repeat(150), baseRevision: p.revision, mode: "local" });
    expect(answer.status).toBe(200);
    p = answer.json.project;
    expect((await c.post(`/api/projects/${p.id}/discovery/synthesize`, { baseRevision: p.revision, mode: "local" })).status).toBe(200);
    const tooBig = await c.post("/api/projects", { name: "Grande demais", idea: "x".repeat(100001) });
    expect(tooBig.status).toBe(400);
    expect(tooBig.json.error.details[0].message).toBe("Ideia: Texto longo demais: 100.001 caracteres, o máximo é 100.000.");
  });

  it("cria projeto TCC com custo zero e propaga o perfil", async () => {
    app = await makeApp();
    const c = new Client(app);
    let r = await c.post("/api/projects", { name: "TCC Clínica Escola", idea: "Sistema de agendamento para a clínica escola da faculdade, com lembretes por WhatsApp.", profile: { kind: "academic", zeroCost: true, course: "Sistemas de Informação" } });
    expect(r.status).toBe(200);
    let p = r.json.project;
    expect(p.spec.profile).toMatchObject({ kind: "academic", zeroCost: true, solo: false, course: "Sistemas de Informação" });
    r = await c.post(`/api/projects/${p.id}/generate/architecture`, { baseRevision: p.revision, mode: "local" });
    p = r.json.project;
    expect(p.spec.architecture.deployment).toMatch(/sem cartão de crédito/);
    const doc = await c.get(`/api/projects/${p.id}/documents/claude`);
    expect(doc.status).toBe(200);
    expect(doc.json.document.content).toMatch(/Custo zero é obrigatório/);
    expect((await c.post("/api/projects", { name: "Inválido", idea: "Uma ideia qualquer com mais de dez letras.", profile: { kind: "outro" } })).status).toBe(400);
  });

  it("controla concorrência por revisão", async () => {
    app = await makeApp();
    const c = new Client(app);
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
    const c = new Client(app);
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
    const c = new Client(app);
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
    const c = new Client(app);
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
    const c = new Client(app);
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
