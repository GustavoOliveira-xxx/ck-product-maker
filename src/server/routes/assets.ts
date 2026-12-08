import type { FastifyInstance } from "fastify";
import { z } from "zod";
import { badRequest } from "../errors";
import { parseBody, requireUser } from "../context";
import { assetKinds, createAsset, deleteAsset, getAssetContent, listAssets, updateAsset, type AssetKind } from "../services/assets";
import { getProject } from "../services/projects";
import { logActivity } from "../services/activity";

export async function assetRoutes(app: FastifyInstance) {
  app.get<{ Querystring: { projectId?: string; kind?: string; library?: string } }>("/api/assets", async (req) => {
    const u = requireUser(req);
    return { assets: await listAssets(app.ctx.db, u.id, { projectId: req.query.projectId, kind: req.query.kind, library: req.query.library === "1" }) };
  });

  app.post("/api/assets", async (req) => {
    const u = requireUser(req);
    if (!req.isMultipart()) throw badRequest("Envie o arquivo como multipart/form-data.");
    const fields: Record<string, string> = {};
    let file: { buffer: Buffer; filename: string; mimetype: string } | null = null;
    for await (const part of req.parts({ limits: { fileSize: Math.max(app.ctx.config.maxUploadBytes, 60 * 1024 * 1024), files: 1, fields: 10 } })) {
      if (part.type === "file") {
        const buffer = await part.toBuffer();
        if (part.file.truncated) throw badRequest("Arquivo acima do limite permitido.");
        file = { buffer, filename: part.filename, mimetype: part.mimetype };
      } else fields[part.fieldname] = String(part.value ?? "");
    }
    if (!file) throw badRequest("Nenhum arquivo enviado.");
    const kind = (assetKinds as readonly string[]).includes(fields.kind) ? (fields.kind as AssetKind) : "reference";
    const projectId = fields.projectId || null;
    if (projectId) await getProject(app.ctx.db, u.id, projectId);
    const asset = await createAsset(app.ctx.db, u.id, { projectId, kind, name: file.filename, content: file.buffer, label: fields.label ?? "", notes: fields.notes ?? "", declaredMime: file.mimetype, maxBytes: app.ctx.config.maxUploadBytes });
    await logActivity(app.ctx.db, u.id, projectId, "asset.uploaded", `Arquivo enviado: ${asset.label || asset.name}.`);
    return { asset };
  });

  app.get<{ Params: { id: string }; Querystring: { download?: string } }>("/api/assets/:id/file", async (req, reply) => {
    const u = requireUser(req);
    const { meta, content, hash } = await getAssetContent(app.ctx.db, u.id, req.params.id);
    if (req.headers["if-none-match"] === `"${hash}"`) return reply.code(304).send();
    reply.header("content-type", meta.mimeType);
    reply.header("etag", `"${hash}"`);
    reply.header("cache-control", "private, max-age=3600");
    reply.header("x-content-type-options", "nosniff");
    if (meta.mimeType === "image/svg+xml") reply.header("content-security-policy", "default-src 'none'; style-src 'unsafe-inline'; sandbox");
    reply.header("content-disposition", `${req.query.download === "1" ? "attachment" : "inline"}; filename="${meta.name}"`);
    return reply.send(content);
  });

  app.patch<{ Params: { id: string } }>("/api/assets/:id", async (req) => {
    const u = requireUser(req);
    const body = parseBody(z.object({ label: z.string().max(200).optional(), notes: z.string().max(2000).optional(), kind: z.enum(assetKinds).optional() }), req.body);
    return { asset: await updateAsset(app.ctx.db, u.id, req.params.id, body) };
  });

  app.delete<{ Params: { id: string } }>("/api/assets/:id", async (req) => {
    const u = requireUser(req);
    await deleteAsset(app.ctx.db, u.id, req.params.id);
    return { ok: true };
  });
}
