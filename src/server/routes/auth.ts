import type { FastifyInstance, FastifyReply, FastifyRequest } from "fastify";
import { z } from "zod";
import { hashPassword, randomToken, sha256, verifyPassword } from "../crypto";
import { nowIso, uid } from "../../shared/ids";
import { badRequest, conflict, forbidden, notFound, unauthorized } from "../errors";
import { parseBody, requireAdmin, requireUser, type SessionUser } from "../context";
import { logActivity } from "../services/activity";

export const SESSION_COOKIE = "ckpm_session";
const SESSION_DAYS = 30;

const email = z.string().trim().toLowerCase().email("E-mail inválido.").max(200);
const password = z.string().min(8, "A senha deve ter pelo menos 8 caracteres.").max(200);
const name = z.string().trim().min(2, "Informe seu nome.").max(120);

interface UserRow {
  id: string;
  email: string;
  name: string;
  password_hash: string;
  role: string;
  created_at: string;
  last_login_at: string | null;
}

const toUser = (r: UserRow): SessionUser => ({ id: r.id, email: r.email, name: r.name, role: r.role === "admin" ? "admin" : "member" });

export async function loadSessionUser(app: FastifyInstance, req: FastifyRequest): Promise<SessionUser | null> {
  const token = req.cookies[SESSION_COOKIE];
  if (!token) return null;
  const row = await app.ctx.db.get<UserRow & { expires_at: string }>("SELECT u.*, s.expires_at FROM sessions s JOIN users u ON u.id = s.user_id WHERE s.id = ?", [sha256(token)]);
  if (!row) return null;
  if (row.expires_at < nowIso()) {
    await app.ctx.db.run("DELETE FROM sessions WHERE id = ?", [sha256(token)]);
    return null;
  }
  return toUser(row);
}

async function startSession(app: FastifyInstance, req: FastifyRequest, reply: FastifyReply, userId: string) {
  const token = randomToken(32);
  const now = new Date();
  const expires = new Date(now.getTime() + SESSION_DAYS * 86400000);
  await app.ctx.db.run("INSERT INTO sessions (id, user_id, created_at, expires_at, user_agent, ip) VALUES (?, ?, ?, ?, ?, ?)", [sha256(token), userId, now.toISOString(), expires.toISOString(), String(req.headers["user-agent"] ?? "").slice(0, 300), req.ip]);
  await app.ctx.db.run("UPDATE users SET last_login_at = ? WHERE id = ?", [now.toISOString(), userId]);
  reply.setCookie(SESSION_COOKIE, token, { path: "/", httpOnly: true, sameSite: "lax", secure: app.ctx.config.cookieSecure, expires });
}

async function userCount(app: FastifyInstance) {
  const r = await app.ctx.db.get<{ n: number }>("SELECT COUNT(*) AS n FROM users");
  return Number(r?.n ?? 0);
}

async function canSelfRegister(app: FastifyInstance) {
  const n = await userCount(app);
  if (n === 0) return true;
  return app.ctx.config.registration === "open";
}

async function createUser(app: FastifyInstance, input: { name: string; email: string; password: string }, role: "admin" | "member") {
  const exists = await app.ctx.db.get("SELECT id FROM users WHERE email = ?", [input.email]);
  if (exists) throw conflict("email_taken", "Já existe uma conta com este e-mail.");
  const id = uid("usr");
  await app.ctx.db.run("INSERT INTO users (id, email, name, password_hash, role, created_at) VALUES (?, ?, ?, ?, ?, ?)", [id, input.email, input.name, await hashPassword(input.password), role, nowIso()]);
  return id;
}

