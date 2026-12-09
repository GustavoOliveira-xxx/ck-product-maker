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

const fieldLabels: Record<string, string> = {
  name: "Nome",
  description: "Descrição",
  idea: "Ideia",
  answer: "Resposta",
  instruction: "Instrução",
  reason: "Motivo",
  notes: "Notas",
  content: "Conteúdo",
  label: "Nome de exibição",
  model: "Modelo",
  apiKey: "Chave de API",
  baseUrl: "URL base",
  summary: "Resumo",
};

export function parseBody<T>(schema: z.ZodType<T>, value: unknown): T {
  const r = schema.safeParse(value ?? {});
  if (!r.success) {
    const details = r.error.issues.map((i) => {
      const key = String(i.path[0] ?? "");
      const label = fieldLabels[key];
      return { path: i.path.join("."), message: label ? `${label}: ${i.message}` : i.message };
    });
    throw badRequest("Não foi possível salvar.", details);
  }
  return r.data;
}
