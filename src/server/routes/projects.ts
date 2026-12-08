import type { FastifyInstance, FastifyReply } from "fastify";
import { z } from "zod";
import { strToU8, zipSync } from "fflate";
import { projectStatuses, type ProjectRecord, type ProjectSpec } from "../../shared/schema";
import { applyTemplate, templateById } from "../../shared/templates";
import { generateAll, generateDocument, type DocContext } from "../../shared/docs/generators";
import { documents } from "../../shared/methodology";
import { lineDiff, diffStats, changedSections } from "../../shared/diff";
import { searchSpec } from "../../shared/search";
import { dimensionProgress } from "../../shared/discovery/engine";
import { phaseProgress } from "../../shared/progress";
import { auditSpec } from "../../shared/audit";
import { applyPattern, patternById } from "../../shared/patterns";
import { deliveryPrompt, deliveryTargets, type DeliveryTargetId } from "../../shared/delivery";
import { ckIdentity } from "../../shared/identity";
import { nowIso, slugify } from "../../shared/ids";
import { badRequest, conflict, notFound } from "../errors";
import { parseBody, requireUser, noStore, type SessionUser } from "../context";
import * as P from "../services/projects";
import { docAssets, getAssetContent } from "../services/assets";
import * as E from "../services/engine";
import { logActivity, recentActivity } from "../services/activity";
import { aiStatus } from "../ai/service";

const revision = z.number().int().min(1);
const mode = z.enum(["auto", "local", "ai"]).default("auto");

function checkRevision(project: ProjectRecord, base: number) {
  if (project.revision !== base) throw conflict("revision_conflict", `O projeto foi alterado em outra sessão (versão atual v${project.revision}). Recarregue antes de continuar.`, { revision: project.revision });
}

function owner(u: SessionUser) {
  return { id: u.id, name: u.name };
}

export async function docContext(app: FastifyInstance, userId: string, project: { id: string; name: string; revision: number; templateId: string; updatedAt: string }, spec: ProjectSpec): Promise<DocContext & { assets: Array<DocContext["assets"][number] & { mimeType: string }> }> {
  return { project: { id: project.id, name: project.name, revision: project.revision, templateId: project.templateId, updatedAt: project.updatedAt }, spec, assets: await docAssets(app.ctx.db, userId, spec), generatedAt: nowIso() };
}

function respond(project: ProjectRecord, extra: Record<string, unknown> = {}) {
  return { project, ...extra };
}

async function persistOutcome(app: FastifyInstance, user: SessionUser, project: ProjectRecord, out: E.EngineOutcome, baseRevision: number, reason?: string) {
  const saved = await P.saveSpec(app.ctx.db, owner(user), project.id, { spec: out.spec, baseRevision, summary: out.summary, reason });
  return respond(saved, { engine: out.engine, warning: out.warning ?? null, report: out.report ?? null });
}

