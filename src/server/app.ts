import Fastify, { type FastifyInstance } from "fastify";
import cookie from "@fastify/cookie";
import multipart from "@fastify/multipart";
import rateLimit from "@fastify/rate-limit";
import fastifyStatic from "@fastify/static";
import { existsSync } from "node:fs";
import { join } from "node:path";
import { ZodError } from "zod";
import type { AppConfig } from "./config";
import { openDb, type Db } from "./db/driver";
import { migrate } from "./db/migrations";
import { Vault } from "./crypto";
import { HttpError } from "./errors";
import { authRoutes, loadSessionUser } from "./routes/auth";
import { projectRoutes } from "./routes/projects";
import { assetRoutes } from "./routes/assets";
import { aiRoutes } from "./routes/ai";
import { libraryRoutes } from "./routes/library";
import "./context";

export interface BuildOptions {
  db?: Db;
  logger?: boolean;
}

const CSRF_HEADER = "x-ckpm";

export async function buildApp(config: AppConfig, opts: BuildOptions = {}): Promise<FastifyInstance> {
  const db = opts.db ?? (await openDb({ databaseUrl: config.databaseUrl, sqlitePath: config.sqlitePath }));
  await migrate(db);
  const app = Fastify({
    logger: opts.logger === false ? false : { level: config.production ? "info" : "warn", redact: ["req.headers.cookie", "req.headers.authorization", "req.body.password", "req.body.apiKey"] },
    bodyLimit: 1024 * 1024,
    trustProxy: true,
  });
  app.decorate("ctx", { db, config, vault: new Vault(config.appSecret) });
  app.decorateRequest("user", null);

  await app.register(cookie);
  await app.register(multipart, { limits: { fileSize: Math.max(config.maxUploadBytes, 60 * 1024 * 1024), files: 1 } });
  await app.register(rateLimit, { global: true, max: 600, timeWindow: "1 minute", allowList: (req) => !req.url.startsWith("/api/") });

  app.addHook("onRequest", async (req, reply) => {
    reply.header("x-content-type-options", "nosniff");
    reply.header("referrer-policy", "same-origin");
    reply.header("x-frame-options", "SAMEORIGIN");
    reply.header("permissions-policy", "camera=(), microphone=(), geolocation=()");
    if (!req.url.startsWith("/api/")) return;
    if (!["GET", "HEAD", "OPTIONS"].includes(req.method) && req.headers[CSRF_HEADER] !== "1") {
      return reply.code(403).send({ error: { code: "csrf", message: "Requisição bloqueada: cabeçalho de segurança ausente." } });
    }
    req.user = await loadSessionUser(app, req);
  });

  app.setErrorHandler((err, req, reply) => {
    if (err instanceof HttpError) return reply.code(err.status).send({ error: { code: err.code, message: err.message, details: err.details ?? null } });
    if (err instanceof ZodError) return reply.code(400).send({ error: { code: "bad_request", message: "Dados inválidos.", details: err.issues.map((i) => ({ path: i.path.join("."), message: i.message })) } });
    const e = err as { statusCode?: number; code?: string; message?: string };
    if (e.statusCode === 429) return reply.code(429).send({ error: { code: "rate_limited", message: "Muitas requisições. Aguarde alguns instantes." } });
    if (e.code === "FST_REQ_FILE_TOO_LARGE") return reply.code(413).send({ error: { code: "too_large", message: "Arquivo acima do limite permitido." } });
    if (e.statusCode && e.statusCode >= 400 && e.statusCode < 500) return reply.code(e.statusCode).send({ error: { code: e.code ?? "bad_request", message: e.message ?? "Requisição inválida." } });
    req.log.error({ err }, "unhandled_error");
    return reply.code(500).send({ error: { code: "internal", message: "Erro interno. A operação não foi concluída." } });
  });

  app.get("/api/health", async () => {
    await db.get("SELECT 1 AS ok");
    return { ok: true, database: db.dialect, time: new Date().toISOString() };
  });

  await app.register(authRoutes);
  await app.register(projectRoutes);
  await app.register(assetRoutes);
  await app.register(aiRoutes);
  await app.register(libraryRoutes);

  const hasStatic = existsSync(join(config.staticDir, "index.html"));
  if (hasStatic) {
    await app.register(fastifyStatic, { root: config.staticDir, wildcard: false, maxAge: "1h", setHeaders: (reply, path) => { if (path.includes("/assets/")) reply.header("cache-control", "public, max-age=31536000, immutable"); } });
  }
  app.setNotFoundHandler((req, reply) => {
    if (req.url.startsWith("/api/")) return reply.code(404).send({ error: { code: "not_found", message: "Rota não encontrada." } });
    if (hasStatic && req.method === "GET") return reply.header("cache-control", "no-cache").sendFile("index.html");
    return reply.code(404).send("Not found");
  });

  app.addHook("onClose", async () => {
    await db.close();
  });
  return app;
}
