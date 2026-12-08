import type { z } from "zod";
import type { LocalDb } from "./db";
import type { Vault } from "./vault";
import { badRequest } from "./errors";

export interface SessionUser {
  id: string;
  name: string;
  email: string;
  role: "admin" | "member";
}

export interface CoreConfig {
  maxUploadBytes: number;
}

export interface AppContext {
  db: LocalDb;
  vault: Vault;
  config: CoreConfig;
  user: () => SessionUser;
}

export interface FileResult {
  kind: "file";
  filename: string;
  type: string;
  data: Uint8Array;
}

export function isFile(v: unknown): v is FileResult {
  return !!v && typeof v === "object" && (v as FileResult).kind === "file";
}

export function fileResult(filename: string, type: string, data: Uint8Array | string): FileResult {
  return { kind: "file", filename: filename.replace(/[^a-zA-Z0-9._-]/g, "_"), type, data: typeof data === "string" ? new TextEncoder().encode(data) : data };
}

export function parseBody<T>(schema: z.ZodType<T>, value: unknown): T {
  const r = schema.safeParse(value ?? {});
  if (!r.success) throw badRequest("Dados inválidos.", r.error.issues.map((i) => ({ path: i.path.join("."), message: i.message })));
  return r.data;
}