export async function projectRoutes(app: FastifyInstance) {
  const deps = () => app.ctx;

  app.get("/api/dashboard", async (req) => {
    const u = requireUser(req);
    const projects = await P.listProjects(app.ctx.db, u.id);
    const byStatus = Object.fromEntries(projectStatuses.map((s) => [s, projects.filter((p) => p.status === s).length]));
    const recent = [...projects].sort((a, b) => b.lastOpenedAt.localeCompare(a.lastOpenedAt)).slice(0, 6);
    return {
      totals: { projects: projects.length, pending: projects.reduce((a, p) => a + p.pendingCount, 0), documents: projects.reduce((a, p) => a + p.documentCount, 0), avgProgress: projects.length ? Math.round(projects.reduce((a, p) => a + p.progress, 0) / projects.length) : 0 },
      byStatus,
      recent,
      attention: projects.filter((p) => p.status !== "archived" && p.pendingCount > 0).sort((a, b) => b.pendingCount - a.pendingCount).slice(0, 5),
      activity: await recentActivity(app.ctx.db, u.id, 15),
      ai: await aiStatus(deps(), u.id),
    };
  });

  app.get<{ Querystring: { status?: string; q?: string } }>("/api/projects", async (req) => {
    const u = requireUser(req);
    return { projects: await P.listProjects(app.ctx.db, u.id, { status: req.query.status, q: req.query.q?.slice(0, 100) }) };
  });

  app.post("/api/projects", async (req) => {
    const u = requireUser(req);
    const body = parseBody(z.object({ name: z.string().trim().min(2, "Dê um nome ao projeto.").max(120), description: z.string().max(2000).default(""), templateId: z.string().default("blank"), idea: z.string().max(8000).default(""), identityMode: z.enum(["own", "ck", "generated"]).default("own"), libraryIdentityId: z.string().max(60).optional() }), req.body);
    if (!templateById.has(body.templateId)) throw badRequest("Template desconhecido.");
    let spec = applyTemplate(body.templateId);
    spec.vision.name = body.name;
    if (body.description) spec.vision.context = body.description;
    spec.identity.mode = body.identityMode;
    if (body.identityMode === "ck") spec.identity = { ...ckIdentity(), characters: [], logoAssetIds: [], referenceAssetIds: [], libraryId: "", approved: false };
    if (body.libraryIdentityId) {
      const row = await app.ctx.db.get<{ identity: string }>("SELECT identity FROM identities WHERE id = ? AND owner_id = ?", [body.libraryIdentityId, u.id]);
      if (row) spec.identity = { ...JSON.parse(row.identity), libraryId: body.libraryIdentityId, approved: false };
    }
    const tmp = { id: "", templateId: body.templateId, spec } as ProjectRecord;
    spec = E.discoveryStart(tmp, body.idea).spec;
    const project = await P.createProject(app.ctx.db, owner(u), { name: body.name, description: body.description, templateId: body.templateId, spec });
    return { project };
  });

  app.get<{ Params: { id: string } }>("/api/projects/:id", async (req, reply) => {
    const u = requireUser(req);
    noStore(reply);
    const project = await P.getProject(app.ctx.db, u.id, req.params.id, true);
    return { project, phases: phaseProgress(project.spec, project.templateId), dimensions: dimensionProgress(project.spec, project.templateId) };
  });

  app.put<{ Params: { id: string } }>("/api/projects/:id/spec", { bodyLimit: 8 * 1024 * 1024 }, async (req) => {
    const u = requireUser(req);
    const body = parseBody(z.object({ spec: z.unknown(), baseRevision: revision, summary: z.string().max(300).default(""), reason: z.string().max(1000).optional() }), req.body);
    const project = await P.saveSpec(app.ctx.db, owner(u), req.params.id, body);
    return { project, phases: phaseProgress(project.spec, project.templateId) };
  });

  app.patch<{ Params: { id: string } }>("/api/projects/:id", async (req) => {
    const u = requireUser(req);
    const body = parseBody(z.object({ name: z.string().trim().min(2).max(120).optional(), description: z.string().max(2000).optional(), status: z.enum(projectStatuses).optional() }), req.body);
    return { project: await P.updateMeta(app.ctx.db, owner(u), req.params.id, body) };
  });

  app.post<{ Params: { id: string } }>("/api/projects/:id/duplicate", async (req) => {
    const u = requireUser(req);
    const body = parseBody(z.object({ name: z.string().max(120).optional() }), req.body);
    return { project: await P.duplicateProject(app.ctx.db, owner(u), req.params.id, body.name) };
  });

  app.delete<{ Params: { id: string } }>("/api/projects/:id", async (req) => {
    const u = requireUser(req);
    await P.archiveProject(app.ctx.db, u, req.params.id);
    return { ok: true };
  });

  app.get<{ Params: { id: string } }>("/api/projects/:id/versions", async (req) => {
    const u = requireUser(req);
    return { versions: await P.listVersions(app.ctx.db, u.id, req.params.id) };
  });

  app.get<{ Params: { id: string; v: string } }>("/api/projects/:id/versions/:v", async (req) => {
    const u = requireUser(req);
    return await P.getVersionSpec(app.ctx.db, u.id, req.params.id, Number(req.params.v));
  });

  app.post<{ Params: { id: string; v: string } }>("/api/projects/:id/versions/:v/restore", async (req) => {
    const u = requireUser(req);
    const body = parseBody(z.object({ reason: z.string().trim().min(3, "Informe o motivo da restauração.").max(1000) }), req.body);
    return { project: await P.restoreVersion(app.ctx.db, owner(u), req.params.id, Number(req.params.v), body.reason) };
  });

  app.get<{ Params: { id: string }; Querystring: { from: string; to: string; doc?: string } }>("/api/projects/:id/compare", async (req) => {
    const u = requireUser(req);
    const project = await P.getProject(app.ctx.db, u.id, req.params.id);
    const from = Number(req.query.from);
    const to = Number(req.query.to);
    if (!from || !to) throw badRequest("Informe as versões a comparar.");
    const a = await P.getVersionSpec(app.ctx.db, u.id, project.id, from);
    const b = await P.getVersionSpec(app.ctx.db, u.id, project.id, to);
    const sections = changedSections(a.spec as never, b.spec as never);
    const key = req.query.doc || "requirements";
    if (!documents.some((d) => d.key === key)) throw badRequest("Documento desconhecido.");
    const ca = generateDocument(key, await docContext(app, u.id, { ...project, revision: from }, a.spec)).content.replace(/\| Gerado em \| .* \|/, "");
    const cb = generateDocument(key, await docContext(app, u.id, { ...project, revision: to }, b.spec)).content.replace(/\| Gerado em \| .* \|/, "");
    const lines = lineDiff(ca, cb);
    return { from: a.version, to: b.version, sections, doc: key, lines, stats: diffStats(lines) };
  });

  app.get<{ Params: { id: string }; Querystring: { q: string } }>("/api/projects/:id/search", async (req) => {
    const u = requireUser(req);
    const project = await P.getProject(app.ctx.db, u.id, req.params.id);
    return { hits: searchSpec(project.spec, String(req.query.q ?? "")) };
  });

  app.get<{ Querystring: { q: string } }>("/api/search", async (req) => {
    const u = requireUser(req);
    const q = String(req.query.q ?? "").slice(0, 100);
    if (q.trim().length < 2) return { results: [] };
    const list = await P.listProjects(app.ctx.db, u.id);
    const results = [];
    for (const s of list.slice(0, 60)) {
      const p = await P.getProject(app.ctx.db, u.id, s.id);
      const hits = searchSpec(p.spec, q, 8);
      const nameHit = s.name.toLowerCase().includes(q.toLowerCase()) || s.description.toLowerCase().includes(q.toLowerCase());
      if (hits.length || nameHit) results.push({ project: s, hits });
    }
    return { results: results.slice(0, 30) };
  });

  app.post<{ Params: { id: string } }>("/api/projects/:id/discovery/answer", async (req) => {
    const u = requireUser(req);
    const body = parseBody(z.object({ answer: z.string().trim().min(1, "Escreva uma resposta.").max(8000), dimension: z.string().max(60).optional(), baseRevision: revision, mode }), req.body);
    const project = await P.getProject(app.ctx.db, u.id, req.params.id);
    checkRevision(project, body.baseRevision);
    const out = await E.discoveryAnswer(deps(), u.id, project, body.answer, body.dimension, body.mode);
    return persistOutcome(app, u, project, out, body.baseRevision);
  });

  app.post<{ Params: { id: string } }>("/api/projects/:id/discovery/start", async (req) => {
    const u = requireUser(req);
    const body = parseBody(z.object({ idea: z.string().max(8000).default(""), baseRevision: revision }), req.body);
    const project = await P.getProject(app.ctx.db, u.id, req.params.id);
    return persistOutcome(app, u, project, E.discoveryStart(project, body.idea), body.baseRevision);
  });

  app.post<{ Params: { id: string } }>("/api/projects/:id/discovery/skip", async (req) => {
    const u = requireUser(req);
    const body = parseBody(z.object({ baseRevision: revision }), req.body);
    const project = await P.getProject(app.ctx.db, u.id, req.params.id);
    return persistOutcome(app, u, project, E.discoverySkip(project), body.baseRevision);
  });

  app.post<{ Params: { id: string } }>("/api/projects/:id/discovery/revisit", async (req) => {
    const u = requireUser(req);
    const body = parseBody(z.object({ dimension: z.string().min(1).max(60), baseRevision: revision }), req.body);
    const project = await P.getProject(app.ctx.db, u.id, req.params.id);
    return persistOutcome(app, u, project, E.discoveryRevisit(project, body.dimension), body.baseRevision);
  });

  app.post<{ Params: { id: string } }>("/api/projects/:id/discovery/synthesize", async (req) => {
    const u = requireUser(req);
    const body = parseBody(z.object({ baseRevision: revision, mode }), req.body);
    const project = await P.getProject(app.ctx.db, u.id, req.params.id);
    checkRevision(project, body.baseRevision);
    return persistOutcome(app, u, project, await E.synthesize(deps(), u.id, project, body.mode), body.baseRevision);
  });

  app.post<{ Params: { id: string; kind: string } }>("/api/projects/:id/generate/:kind", async (req) => {
    const u = requireUser(req);
    const kinds = ["architecture", "data-model", "ux", "flows", "roadmap", "acceptance", "identity", "character"] as const;
    const kind = z.enum(kinds).safeParse(req.params.kind);
    if (!kind.success) throw notFound("Gerador desconhecido.");
    const body = parseBody(z.object({ baseRevision: revision, mode, overwrite: z.boolean().default(false), personality: z.array(z.string().max(60)).max(12).optional(), notes: z.string().max(2000).optional(), characterId: z.string().max(40).optional(), referenceNotes: z.array(z.string().max(1000)).max(20).optional(), dark: z.boolean().nullable().optional(), preferredHue: z.number().min(0).max(360).nullable().optional(), reason: z.string().max(1000).optional() }), req.body);
    const project = await P.getProject(app.ctx.db, u.id, req.params.id);
    checkRevision(project, body.baseRevision);
    const out = await E.generate(deps(), u.id, project, kind.data, body.mode, body);
    return persistOutcome(app, u, project, out, body.baseRevision, body.reason);
  });

  app.post<{ Params: { id: string } }>("/api/projects/:id/validate", async (req) => {
    const u = requireUser(req);
    const body = parseBody(z.object({ baseRevision: revision, mode }), req.body);
    const project = await P.getProject(app.ctx.db, u.id, req.params.id);
    checkRevision(project, body.baseRevision);
    return persistOutcome(app, u, project, await E.validate(deps(), u.id, project, body.mode), body.baseRevision);
  });

  app.get<{ Params: { id: string } }>("/api/projects/:id/audit", async (req) => {
    const u = requireUser(req);
    const project = await P.getProject(app.ctx.db, u.id, req.params.id);
    return auditSpec(project.spec, project.templateId);
  });

  app.post<{ Params: { id: string; pattern: string } }>("/api/projects/:id/patterns/:pattern", async (req) => {
    const u = requireUser(req);
    const body = parseBody(z.object({ baseRevision: revision }), req.body);
    const p = patternById.get(req.params.pattern);
    if (!p) throw notFound("Padrão não encontrado.");
    const project = await P.getProject(app.ctx.db, u.id, req.params.id);
    const r = applyPattern(project.spec, p.id);
    return persistOutcome(app, u, project, { spec: r.spec, engine: "local", summary: `Padrão aplicado: ${p.name}`, report: r.added }, body.baseRevision);
  });

  app.get<{ Params: { id: string } }>("/api/projects/:id/documents", async (req) => {
    const u = requireUser(req);
    const project = await P.getProject(app.ctx.db, u.id, req.params.id);
    const ctx = await docContext(app, u.id, project, project.spec);
    const docs = generateAll(ctx).map((d) => ({ key: d.key, path: d.path, title: d.title, edited: d.edited, size: d.content.length, group: documents.find((x) => x.key === d.key)?.group, description: documents.find((x) => x.key === d.key)?.description }));
    const prompts = deliveryTargets.map((t) => ({ ...t, size: deliveryPrompt(t.id, ctx).length }));
    return { documents: docs, prompts, audit: auditSpec(project.spec, project.templateId) };
  });

  app.get<{ Params: { id: string; key: string } }>("/api/projects/:id/documents/:key", async (req) => {
    const u = requireUser(req);
    const project = await P.getProject(app.ctx.db, u.id, req.params.id);
    if (!documents.some((d) => d.key === req.params.key)) throw notFound("Documento não encontrado.");
    const ctx = await docContext(app, u.id, project, project.spec);
    const doc = generateDocument(req.params.key, ctx);
    const generated = doc.edited ? generateDocument(req.params.key, ctx, false) : doc;
    return { document: doc, generated: generated.content, editedAt: project.spec.docOverrides[req.params.key]?.editedAt ?? null };
  });

  app.get<{ Params: { id: string; target: string } }>("/api/projects/:id/prompts/:target", async (req) => {
    const u = requireUser(req);
    const t = deliveryTargets.find((x) => x.id === req.params.target);
    if (!t) throw notFound("Destino desconhecido.");
    const project = await P.getProject(app.ctx.db, u.id, req.params.id);
    return { target: t, content: deliveryPrompt(t.id, await docContext(app, u.id, project, project.spec)) };
  });

  app.put<{ Params: { id: string; key: string } }>("/api/projects/:id/documents/:key", { bodyLimit: 2 * 1024 * 1024 }, async (req) => {
    const u = requireUser(req);
    const body = parseBody(z.object({ content: z.string().min(1).max(400000), baseRevision: revision, reason: z.string().max(1000).optional() }), req.body);
    const def = documents.find((d) => d.key === req.params.key);
    if (!def) throw notFound("Documento não encontrado.");
    if (def.key === "design-tokens") {
      try {
        JSON.parse(body.content);
      } catch {
        throw badRequest("design-tokens.json precisa ser um JSON válido.");
      }
    }
    const project = await P.getProject(app.ctx.db, u.id, req.params.id);
    const spec: ProjectSpec = JSON.parse(JSON.stringify(project.spec));
    spec.docOverrides[def.key] = { content: body.content, editedAt: nowIso() };
    return { project: await P.saveSpec(app.ctx.db, owner(u), project.id, { spec, baseRevision: body.baseRevision, summary: `Documento editado: ${def.title}`, reason: body.reason }) };
  });

  app.post<{ Params: { id: string; key: string } }>("/api/projects/:id/documents/:key/reset", async (req) => {
    const u = requireUser(req);
    const body = parseBody(z.object({ baseRevision: revision, reason: z.string().max(1000).optional() }), req.body);
    const def = documents.find((d) => d.key === req.params.key);
    if (!def) throw notFound("Documento não encontrado.");
    const project = await P.getProject(app.ctx.db, u.id, req.params.id);
    const spec: ProjectSpec = JSON.parse(JSON.stringify(project.spec));
    delete spec.docOverrides[def.key];
    return { project: await P.saveSpec(app.ctx.db, owner(u), project.id, { spec, baseRevision: body.baseRevision, summary: `Documento regenerado: ${def.title}`, reason: body.reason }) };
  });

  app.post<{ Params: { id: string; key: string } }>("/api/projects/:id/documents/:key/revise", async (req) => {
    const u = requireUser(req);
    const body = parseBody(z.object({ instruction: z.string().trim().min(3).max(2000) }), req.body);
    const def = documents.find((d) => d.key === req.params.key);
    if (!def || def.key === "design-tokens") throw badRequest("Este documento não pode ser revisado por IA.");
    const project = await P.getProject(app.ctx.db, u.id, req.params.id);
    const doc = generateDocument(def.key, await docContext(app, u.id, project, project.spec));
    return { proposal: await E.reviseDocument(deps(), u.id, project.id, def.title, doc.content, body.instruction) };
  });

  app.get<{ Params: { id: string }; Querystring: { format?: string; references?: string; targets?: string } }>("/api/projects/:id/export", async (req, reply) => {
    const u = requireUser(req);
    const project = await P.getProject(app.ctx.db, u.id, req.params.id);
    const format = req.query.format ?? "zip";
    const ctx = await docContext(app, u.id, project, project.spec);
    const base = slugify(project.name) || "projeto";
    const docs = generateAll(ctx);
    const targetIds = (req.query.targets ? req.query.targets.split(",") : project.spec.delivery.targets).filter((t): t is DeliveryTargetId => deliveryTargets.some((d) => d.id === t));
    const includeRefs = req.query.references ? req.query.references === "1" : project.spec.delivery.includeReferences;
    await logActivity(app.ctx.db, u.id, project.id, "project.exported", `${project.name}: pacote exportado (${format.toUpperCase()}).`);
    if (format === "json") {
      return sendFile(reply, `${base}-especificacao.json`, "application/json; charset=utf-8", Buffer.from(JSON.stringify({ format: "ck-product-maker/spec", version: 1, exportedAt: nowIso(), project: { id: project.id, name: project.name, description: project.description, templateId: project.templateId, revision: project.revision, status: project.status }, spec: project.spec, assets: ctx.assets.map(({ id, name, kind, label, notes, path }) => ({ id, name, kind, label, notes, path })) }, null, 2)));
    }
    if (format === "md") {
      const body = docs.filter((d) => d.path.endsWith(".md")).map((d) => `> Arquivo: ${d.path}\n\n${d.content}`).join("\n\n---\n\n");
      return sendFile(reply, `${base}-especificacao.md`, "text/markdown; charset=utf-8", Buffer.from(body));
    }
    if (format !== "zip") throw badRequest("Formato desconhecido. Use zip, json ou md.");
    const files: Record<string, Uint8Array> = {};
    for (const d of docs) files[`${base}/${d.path}`] = strToU8(d.content);
    for (const t of targetIds) {
      const def = deliveryTargets.find((x) => x.id === t)!;
      files[`${base}/${def.file}`] = strToU8(deliveryPrompt(t, ctx));
    }
    files[`${base}/project/spec.json`] = strToU8(JSON.stringify(project.spec, null, 2));
    if (includeRefs) {
      for (const a of ctx.assets) {
        const c = await getAssetContent(app.ctx.db, u.id, a.id).catch(() => null);
        if (c) files[`${base}/${a.path}`] = new Uint8Array(c.content);
      }
    }
    const zip = zipSync(files, { level: 6, mtime: new Date() });
    return sendFile(reply, `${base}-ck-product-maker.zip`, "application/zip", Buffer.from(zip));
  });
}

function sendFile(reply: FastifyReply, filename: string, type: string, content: Buffer) {
  reply.header("content-type", type);
  reply.header("content-disposition", `attachment; filename="${filename.replace(/[^a-zA-Z0-9._-]/g, "_")}"`);
  reply.header("cache-control", "no-store");
  return reply.send(content);
}
