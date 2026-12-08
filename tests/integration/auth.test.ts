import { afterEach, describe, expect, it } from "vitest";
import type { FastifyInstance } from "fastify";
import { Client, makeApp, registered } from "./helpers";

let app: FastifyInstance;
afterEach(async () => { await app?.close(); });

describe("autenticação e segurança", () => {
  it("primeiro usuário vira administrador e o cadastro público fecha", async () => {
    app = await makeApp();
    const anon = new Client(app);
    expect((await anon.get("/api/auth/state")).json).toMatchObject({ hasUsers: false });
    expect((await anon.get("/api/auth/me")).json).toEqual({ user: null });
    const admin = await registered(app, "admin@example.com");
    const me = await admin.get("/api/auth/me");
    expect(me.json.user).toMatchObject({ email: "admin@example.com", role: "admin" });
    const second = await new Client(app).post("/api/auth/register", { name: "Outro", email: "outro@example.com", password: "senha-forte-123" });
    expect(second.status).toBe(403);
  });

  it("login inválido falha e logout encerra a sessão", async () => {
    app = await makeApp();
    await registered(app, "a@example.com");
    const c = new Client(app);
    expect((await c.post("/api/auth/login", { email: "a@example.com", password: "errada-123" })).status).toBe(401);
    expect((await c.post("/api/auth/login", { email: "a@example.com", password: "senha-forte-123" })).status).toBe(200);
    expect((await c.get("/api/projects")).status).toBe(200);
    await c.post("/api/auth/logout");
    expect((await c.get("/api/projects")).status).toBe(401);
  });

  it("exige cabeçalho anti-CSRF em escritas", async () => {
    app = await makeApp();
    const c = await registered(app);
    const res = await app.inject({ method: "POST", url: "/api/projects", payload: { name: "Teste" }, headers: { cookie: c.cookie } });
    expect(res.statusCode).toBe(403);
  });

  it("senha nunca aparece nas respostas e cookie é httpOnly", async () => {
    app = await makeApp();
    const c = new Client(app);
    const r = await c.post("/api/auth/register", { name: "Ana", email: "ana@example.com", password: "senha-forte-123" });
    expect(JSON.stringify(r.json)).not.toMatch(/senha-forte|password_hash|scrypt/);
    expect(String(r.raw.headers["set-cookie"])).toMatch(/HttpOnly/i);
  });

  it("aplica cabeçalhos de segurança", async () => {
    app = await makeApp();
    const r = await app.inject({ method: "GET", url: "/api/health" });
    expect(r.headers["x-content-type-options"]).toBe("nosniff");
  });
});
