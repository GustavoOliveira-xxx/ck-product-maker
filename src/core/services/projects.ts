import type { LocalDb } from "../db";
import type { ProjectRecord, ProjectSpec, ProjectStatus, ProjectSummary, VersionSummary } from "../../shared/schema";
import { parseSpec, projectStatuses } from "../../shared/schema";
import { nowIso, uid } from "../../shared/ids";
import { changedSections } from "../../shared/diff";
import { currentPhase, deriveStatus, overallProgress, pendingCount, phaseProgress } from "../../shared/progress";
import { findApprovalViolations } from "../../shared/protection";
import { documents } from "../../shared/methodology";
import { conflict, notFound } from "../errors";
import { logActivity } from "./activity";

export interface ProjectRow extends ProjectSummary {
  spec: ProjectSpec;
  deletedAt: string | null;
}

export interface VersionRow extends VersionSummary {
  spec: ProjectSpec;
}

const projects = (db: LocalDb) => db.table<ProjectRow>("projects");
const versions = (db: LocalDb) => db.table<VersionRow>("versions");

function toSummary(r: ProjectRow): ProjectSummary {
  return {
    id: r.id,
    name: r.name,
    description: r.description,
    templateId: r.templateId,
    status: r.status,
    phase: r.phase,
    progress: r.progress,
    revision: r.revision,
    createdAt: r.createdAt,
    updatedAt: r.updatedAt,
    lastOpenedAt: r.lastOpenedAt,
    pendingCount: r.pendingCount,
    documentCount: r.documentCount,
  };
}

function versionSummary(r: VersionRow): VersionSummary {
  return { id: r.id, projectId: r.projectId, version: r.version, summary: r.summary, sections: r.sections, reason: r.reason, author: r.author, createdAt: r.createdAt };
}

export function deriveMeta(spec: ProjectSpec, templateId: string, currentStatus?: string, requested?: ProjectStatus) {
  const phases = phaseProgress(spec, templateId);
  const keep = requested ?? (currentStatus === "archived" || currentStatus === "completed" ? (currentStatus as ProjectStatus) : undefined);
  const docCount = documents.filter((d) => {
    if (!d.phase) return d.group === "identity" ? spec.identity.primary.length > 0 : d.group === "ai-agents" ? spec.roadmap.epics.length > 0 : true;
    return (phases.find((p) => p.id === d.phase)?.value ?? 0) > 0;
  }).length;
  return {
    progress: overallProgress(spec, templateId),
    phase: currentPhase(spec, templateId),
    status: deriveStatus(spec, templateId, keep),
    pending: pendingCount(spec),
    documents: docCount,
  };
}

export async function listProjects(db: LocalDb, opts: { status?: string; q?: string } = {}): Promise<ProjectSummary[]> {
  const q = opts.q?.toLowerCase();
  const status = opts.status && (projectStatuses as readonly string[]).includes(opts.status) ? opts.status : undefined;
  const rows = (await projects(db).all()).filter((r) => !r.deletedAt && (!status || r.status === status) && (!q || r.name.toLowerCase().includes(q) || r.description.toLowerCase().includes(q)));
  return rows.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)).map(toSummary);
}

async function loadRow(db: LocalDb, id: string): Promise<ProjectRow> {
  const row = await projects(db).get(id);
  if (!row || row.deletedAt) throw notFound("Projeto não encontrado.");
  return row;
}

export async function getProject(db: LocalDb, id: string, touch = false): Promise<ProjectRecord> {
  const row = await loadRow(db, id);
  if (touch) {
    row.lastOpenedAt = nowIso();
    await projects(db).put(row);
  }
  return { ...toSummary(row), spec: parseSpec(structuredClone(row.spec)) };
}

async function insertVersion(db: LocalDb, projectId: string, version: number, spec: ProjectSpec, summary: string, sections: string[], reason: string, author: string) {
  await versions(db).put({ id: uid("ver"), projectId, version, summary: summary.slice(0, 500), sections, reason: reason.slice(0, 1000), author, spec, createdAt: nowIso() });
}

export async function createProject(db: LocalDb, author: string, input: { name: string; description: string; templateId: string; spec: ProjectSpec }): Promise<ProjectRecord> {
  return db.exclusive(async () => {
    const id = uid("prj");
    const now = nowIso();
    const spec = parseSpec(input.spec);
    const meta = deriveMeta(spec, input.templateId);
    await projects(db).put({ id, name: input.name, description: input.description, templateId: input.templateId, status: meta.status, phase: meta.phase, progress: meta.progress, revision: 1, spec, pendingCount: meta.pending, documentCount: meta.documents, createdAt: now, updatedAt: now, lastOpenedAt: now, deletedAt: null });
    await insertVersion(db, id, 1, spec, "Projeto criado", Object.keys(spec), "", author);
    await logActivity(db, id, "project.created", `Projeto "${input.name}" criado.`);
    return getProject(db, id);
  });
}

