import { z } from "../../shared/zod-locale";
import { strToU8, zipSync } from "fflate";
import { profileSchema, projectStatuses, type ProjectRecord, type ProjectSpec } from "../../shared/schema";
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
import { identitySchema } from "../../shared/schema";
import { ckIdentity } from "../../shared/identity";
import { nowIso, slugify } from "../../shared/ids";
import { badRequest, conflict, notFound } from "../errors";
import { fileResult, parseBody, type AppContext } from "../context";
import type { Router } from "../router";
import * as P from "../services/projects";
import { docAssets, getAssetContent } from "../services/assets";
import * as E from "../services/engine";
import { logActivity, recentActivity } from "../services/activity";
import { aiStatus } from "../ai/service";

const revision = z.number().int().min(1);
const mode = z.enum(["auto", "local", "ai"]).default("auto");

function checkRevision(project: ProjectRecord, base: number) {
  if (project.revision !== base) throw conflict("revision_conflict", `O projeto foi alterado em outra aba (versão atual v${project.revision}). Recarregue antes de continuar.`, { revision: project.revision });
}

export async function docContext(ctx: AppContext, project: { id: string; name: string; revision: number; templateId: string; updatedAt: string }, spec: ProjectSpec): Promise<DocContext & { assets: Array<DocContext["assets"][number] & { mimeType: string }> }> {
  return { project: { id: project.id, name: project.name, revision: project.revision, templateId: project.templateId, updatedAt: project.updatedAt }, spec, assets: await docAssets(ctx.db, spec), generatedAt: nowIso() };
}

function respond(project: ProjectRecord, extra: Record<string, unknown> = {}) {
  return { project, ...extra };
}

async function persistOutcome(ctx: AppContext, project: ProjectRecord, out: E.EngineOutcome, baseRevision: number, reason?: string) {
  const saved = await P.saveSpec(ctx.db, ctx.user().name, project.id, { spec: out.spec, baseRevision, summary: out.summary, reason });
  return respond(saved, { engine: out.engine, warning: out.warning ?? null, report: out.report ?? null });
}

