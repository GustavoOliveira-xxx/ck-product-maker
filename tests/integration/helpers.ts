import { createCore, HttpError, isFile, type Core, type FileResult } from "../../src/core";

let seq = 0;

export async function makeApp(): Promise<Core> {
  return createCore({ dbName: `ckpm-test-${process.pid}-${Date.now()}-${++seq}`, maxUploadMb: 10 });
}

export class Client {
  constructor(public app: Core) {}
  async req(method: string, url: string, body?: unknown) {
    try {
      const out = await this.app.handle(method, url, body === undefined ? undefined : structuredClone(body));
      return { status: 200, json: isFile(out) ? null : (out as any), file: isFile(out) ? (out as FileResult) : null };
    } catch (e) {
      if (e instanceof HttpError) return { status: e.status, json: { error: { code: e.code, message: e.message, details: e.details ?? null } } as any, file: null };
      const z = e as { issues?: unknown[] };
      if (Array.isArray(z.issues)) return { status: 400, json: { error: { code: "bad_request", message: "Dados inválidos.", details: z.issues } } as any, file: null };
      throw e;
    }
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
  del(url: string, body?: unknown) {
    return this.req("DELETE", url, body);
  }
  async file(url: string): Promise<FileResult> {
    const r = await this.req("GET", url);
    if (!r.file) throw new Error(`esperava arquivo em ${url}: ${JSON.stringify(r.json)}`);
    return r.file;
  }
  upload(fields: Record<string, string>, file: { name: string; content: Uint8Array }) {
    return this.req("POST", "/api/assets", { fields, file: { name: file.name, bytes: file.content } });
  }
}

export async function client() {
  const app = await makeApp();
  return { app, c: new Client(app) };
}

export const PNG = Uint8Array.from(Buffer.from("89504e470d0a1a0a0000000d49484452000000010000000108060000001f15c4890000000d4944415478da63f8cfc0f01f0005000201a7e3d4f60000000049454e44ae426082", "hex"));