export async function authRoutes(app: FastifyInstance) {
  app.get("/api/auth/state", async () => {
    const n = await userCount(app);
    return { hasUsers: n > 0, canRegister: await canSelfRegister(app), registration: app.ctx.config.registration };
  });

  app.get("/api/auth/me", async (req) => {
    if (!req.user) throw unauthorized();
    return { user: req.user };
  });

  app.post("/api/auth/register", { config: { rateLimit: { max: 10, timeWindow: "1 minute" } } }, async (req, reply) => {
    const body = parseBody(z.object({ name, email, password }), req.body);
    if (!(await canSelfRegister(app))) throw forbidden("O cadastro público está desativado. Peça a um administrador para criar sua conta.");
    const first = (await userCount(app)) === 0;
    const id = await createUser(app, body, first ? "admin" : "member");
    await logActivity(app.ctx.db, id, null, "user.registered", `Conta criada para ${body.name}.`);
    await startSession(app, req, reply, id);
    const row = await app.ctx.db.get<UserRow>("SELECT * FROM users WHERE id = ?", [id]);
    return { user: toUser(row!) };
  });

  app.post("/api/auth/login", { config: { rateLimit: { max: 10, timeWindow: "1 minute" } } }, async (req, reply) => {
    const body = parseBody(z.object({ email, password: z.string().min(1).max(200) }), req.body);
    const row = await app.ctx.db.get<UserRow>("SELECT * FROM users WHERE email = ?", [body.email]);
    const ok = row ? await verifyPassword(body.password, row.password_hash) : await verifyPassword(body.password, "scrypt$16384$8$1$AAAAAAAAAAAAAAAAAAAAAA==$AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA=");
    if (!row || !ok) {
      req.log.warn({ email: body.email }, "login_failed");
      throw unauthorized("E-mail ou senha incorretos.");
    }
    await startSession(app, req, reply, row.id);
    return { user: toUser(row) };
  });

  app.post("/api/auth/logout", async (req, reply) => {
    const token = req.cookies[SESSION_COOKIE];
    if (token) await app.ctx.db.run("DELETE FROM sessions WHERE id = ?", [sha256(token)]);
    reply.clearCookie(SESSION_COOKIE, { path: "/" });
    return { ok: true };
  });

  app.put("/api/auth/profile", async (req) => {
    const u = requireUser(req);
    const body = parseBody(z.object({ name }), req.body);
    await app.ctx.db.run("UPDATE users SET name = ? WHERE id = ?", [body.name, u.id]);
    return { user: { ...u, name: body.name } };
  });

  app.post("/api/auth/password", { config: { rateLimit: { max: 10, timeWindow: "1 minute" } } }, async (req) => {
    const u = requireUser(req);
    const body = parseBody(z.object({ current: z.string().min(1).max(200), next: password }), req.body);
    const row = await app.ctx.db.get<UserRow>("SELECT * FROM users WHERE id = ?", [u.id]);
    if (!row || !(await verifyPassword(body.current, row.password_hash))) throw badRequest("Senha atual incorreta.");
    await app.ctx.db.run("UPDATE users SET password_hash = ? WHERE id = ?", [await hashPassword(body.next), u.id]);
    const token = req.cookies[SESSION_COOKIE];
    await app.ctx.db.run("DELETE FROM sessions WHERE user_id = ? AND id <> ?", [u.id, token ? sha256(token) : ""]);
    return { ok: true };
  });

  app.get("/api/users", async (req) => {
    requireAdmin(req);
    const rows = await app.ctx.db.all<UserRow>("SELECT * FROM users ORDER BY created_at ASC");
    return { users: rows.map((r) => ({ ...toUser(r), createdAt: r.created_at, lastLoginAt: r.last_login_at })) };
  });

  app.post("/api/users", async (req) => {
    const admin = requireAdmin(req);
    const body = parseBody(z.object({ name, email, password, role: z.enum(["admin", "member"]).default("member") }), req.body);
    const id = await createUser(app, body, body.role);
    await logActivity(app.ctx.db, admin.id, null, "user.created", `Usuário ${body.email} criado.`);
    return { id };
  });

  app.delete<{ Params: { id: string } }>("/api/users/:id", async (req) => {
    const admin = requireAdmin(req);
    if (req.params.id === admin.id) throw badRequest("Você não pode remover a própria conta por aqui.");
    const r = await app.ctx.db.run("DELETE FROM users WHERE id = ?", [req.params.id]);
    if (!r.changes) throw notFound("Usuário não encontrado.");
    return { ok: true };
  });
}
