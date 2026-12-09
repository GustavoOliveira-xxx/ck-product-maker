import { z } from "../../shared/zod-locale";
import { badRequest } from "../errors";
import { parseBody, type AppContext } from "../context";
import type { Router } from "../router";
import { assetKinds, createAsset, deleteAsset, listAssets, updateAsset, type AssetKind } from "../services/assets";
import { getProject } from "../services/projects";
import { logActivity } from "../services/activity";

export interface UploadBody {
  fields: Record<string, string>;
  file: { name: string; bytes: Uint8Array };
}

export function assetRoutes(app: Router, ctx: AppContext) {
  app.get("/api/assets", async (req) => {
    return { assets: await listAssets(ctx.db, { projectId: req.query.projectId, kind: req.query.kind, library: req.query.library === "1" }) };
  });

  app.post("/api/assets", async (req) => {
    const body = req.body as UploadBody | undefined;
    if (!body?.file) throw badRequest("Nenhum arquivo enviado.");
    const fields = body.fields ?? {};
    const kind = (assetKinds as readonly string[]).includes(fields.kind) ? (fields.kind as AssetKind) : "reference";
    const projectId = fields.projectId || null;
    if (projectId) await getProject(ctx.db, projectId);
    const asset = await createAsset(ctx.db, { projectId, kind, name: body.file.name, content: body.file.bytes, label: fields.label ?? "", notes: fields.notes ?? "", maxBytes: ctx.config.maxUploadBytes });
    await logActivity(ctx.db, projectId, "asset.uploaded", `Arquivo enviado: ${asset.label || asset.name}.`);
    return { asset };
  });

  app.patch("/api/assets/:id", async (req) => {
    const body = parseBody(z.object({ label: z.string().max(200).optional(), notes: z.string().max(20000).optional(), kind: z.enum(assetKinds).optional() }), req.body);
    return { asset: await updateAsset(ctx.db, req.params.id, body) };
  });

  app.delete("/api/assets/:id", async (req) => {
    await deleteAsset(ctx.db, req.params.id);
    return { ok: true };
  });
}
