import { afterEach, describe, expect, it } from "vitest";
import type { FastifyInstance } from "fastify";
import { makeApp, registered, PNG } from "./helpers";

let app: FastifyInstance;
afterEach(async () => { await app?.close(); });

describe("uploads", () => {
  it("aceita imagem válida, serve com nosniff e isola por usuário", async () => {
    app = await makeApp({ registration: "open" });
    const a = await registered(app, "a@example.com");
    const b = await registered(app, "b@example.com");
    const up = await a.upload({ kind: "reference", label: "Ref" }, { name: "ref.png", type: "image/png", content: PNG });
    expect(up.status).toBe(200);
    const asset = up.json.asset;
    expect(asset.mimeType).toBe("image/png");
    const file = await app.inject({ method: "GET", url: asset.url, headers: { cookie: a.cookie } });
    expect(file.statusCode).toBe(200);
    expect(file.headers["x-content-type-options"]).toBe("nosniff");
    expect((await app.inject({ method: "GET", url: asset.url, headers: { cookie: b.cookie } })).statusCode).toBe(404);
    expect((await b.get("/api/assets")).json.assets).toEqual([]);
    expect((await a.del(`/api/assets/${asset.id}`)).status).toBe(200);
    expect((await a.get("/api/assets")).json.assets).toEqual([]);
  });

  it("recusa arquivo com conteúdo falso", async () => {
    app = await makeApp();
    const c = await registered(app);
    const r = await c.upload({ kind: "logo" }, { name: "logo.png", type: "image/png", content: Buffer.from("#!/bin/sh\necho invadido\n") });
    expect(r.status).toBe(400);
  });

  it("recusa SVG com script", async () => {
    app = await makeApp();
    const c = await registered(app);
    const svg = Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script><rect width="10" height="10"/></svg>');
    expect((await c.upload({ kind: "logo" }, { name: "x.svg", type: "image/svg+xml", content: svg })).status).toBe(400);
    const safe = Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 10"><rect width="10" height="10" fill="#a308c8"/></svg>');
    expect((await c.upload({ kind: "logo" }, { name: "ok.svg", type: "image/svg+xml", content: safe })).status).toBe(200);
  });

  it("não permite anexar arquivo a projeto de outro usuário", async () => {
    app = await makeApp({ registration: "open" });
    const a = await registered(app, "a@example.com");
    const b = await registered(app, "b@example.com");
    const p = (await a.post("/api/projects", { name: "Projeto A" })).json.project;
    const r = await b.upload({ kind: "logo", projectId: p.id }, { name: "l.png", type: "image/png", content: PNG });
    expect(r.status).toBe(404);
  });
});