export interface SaveInput {
  spec: unknown;
  baseRevision: number;
  summary: string;
  reason?: string;
  status?: ProjectStatus;
}

export async function saveSpec(db: LocalDb, author: string, id: string, input: SaveInput): Promise<ProjectRecord> {
  return db.exclusive(async () => {
    const row = await loadRow(db, id);
    const current = { ...toSummary(row), spec: parseSpec(structuredClone(row.spec)) };
    if (current.revision !== input.baseRevision) throw conflict("revision_conflict", `O projeto foi alterado em outra aba (versão atual v${current.revision}). Recarregue antes de salvar.`, { revision: current.revision });
    const next = parseSpec(input.spec);
    const violations = findApprovalViolations(current.spec, next);
    if (violations.length && !input.reason?.trim()) throw conflict("approval_reason_required", "Esta alteração modifica informações aprovadas. Informe o motivo para registrar no histórico.", { violations });
    const sections = changedSections(current.spec as unknown as Record<string, unknown>, next as unknown as Record<string, unknown>);
    if (!sections.length && !input.status) return current;
    const revision = current.revision + 1;
    const meta = deriveMeta(next, current.templateId, current.status, input.status);
    const now = nowIso();
    await projects(db).put({ ...row, spec: next, revision, status: meta.status, phase: meta.phase, progress: meta.progress, pendingCount: meta.pending, documentCount: meta.documents, updatedAt: now });
    const reason = violations.length ? `${input.reason?.trim()} (itens aprovados alterados: ${violations.map((v) => v.id).join(", ")})` : input.reason?.trim() ?? "";
    await insertVersion(db, id, revision, next, input.summary || "Alteração na especificação", sections, reason, author);
    await logActivity(db, id, "project.updated", `${current.name}: ${input.summary || "especificação atualizada"} (v${revision}).`);
    return getProject(db, id);
  });
}

export async function updateMeta(db: LocalDb, id: string, patch: { name?: string; description?: string; status?: ProjectStatus }): Promise<ProjectRecord> {
  return db.exclusive(async () => {
    const row = await loadRow(db, id);
    const spec = parseSpec(structuredClone(row.spec));
    const name = patch.name?.trim() || row.name;
    const description = patch.description ?? row.description;
    const meta = deriveMeta(spec, row.templateId, row.status, patch.status);
    if (patch.status === "completed" && meta.status !== "completed") throw conflict("critical_pending", "O projeto não pode ser concluído enquanto houver pendências críticas no relatório de validação.");
    const status = patch.status === "specifying" ? deriveMeta(spec, row.templateId).status : meta.status;
    await projects(db).put({ ...row, name, description, status, updatedAt: nowIso() });
    await logActivity(db, id, "project.meta", `Projeto "${name}" atualizado.`);
    return getProject(db, id);
  });
}

export async function duplicateProject(db: LocalDb, author: string, id: string, name?: string): Promise<ProjectRecord> {
  const src = await getProject(db, id);
  const spec = structuredClone(src.spec);
  spec.discovery.messages = [];
  spec.docOverrides = {};
  spec.validation = parseSpec({}).validation;
  return createProject(db, author, { name: name?.trim() || `${src.name} (cópia)`, description: src.description, templateId: src.templateId, spec });
}

export async function archiveProject(db: LocalDb, id: string): Promise<void> {
  await db.exclusive(async () => {
    const row = await loadRow(db, id);
    await projects(db).put({ ...row, deletedAt: nowIso(), updatedAt: nowIso() });
    await logActivity(db, id, "project.deleted", "Projeto removido da lista.");
  });
}

export async function listVersions(db: LocalDb, id: string): Promise<VersionSummary[]> {
  await loadRow(db, id);
  const rows = await versions(db).where("projectId", id);
  return rows.sort((a, b) => b.version - a.version).map(versionSummary);
}

export async function getVersionSpec(db: LocalDb, id: string, version: number): Promise<{ version: VersionSummary; spec: ProjectSpec }> {
  await loadRow(db, id);
  const r = (await versions(db).where("projectId", id)).find((v) => v.version === version);
  if (!r) throw notFound("Versão não encontrada.");
  return { version: versionSummary(r), spec: parseSpec(structuredClone(r.spec)) };
}

export async function restoreVersion(db: LocalDb, author: string, id: string, version: number, reason: string): Promise<ProjectRecord> {
  const current = await getProject(db, id);
  const { spec } = await getVersionSpec(db, id, version);
  return saveSpec(db, author, id, { spec, baseRevision: current.revision, summary: `Restaurada a versão v${version}`, reason: reason || `Restauração da versão v${version}` });
}
