import type { FastifyInstance } from "fastify";
import { buildApp } from "../../src/server/app";
import { loadConfig } from "../../src/server/config";
import { openDb } from "../../src/server/db/driver";

export async function makeApp(overrides: Record<string, unknown> = {}) {
  const db = await openDb({ databaseUrl: process.env.TEST_DATABASE_URL || "", sqlitePath: ":memory:" });
  if (db.dialect === "postgres") {
    await db.exec("DROP SCHEMA public CASCADE; CREATE SCHEMA public;");
  }
  const config = loadConfig({ appSecret: "test-secret-0123456789", sqlitePath: ":memory:", cookieSecure: false, envKeys: { anthropic: "", openai: "", gemini: "", openrouter: "" }, ...overrides });
  return buildApp(config, { db, logger: false });
}

export class Client {
  cookie = "";
  constructor(public app: FastifyInstance) {}
  async req(method: string, url: string, body?: unknown, headers: Record<string, string> = {}) {
    const res = await this.app.inject({ method: method as never, url, payload: body === undefined ? undefined : (body as never), headers: { "x-ckpm": "1", ...(this.cookie ? { cookie: this.cookie } : {}), ...headers } });
    const set = res.headers["set-cookie"];
    if (set) {
      const first = (Array.isArray(set) ? set : [set]).find((c) => c.startsWith("ckpm_session="));
      if (first) this.cookie = first.split(";")[0];
    }
    let json: any = null;
    try {
      json = res.json();
    } catch {}
    return { status: res.statusCode, json, raw: res };
  }
  get(url: string) {
    return this.req("GET", url);
  }
  post(url: string, body: unknown = {}) {
    return this.req("POST", url, body);
  }
  put(url: string, body: unknown) {
    return this.req("PUT", url, body);
  }
  patch(url: string, body: unknown) {
    return this.req("PATCH", url, body);
  }
  del(url: string) {
    return this.req("DELETE", url);
  }
  async upload(fields: Record<string, string>, file: { name: string; type: string; content: Buffer }) {
    const boundary = "----ckpm" + Math.random().toString(16).slice(2);
    const parts: Buffer[] = [];
    for (const [k, v] of Object.entries(fields)) parts.push(Buffer.from(`--${boundary}\r\nContent-Disposition: form-data; name="${k}"\r\n\r\n${v}\r\n`));
    parts.push(Buffer.from(`--${boundary}\r\nContent-Disposition: form-data; name="file"; filename="${file.name}"\r\nContent-Type: ${file.type}\r\n\r\n`));
    parts.push(file.content, Buffer.from(`\r\n--${boundary}--\r\n`));
    return this.req("POST", "/api/assets", Buffer.concat(parts), { "content-type": `multipart/form-data; boundary=${boundary}` });
  }
}

export async function registered(app: FastifyInstance, email = "ana@example.com") {
  const c = new Client(app);
  const r = await c.post("/api/auth/register", { name: "Ana Teste", email, password: "senha-forte-123" });
  if (r.status !== 200) throw new Error(`register failed ${r.status} ${JSON.stringify(r.json)}`);
  return c;
}

export const PNG = Buffer.from("89504e470d0a1a0a0000000d49484452000000010000000108060000001f15c4890000000d4944415478da63f8cfc0f01f0005000201a7e3d4f60000000049454e44ae426082", "hex");
