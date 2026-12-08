import { notFound } from "./errors";

export interface Req<P = Record<string, string>, Q = Record<string, string | undefined>> {
  params: P;
  query: Q;
  body: unknown;
}

type Handler = (req: Req<any, any>) => Promise<unknown> | unknown;

interface Route {
  method: string;
  parts: string[];
  handler: Handler;
}

export class Router {
  private routes: Route[] = [];

  private add(method: string, path: string, handler: Handler) {
    this.routes.push({ method, parts: path.split("/").filter(Boolean), handler });
  }

  get<P = Record<string, string>, Q = Record<string, string | undefined>>(path: string, handler: (req: Req<P, Q>) => unknown) {
    this.add("GET", path, handler);
  }

  post<P = Record<string, string>>(path: string, handler: (req: Req<P>) => unknown) {
    this.add("POST", path, handler);
  }

  put<P = Record<string, string>>(path: string, handler: (req: Req<P>) => unknown) {
    this.add("PUT", path, handler);
  }

  patch<P = Record<string, string>>(path: string, handler: (req: Req<P>) => unknown) {
    this.add("PATCH", path, handler);
  }

  delete<P = Record<string, string>>(path: string, handler: (req: Req<P>) => unknown) {
    this.add("DELETE", path, handler);
  }

  async handle(method: string, url: string, body: unknown): Promise<unknown> {
    const u = new URL(url, "http://local");
    const segs = u.pathname.split("/").filter(Boolean).map((s) => decodeURIComponent(s));
    const query: Record<string, string> = {};
    u.searchParams.forEach((v, k) => (query[k] = v));
    for (const r of this.routes) {
      if (r.method !== method || r.parts.length !== segs.length) continue;
      const params: Record<string, string> = {};
      let ok = true;
      for (let i = 0; i < r.parts.length; i++) {
        const p = r.parts[i];
        if (p.startsWith(":")) params[p.slice(1)] = segs[i];
        else if (p !== segs[i]) {
          ok = false;
          break;
        }
      }
      if (ok) return r.handler({ params, query, body });
    }
    throw notFound("Rota não encontrada.");
  }
}
