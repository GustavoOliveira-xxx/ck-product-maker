import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { randomBytes } from "node:crypto";

export interface AppConfig {
  port: number;
  host: string;
  databaseUrl: string;
  sqlitePath: string;
  appSecret: string;
  cookieSecure: boolean;
  registration: "first-user" | "open" | "closed";
  maxUploadBytes: number;
  production: boolean;
  staticDir: string;
  envKeys: Record<string, string>;
}

function loadDotEnv(file: string) {
  if (!existsSync(file)) return;
  for (const line of readFileSync(file, "utf8").split(/\r?\n/)) {
    const m = /^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/.exec(line);
    if (!m || process.env[m[1]] !== undefined) continue;
    process.env[m[1]] = m[2].replace(/^["']|["']$/g, "");
  }
}

function resolveSecret(sqlitePath: string, production: boolean): string {
  const fromEnv = process.env.APP_SECRET?.trim();
  if (fromEnv) return fromEnv;
  if (production && process.env.DATABASE_URL) throw new Error("APP_SECRET é obrigatório em produção.");
  const file = resolve(dirname(sqlitePath), ".secret");
  if (existsSync(file)) return readFileSync(file, "utf8").trim();
  mkdirSync(dirname(file), { recursive: true });
  const secret = randomBytes(48).toString("base64url");
  writeFileSync(file, secret, { mode: 0o600 });
  return secret;
}

export function loadConfig(overrides: Partial<AppConfig> = {}): AppConfig {
  loadDotEnv(resolve(process.cwd(), ".env"));
  const production = process.env.NODE_ENV === "production";
  const sqlitePath = resolve(process.cwd(), process.env.SQLITE_PATH || "./data/product-maker.db");
  const reg = process.env.ALLOW_REGISTRATION;
  const base: AppConfig = {
    port: Number(process.env.PORT || 8787),
    host: process.env.HOST || "0.0.0.0",
    databaseUrl: process.env.DATABASE_URL || "",
    sqlitePath,
    appSecret: overrides.appSecret ?? resolveSecret(sqlitePath, production),
    cookieSecure: process.env.COOKIE_SECURE ? process.env.COOKIE_SECURE === "true" : production,
    registration: reg === "open" || reg === "closed" ? reg : "first-user",
    maxUploadBytes: Math.max(1, Number(process.env.MAX_UPLOAD_MB || 10)) * 1024 * 1024,
    production,
    staticDir: resolve(process.cwd(), "dist"),
    envKeys: {
      anthropic: process.env.ANTHROPIC_API_KEY || "",
      openai: process.env.OPENAI_API_KEY || "",
      gemini: process.env.GEMINI_API_KEY || "",
      openrouter: process.env.OPENROUTER_API_KEY || "",
    },
  };
  return { ...base, ...overrides };
}
