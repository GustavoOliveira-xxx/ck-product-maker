import { afterEach, describe, expect, it } from "vitest";
import type { Core } from "../../src/core";
import { makeApp, Client, PNG } from "./helpers";

const apps: Core[] = [];
afterEach(async () => {
  for (const a of apps.splice(0)) await a.close();
});

async function fresh() {
  const app = await makeApp();
  apps.push(app);
  return new Client(app);
}

describe("perfil local e backup", () => {
  it("usa perfil local sem login e permite renomear", async () => {
    const c = await fresh();
    expect((await c.get("/api/auth/me")).json.user).toMatchObject({ id: "local", name: "Você" });
    expect((await c.put("/api/auth/profile", { name: "A" })).status).toBe(400);
    expect((await c.put("/api/auth/profile", { name: "Ana Teste" })).json.user.name).toBe("Ana Teste");
    const p = (await c.post("/api/projects", { name: "Teste" })).json.project;
    expect((await c.get(`/api/projects/${p.id}/versions`)).json.versions[0].author).toBe("Ana Teste");
  });

  it("exporta e importa projetos, versões, identidades e arquivos em outro navegador", async () => {
    const a = await fresh();
    await a.put("/api/auth/profile", { name: "Ana Teste" });
    let p = (await a.post("/api/projects", { name: "Clínica", idea: "Sistema para clínicas agendarem consultas." })).json.project;
    p = (await a.post(`/api/projects/${p.id}/discovery/synthesize`, { baseRevision: p.revision, mode: "local" })).json.project;
    const up = await a.upload({ kind: "logo", projectId: p.id, label: "Logo" }, { name: "logo.png", content: PNG });
    await a.post("/api/identities", { name: "Minha identidade", projectId: p.id });
    const backup = await a.file("/api/data/export");
    expect(backup.filename).toMatch(/^ck-product-maker-backup-.*\.json$/);

    const b = await fresh();
    expect((await b.post("/api/data/import", "não é json")).status).toBe(400);
    expect((await b.post("/api/data/import", { format: "outro" })).status).toBe(400);
    const r = await b.post("/api/data/import", new TextDecoder().decode(backup.data));
    expect(r.status).toBe(200);
    expect(r.json).toMatchObject({ projects: 1, assets: 1, identities: 1 });
    const restored = (await b.get(`/api/projects/${p.id}`)).json.project;
    expect(restored.revision).toBe(p.revision);
    expect(restored.spec.features.length).toBe(p.spec.features.length);
    expect((await b.get(`/api/projects/${p.id}/versions`)).json.versions.length).toBe((await a.get(`/api/projects/${p.id}/versions`)).json.versions.length);
    const assets = (await b.get(`/api/assets?projectId=${p.id}`)).json.assets;
    expect(assets[0]).toMatchObject({ id: up.json.asset.id, mimeType: "image/png" });
    expect((await b.get("/api/auth/me")).json.user.name).toBe("Ana Teste");
    expect((await b.get("/api/identities")).json.identities.length).toBe(1);
  });

  it("apaga os dados locais somente com confirmação", async () => {
    const c = await fresh();
    await c.post("/api/projects", { name: "Teste" });
    expect((await c.del("/api/data", { confirm: "sim" })).status).toBe(400);
    expect((await c.del("/api/data", { confirm: "APAGAR" })).status).toBe(200);
    expect((await c.get("/api/projects")).json.projects).toEqual([]);
    expect((await c.get("/api/data/summary")).json.projects).toBe(0);
  });

  it("recusa conflito de revisão vindo de outra aba", async () => {
    const c = await fresh();
    const p = (await c.post("/api/projects", { name: "Teste" })).json.project;
    const [x, y] = await Promise.all([
      c.put(`/api/projects/${p.id}/spec`, { spec: { ...p.spec, constraints: ["A"] }, baseRevision: p.revision, summary: "a" }),
      c.put(`/api/projects/${p.id}/spec`, { spec: { ...p.spec, constraints: ["B"] }, baseRevision: p.revision, summary: "b" }),
    ]);
    expect([x.status, y.status].sort()).toEqual([200, 409]);
  });
});
