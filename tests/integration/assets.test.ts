import { afterEach, describe, expect, it } from "vitest";
import type { Core } from "../../src/core";
import { makeApp, Client, PNG } from "./helpers";

let app: Core;
afterEach(async () => { await app?.close(); });

describe("uploads", () => {
  it("aceita imagem válida, gera URL local e remove", async () => {
    app = await makeApp();
    const a = new Client(app);
    const up = await a.upload({ kind: "reference", label: "Ref" }, { name: "ref.png", content: PNG });
    expect(up.status).toBe(200);
    const asset = up.json.asset;
    expect(asset.mimeType).toBe("image/png");
    expect(asset.name).toBe("ref.png");
    expect(asset.url).toMatch(/^blob:/);
    expect((await a.get("/api/assets")).json.assets.length).toBe(1);
    expect((await a.del(`/api/assets/${asset.id}`)).status).toBe(200);
    expect((await a.get("/api/assets")).json.assets).toEqual([]);
    expect((await a.del(`/api/assets/${asset.id}`)).status).toBe(404);
  });

  it("recusa arquivo com conteúdo falso", async () => {
    app = await makeApp();
    const c = new Client(app);
    const r = await c.upload({ kind: "logo" }, { name: "logo.png", content: new TextEncoder().encode("#!/bin/sh\necho invadido\n") });
    expect(r.status).toBe(400);
  });

  it("recusa SVG com script", async () => {
    app = await makeApp();
    const c = new Client(app);
    const svg = new TextEncoder().encode('<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script><rect width="10" height="10"/></svg>');
    expect((await c.upload({ kind: "logo" }, { name: "x.svg", content: svg })).status).toBe(400);
    const safe = new TextEncoder().encode('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 10"><rect width="10" height="10" fill="#a308c8"/></svg>');
    expect((await c.upload({ kind: "logo" }, { name: "ok.svg", content: safe })).status).toBe(200);
  });

  it("não permite anexar arquivo a projeto inexistente", async () => {
    app = await makeApp();
    const c = new Client(app);
    const r = await c.upload({ kind: "logo", projectId: "prj_inexistente" }, { name: "l.png", content: PNG });
    expect(r.status).toBe(404);
  });
});
