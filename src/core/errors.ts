export class HttpError extends Error {
  constructor(public status: number, public code: string, message: string, public details?: unknown) {
    super(message);
  }
}

export const badRequest = (message: string, details?: unknown) => new HttpError(400, "bad_request", message, details);
export const notFound = (message = "Recurso não encontrado.") => new HttpError(404, "not_found", message);
export const forbidden = (message = "Acesso negado.") => new HttpError(403, "forbidden", message);
export const unauthorized = (message = "Autenticação necessária.") => new HttpError(401, "unauthorized", message);
export const conflict = (code: string, message: string, details?: unknown) => new HttpError(409, code, message, details);