export function projectRoutes(app: Router, ctx: AppContext) {
  const deps = () => ctx;

  app.get("/api/dashboard", async (req) => {
    const projects = await P.listProjects(ctx.db);
    const byStatus = Object.fromEntries(projectStatuses.map((s) => [s, projects.filter((p) => p.status === s).length]));
    const recent = [...projects].sort((a, b) => b.lastOpenedAt.localeCompare(a.lastOpenedAt)).slice(0, 6);
    return {
      totals: { projects: projects.length, pending: projects.reduce((a, p) => a + p.pendingCount, 0), documents: projects.reduce((a, p) => a + p.documentCount, 0), avgProgress: projects.length ? Math.round(projects.reduce((a, p) => a + p.progress, 0) / projects.length) : 0 },
      byStatus,
      recent,
      attention: projects.filter((p) => p.status !== "archived" && p.pendingCount > 0).sort((a, b) => b.pendingCount - a.pendingCount).slice(0, 5),
      activity: await recentActivity(ctx.db, 15),
      ai: await aiStatus(deps()),
    };
  });

  app.get("/api/projects", async (req) => {
    return { projects: await P.listProjects(ctx.db, { status: req.query.status, q: req.query.q?.slice(0, 100) }) };
  });

  app.post("/api/projects", async (req) => {
    const body = parseBody(z.object({ name: z.string().trim().min(2, "Dê um nome ao projeto.").max(120), description: z.string().max(20000).default(""), templateId: z.string().default("blank"), idea: z.string().max(100000).default(""), identityMode: z.enum(["own", "ck", "generated"]).default("own"), libraryIdentityId: z.string().max(60).optional(), profile: profileSchema.partial().optional() }), req.body);
    if (!templateById.has(body.templateId)) throw badRequest("Template desconhecido.");
    let spec = applyTemplate(body.templateId);
    spec.vision.name = body.name;
    if (body.description) spec.vision.context = body.description;
    spec.identity.mode = body.identityMode;
    if (body.profile) spec.profile = profileSchema.parse(body.profile);
    if (body.identityMode === "ck") spec.identity = { ...ckIdentity(), characters: [], logoAssetIds: [], referenceAssetIds: [], libraryId: "", approved: false };
    if (body.libraryIdentityId) {
      const row = await ctx.db.table<{ identity: unknown }>("identities").get(body.libraryIdentityId);
      if (row) spec.identity = { ...identitySchema.parse(row.identity), libraryId: body.libraryIdentityId, approved: false };
    }
    const tmp = { id: "", templateId: body.templateId, spec } as ProjectRecord;
    spec = E.discoveryStart(tmp, body.idea).spec;
    const project = await P.createProject(ctx.db, ctx.user().name, { name: body.name, description: body.description, templateId: body.templateId, spec });
    return { project };
  });

  app.get("/api/projects/:id", async (req) => {
    const project = await P.getProject(ctx.db, req.params.id, true);
    return { project, phases: phaseProgress(project.spec, project.templateId), dimensions: dimensionProgress(project.spec, project.templateId) };
  });

  app.put("/api/projects/:id/spec", async (req) => {
    const body = parseBody(z.object({ spec: z.unknown(), baseRevision: revision, summary: z.string().max(300).default(""), reason: z.string().max(5000).optional() }), req.body);
    const project = await P.saveSpec(ctx.db, ctx.user().name, req.params.id, body);
    return { project, phases: phaseProgress(project.spec, project.templateId) };
  });

  app.patch("/api/projects/:id", async (req) => {
    const body = parseBody(z.object({ name: z.string().trim().min(2).max(120).optional(), description: z.string().max(20000).optional(), status: z.enum(projectStatuses).optional() }), req.body);
    return { project: await P.updateMeta(ctx.db, req.params.id, body) };
  });

  app.post("/api/projects/:id/duplicate", async (req) => {
    const body = parseBody(z.object({ name: z.string().max(120).optional() }), req.body);
    return { project: await P.duplicateProject(ctx.db, ctx.user().name, req.params.id, body.name) };
  });

  app.delete("/api/projects/:id", async (req) => {
    await P.archiveProject(ctx.db, req.params.id);
    return { ok: true };
  });

  app.get("/api/projects/:id/versions", async (req) => {
    return { versions: await P.listVersions(ctx.db, req.params.id) };
  });

  app.get("/api/projects/:id/versions/:v", async (req) => {
    return await P.getVersionSpec(ctx.db, req.params.id, Number(req.params.v));
  });

  app.post("/api/projects/:id/versions/:v/restore", async (req) => {
    const body = parseBody(z.object({ reason: z.string().trim().min(3, "Informe o motivo da restauração.").max(5000) }), req.body);
    return { project: await P.restoreVersion(ctx.db, ctx.user().name, req.params.id, Number(req.params.v), body.reason) };
  });

  app.get("/api/projects/:id/compare", async (req) => {
    const project = await P.getProject(ctx.db, req.params.id);
    const from = Number(req.query.from);
    const to = Number(req.query.to);
    if (!from || !to) throw badRequest("Informe as versões a comparar.");
    const a = await P.getVersionSpec(ctx.db, project.id, from);
    const b = await P.getVersionSpec(ctx.db, project.id, to);
    const sections = changedSections(a.spec as never, b.spec as never);
    const key = req.query.doc || "requirements";
    if (!documents.some((d) => d.key === key)) throw badRequest("Documento desconhecido.");
    const ca = generateDocument(key, await docContext(ctx, { ...project, revision: from }, a.spec)).content.replace(/\| Gerado em \| .* \|/, "");
    const cb = generateDocument(key, await docContext(ctx, { ...project, revision: to }, b.spec)).content.replace(/\| Gerado em \| .* \|/, "");
    const lines = lineDiff(ca, cb);
    return { from: a.version, to: b.version, sections, doc: key, lines, stats: diffStats(lines) };
  });

  app.get("/api/projects/:id/search", async (req) => {
    const project = await P.getProject(ctx.db, req.params.id);
    return { hits: searchSpec(project.spec, String(req.query.q ?? "")) };
  });

  app.get("/api/search", async (req) => {
    const q = String(req.query.q ?? "").slice(0, 100);
    if (q.trim().length < 2) return { results: [] };
    const list = await P.listProjects(ctx.db);
    const results = [];
    for (const s of list.slice(0, 60)) {
      const p = await P.getProject(ctx.db, s.id);
      const hits = searchSpec(p.spec, q, 8);
      const nameHit = s.name.toLowerCase().includes(q.toLowerCase()) || s.description.toLowerCase().includes(q.toLowerCase());
      if (hits.length || nameHit) results.push({ project: s, hits });
    }
    return { results: results.slice(0, 30) };
  });

  app.post("/api/projects/:id/discovery/answer", async (req) => {
    const body = parseBody(z.object({ answer: z.string().trim().min(1, "Escreva uma resposta.").max(100000), dimension: z.string().max(60).optional(), baseRevision: revision, mode }), req.body);
    const project = await P.getProject(ctx.db, req.params.id);
    checkRevision(project, body.baseRevision);
    const out = await E.discoveryAnswer(deps(), project, body.answer, body.dimension, body.mode);
    return persistOutcome(ctx, project, out, body.baseRevision);
  });

  app.post("/api/projects/:id/discovery/start", async (req) => {
    const body = parseBody(z.object({ idea: z.string().max(100000).default(""), baseRevision: revision }), req.body);
    const project = await P.getProject(ctx.db, req.params.id);
    return persistOutcome(ctx, project, E.discoveryStart(project, body.idea), body.baseRevision);
  });

  app.post("/api/projects/:id/discovery/skip", async (req) => {
    const body = parseBody(z.object({ baseRevision: revision }), req.body);
    const project = await P.getProject(ctx.db, req.params.id);
    return persistOutcome(ctx, project, E.discoverySkip(project), body.baseRevision);
  });

  app.post("/api/projects/:id/discovery/revisit", async (req) => {
    const body = parseBody(z.object({ dimension: z.string().min(1).max(60), baseRevision: revision }), req.body);
    const project = await P.getProject(ctx.db, req.params.id);
    return persistOutcome(ctx, project, E.discoveryRevisit(project, body.dimension), body.baseRevision);
  });

  app.post("/api/projects/:id/discovery/synthesize", async (req) => {
    const body = parseBody(z.object({ baseRevision: revision, mode }), req.body);
    const project = await P.getProject(ctx.db, req.params.id);
    checkRevision(project, body.baseRevision);
    return persistOutcome(ctx, project, await E.synthesize(deps(), project, body.mode), body.baseRevision);
  });

  app.post("/api/projects/:id/generate/:kind", async (req) => {
    const kinds = ["architecture", "data-model", "ux", "flows", "roadmap", "acceptance", "identity", "character"] as const;
    const kind = z.enum(kinds).safeParse(req.params.kind);
    if (!kind.success) throw notFound("Gerador desconhecido.");
    const body = parseBody(z.object({ baseRevision: revision, mode, overwrite: z.boolean().default(false), personality: z.array(z.string().max(60)).max(12).optional(), notes: z.string().max(20000).optional(), characterId: z.string().max(40).optional(), referenceNotes: z.array(z.string().max(20000)).max(20).optional(), dark: z.boolean().nullable().optional(), preferredHue: z.number().min(0).max(360).nullable().optional(), reason: z.string().max(5000).optional() }), req.body);
    const project = await P.getProject(ctx.db, req.params.id);
    checkRevision(project, body.baseRevision);
    const out = await E.generate(deps(), project, kind.data, body.mode, body);
    return persistOutcome(ctx, project, out, body.baseRevision, body.reason);
  });

  app.post("/api/projects/:id/validate", async (req) => {
    const body = parseBody(z.object({ baseRevision: revision, mode }), req.body);
    const project = await P.getProject(ctx.db, req.params.id);
    checkRevision(project, body.baseRevision);
    return persistOutcome(ctx, project, await E.validate(deps(), project, body.mode), body.baseRevision);
  });

  app.get("/api/projects/:id/audit", async (req) => {
    const project = await P.getProject(ctx.db, req.params.id);
    return auditSpec(project.spec, project.templateId);
  });

  app.post("/api/projects/:id/patterns/:pattern", async (req) => {
    const body = parseBody(z.object({ baseRevision: revision }), req.body);
    const p = patternById.get(req.params.pattern);
    if (!p) throw notFound("Padrão não encontrado.");
    const project = await P.getProject(ctx.db, req.params.id);
    const r = applyPattern(project.spec, p.id);
    return persistOutcome(ctx, project, { spec: r.spec, engine: "local", summary: `Padrão aplicado: ${p.name}`, report: r.added }, body.baseRevision);
  });

  app.get("/api/projects/:id/documents", async (req) => {
    const project = await P.getProject(ctx.db, req.params.id);
    const dctx = await docContext(ctx, project, project.spec);
    const docs = generateAll(dctx).map((d) => ({ key: d.key, path: d.path, title: d.title, edited: d.edited, size: d.content.length, group: documents.find((x) => x.key === d.key)?.group, description: documents.find((x) => x.key === d.key)?.description }));
    const prompts = deliveryTargets.map((t) => ({ ...t, size: deliveryPrompt(t.id, dctx).length }));
    return { documents: docs, prompts, audit: auditSpec(project.spec, project.templateId) };
  });

  app.get("/api/projects/:id/documents/:key", async (req) => {
    const project = await P.getProject(ctx.db, req.params.id);
    if (!documents.some((d) => d.key === req.params.key)) throw notFound("Documento não encontrado.");
    const dctx = await docContext(ctx, project, project.spec);
    const doc = generateDocument(req.params.key, dctx);
    const generated = doc.edited ? generateDocument(req.params.key, dctx, false) : doc;
    return { document: doc, generated: generated.content, editedAt: project.spec.docOverrides[req.params.key]?.editedAt ?? null };
  });

  app.get("/api/projects/:id/prompts/:target", async (req) => {
    const t = deliveryTargets.find((x) => x.id === req.params.target);
    if (!t) throw notFound("Destino desconhecido.");
    const project = await P.getProject(ctx.db, req.params.id);
    return { target: t, content: deliveryPrompt(t.id, await docContext(ctx, project, project.spec)) };
  });

  app.put("/api/projects/:id/documents/:key", async (req) => {
    const body = parseBody(z.object({ content: z.string().min(1).max(400000), baseRevision: revision, reason: z.string().max(5000).optional() }), req.body);
    const def = documents.find((d) => d.key === req.params.key);
    if (!def) throw notFound("Documento não encontrado.");
    if (def.key === "design-tokens") {
      try {
        JSON.parse(body.content);
      } catch {
        throw badRequest("design-tokens.json precisa ser um JSON válido.");
      }
    }
    const project = await P.getProject(ctx.db, req.params.id);
    const spec: ProjectSpec = JSON.parse(JSON.stringify(project.spec));
    spec.docOverrides[def.key] = { content: body.content, editedAt: nowIso() };
    return { project: await P.saveSpec(ctx.db, ctx.user().name, project.id, { spec, baseRevision: body.baseRevision, summary: `Documento editado: ${def.title}`, reason: body.reason }) };
  });

  app.post("/api/projects/:id/documents/:key/reset", async (req) => {
    const body = parseBody(z.object({ baseRevision: revision, reason: z.string().max(5000).optional() }), req.body);
    const def = documents.find((d) => d.key === req.params.key);
    if (!def) throw notFound("Documento não encontrado.");
    const project = await P.getProject(ctx.db, req.params.id);
    const spec: ProjectSpec = JSON.parse(JSON.stringify(project.spec));
    delete spec.docOverrides[def.key];
    return { project: await P.saveSpec(ctx.db, ctx.user().name, project.id, { spec, baseRevision: body.baseRevision, summary: `Documento regenerado: ${def.title}`, reason: body.reason }) };
  });

  app.post("/api/projects/:id/documents/:key/revise", async (req) => {
    const body = parseBody(z.object({ instruction: z.string().trim().min(3).max(20000) }), req.body);
    const def = documents.find((d) => d.key === req.params.key);
    if (!def || def.key === "design-tokens") throw badRequest("Este documento não pode ser revisado por IA.");
    const project = await P.getProject(ctx.db, req.params.id);
    const doc = generateDocument(def.key, await docContext(ctx, project, project.spec));
    return { proposal: await E.reviseDocument(deps(), project.id, def.title, doc.content, body.instruction) };
  });

  app.get("/api/projects/:id/export", async (req) => {
    const project = await P.getProject(ctx.db, req.params.id);
    const format = req.query.format ?? "zip";
    const dctx = await docContext(ctx, project, project.spec);
    const base = slugify(project.name) || "projeto";
    const docs = generateAll(dctx);
    const targetIds = (req.query.targets ? req.query.targets.split(",") : project.spec.delivery.targets).filter((t): t is DeliveryTargetId => deliveryTargets.some((d) => d.id === t));
    const includeRefs = req.query.references ? req.query.references === "1" : project.spec.delivery.includeReferences;
    await logActivity(ctx.db, project.id, "project.exported", `${project.name}: pacote exportado (${format.toUpperCase()}).`);
    if (format === "json") {
      return fileResult(`${base}-especificacao.json`, "application/json; charset=utf-8", JSON.stringify({ format: "ck-product-maker/spec", version: 1, exportedAt: nowIso(), project: { id: project.id, name: project.name, description: project.description, templateId: project.templateId, revision: project.revision, status: project.status }, spec: project.spec, assets: dctx.assets.map(({ id, name, kind, label, notes, path }) => ({ id, name, kind, label, notes, path })) }, null, 2));
    }
    if (format === "md") {
      const body = docs.filter((d) => d.path.endsWith(".md")).map((d) => `> Arquivo: ${d.path}\n\n${d.content}`).join("\n\n---\n\n");
      return fileResult(`${base}-especificacao.md`, "text/markdown; charset=utf-8", body);
    }
    if (format !== "zip") throw badRequest("Formato desconhecido. Use zip, json ou md.");
    const files: Record<string, Uint8Array> = {};
    for (const d of docs) files[`${base}/${d.path}`] = strToU8(d.content);
    for (const t of targetIds) {
      const def = deliveryTargets.find((x) => x.id === t)!;
      files[`${base}/${def.file}`] = strToU8(deliveryPrompt(t, dctx));
    }
    files[`${base}/project/spec.json`] = strToU8(JSON.stringify(project.spec, null, 2));
    if (includeRefs) {
      for (const a of dctx.assets) {
        const c = await getAssetContent(ctx.db, a.id).catch(() => null);
        if (c) files[`${base}/${a.path}`] = c.content;
      }
    }
    const zip = zipSync(files, { level: 6, mtime: new Date() });
    return fileResult(`${base}-ck-product-maker.zip`, "application/zip", zip);
  });
}
