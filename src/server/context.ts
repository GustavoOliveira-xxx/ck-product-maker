import type { FastifyReply, FastifyRequest } from "fastify";
import type { Db } from "./db/driver";
import type { AppConfig } from "./config";
import type { Vault } from "./crypto";
import { unauthorized, forbidden, badRequest } from "./errors";
import type { z } from "zod";

export interface SessionUser {
  id: string;
  name: string;
  email: string;
  role: "admin" | "member";
}

export interface AppContext {
  db: Db;
  config: AppConfig;
  vault: Vault;
}

declare module "fastify" {
  interface FastifyRequest {
    user: SessionUser | null;
  }
  interface FastifyInstance {
    ctx: AppContext;
  }
}

export function requireUser(req: FastifyRequest): SessionUser {
  if (!req.user) throw unauthorized();
  return req.user;
}

export function requireAdmin(req: FastifyRequest): SessionUser {
  const u = requireUser(req);
  if (u.role !== "admin") throw forbidden("Apenas administradores podem executar esta ação.");
  return u;
}

export function parseBody<T>(schema: z.ZodType<T>, value: unknown): T {
  const r = schema.safeParse(value ?? {});
  if (!r.success) throw badRequest("Dados inválidos.", r.error.issues.map((i) => ({ path: i.path.join("."), message: i.message })));
  return r.data;
}

export function noStore(reply: FastifyReply) {
  reply.header("cache-control", "no-store");
}
