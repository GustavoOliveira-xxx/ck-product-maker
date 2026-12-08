import type { Core, FileResult } from "../../core";

export class ApiError extends Error {
  constructor(public status: number, public code: string, message: string, public details: unknown = null) {
    super(message);
  }
}

let corePromise: Promise<Core> | null = null;

export function getCore(): Promise<Core> {
  if (!corePromise) {
    corePromise = import("../../core").then((m) => m.createCore()).catch((e) => {
      corePromise = null;
      throw new ApiError(0, "storage", `Não foi possível abrir o armazenamento local do navegador. Verifique se o navegador permite armazenamento (modo anônimo pode bloquear). ${e instanceof Error ? e.message : ""}`.trim());
    });
  }
  return corePromise;
}

async function request<T>(method: string, url: string, body?: unknown): Promise<T> {
  const core = await getCore();
  try {
    return (await core.handle(method, url, body === undefined ? undefined : structuredClone(body))) as T;
  } catch (e) {
    if (e instanceof ApiError) throw e;
    const err = e as { status?: number; code?: string; message?: string; details?: unknown; issues?: Array<{ path: PropertyKey[]; message: string }> };
    if (typeof err.status === "number" && err.code) throw new ApiError(err.status, err.code, err.message ?? "Erro.", err.details ?? null);
    if (Array.isArray(err.issues)) throw new ApiError(400, "bad_request", "Dados inválidos.", err.issues.map((i) => ({ path: i.path.join("."), message: i.message })));
    if ((e as Error)?.name === "QuotaExceededError") throw new ApiError(507, "quota", "O armazenamento do navegador está cheio. Exporte um backup e remova arquivos ou projetos antigos.");
    console.error(e);
    throw new ApiError(500, "internal", `Erro interno: ${(e as Error)?.message ?? String(e)}`);
  }
}

export const api = {
  get: <T>(url: string) => request<T>("GET", url),
  post: <T>(url: string, body: unknown = {}) => request<T>("POST", url, body),
  put: <T>(url: string, body: unknown) => request<T>("PUT", url, body),
  patch: <T>(url: string, body: unknown) => request<T>("PATCH", url, body),
  del: <T>(url: string, body?: unknown) => request<T>("DELETE", url, body),
  upload: async <T>(fields: Record<string, string>, file: File) => request<T>("POST", "/api/assets", { fields, file: { name: file.name, bytes: new Uint8Array(await file.arrayBuffer()) } }),
};

export function errorMessage(e: unknown): string {
  if (e instanceof ApiError) {
    const details = Array.isArray(e.details) ? (e.details as Array<{ path?: string; message?: string }>).filter((d) => d.message).map((d) => d.message).slice(0, 3) : [];
    return details.length ? `${e.message} ${details.join(" ")}` : e.message;
  }
  return e instanceof Error ? e.message : String(e);
}

export function saveFile(name: string, type: string, data: Uint8Array | Blob) {
  const blob = data instanceof Blob ? data : new Blob([data as BlobPart], { type });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = name;
  document.body.appendChild(a);
  a.click();
  setTimeout(() => {
    URL.revokeObjectURL(a.href);
    a.remove();
  }, 1000);
}

export async function download(url: string) {
  const r = await request<FileResult>("GET", url);
  if (!r || r.kind !== "file") throw new ApiError(500, "download", "Resposta inesperada ao gerar o arquivo.");
  saveFile(r.filename, r.type, r.data);
}

export const publicUrl = (path: string) => `${import.meta.env.BASE_URL}${path.replace(/^\//, "")}`;
