import type { Db } from "../db/driver";
import type { ProjectRecord, ProjectSpec, ProjectStatus, ProjectSummary, VersionSummary } from "../../shared/schema";
import { parseSpec, projectStatuses } from "../../shared/schema";
import { nowIso, uid } from "../../shared/ids";
import { changedSections } from "../../shared/diff";
import { currentPhase, deriveStatus, overallProgress, pendingCount, phaseProgress } from "../../shared/progress";
import { findApprovalViolations } from "../../shared/protection";
import { documents } from "../../shared/methodology";
import { conflict, notFound } from "../errors";
import { logActivity } from "./activity";

interface Row {
  id: string;
  owner_id: string;
  name: string;
  description: string;
  template_id: string;
  status: string;
  phase: string;
  progress: number;
  revision: number;
  spec: string;
  pending_count: number;
  document_count: number;
  created_at: string;
  updated_at: string;
  last_opened_at: string;
}

const summaryCols = "id, owner_id, name, description, template_id, status, phase, progress, revision, pending_count, document_count, created_at, updated_at, last_opened_at";

function toSummary(r: Omit<Row, "spec">): ProjectSummary {
  return {
    id: r.id,
    name: r.name,
    description: r.description,
    templateId: r.template_id,
    status: r.status as ProjectStatus,
    phase: r.phase as ProjectSummary["phase"],
    progress: Number(r.progress),
    revision: Number(r.revision),
    createdAt: r.created_at,
    updatedAt: r.updated_at,
    lastOpenedAt: r.last_opened_at,
    pendingCount: Number(r.pending_count),
    documentCount: Number(r.document_count),
  };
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

export async function listProjects(db: Db, ownerId: string, opts: { status?: string; q?: string } = {}): Promise<ProjectSummary[]> {
  const params: Array<string> = [ownerId];
  let where = "owner_id = ? AND deleted_at IS NULL";
  if (opts.status && (projectStatuses as readonly string[]).includes(opts.status)) {
    where += " AND status = ?";
    params.push(opts.status);
  }
  if (opts.q) {
    where += " AND (LOWER(name) LIKE ? OR LOWER(description) LIKE ?)";
    params.push(`%${opts.q.toLowerCase()}%`, `%${opts.q.toLowerCase()}%`);
  }
  const rows = await db.all<Omit<Row, "spec">>(`SELECT ${summaryCols} FROM projects WHERE ${where} ORDER BY updated_at DESC`, params);
  return rows.map(toSummary);
}

export async function getProject(db: Db, ownerId: string, id: string, touch = false): Promise<ProjectRecord> {
  const row = await db.get<Row>("SELECT * FROM projects WHERE id = ? AND owner_id = ? AND deleted_at IS NULL", [id, ownerId]);
  if (!row) throw notFound("Projeto não encontrado.");
  if (touch) {
    const now = nowIso();
    await db.run("UPDATE projects SET last_opened_at = ? WHERE id = ?", [now, id]);
    row.last_opened_at = now;
  }
  return { ...toSummary(row), spec: parseSpec(JSON.parse(row.spec)) };
}

async function insertVersion(db: Db, projectId: string, version: number, spec: ProjectSpec, summary: string, sections: string[], reason: string, author: { id: string; name: string }) {
  await db.run("INSERT INTO project_versions (id, project_id, version, summary, sections, reason, author_id, author_name, spec, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)", [uid("ver"), projectId, version, summary.slice(0, 500), JSON.stringify(sections), reason.slice(0, 1000), author.id, author.name, JSON.stringify(spec), nowIso()]);
}

export async function createProject(db: Db, owner: { id: string; name: string }, input: { name: string; description: string; templateId: string; spec: ProjectSpec }): Promise<ProjectRecord> {
  const id = uid("prj");
  const now = nowIso();
  const spec = parseSpec(input.spec);
  const meta = deriveMeta(spec, input.templateId);
  await db.tx(async (t) => {
    await t.run(`INSERT INTO projects (id, owner_id, name, description, template_id, status, phase, progress, revision, spec, pending_count, document_count, created_at, updated_at, last_opened_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?, ?, ?, ?, ?)`, [id, owner.id, input.name, input.description, input.templateId, meta.status, meta.phase, meta.progress, JSON.stringify(spec), meta.pending, meta.documents, now, now, now]);
    await insertVersion(t, id, 1, spec, "Projeto criado", Object.keys(spec), "", owner);
    await logActivity(t, owner.id, id, "project.created", `Projeto "${input.name}" criado.`);
  });
  return getProject(db, owner.id, id);
}

export interface SaveInput {
  spec: unknown;
  baseRevision: number;
  summary: string;
  reason?: string;
  status?: ProjectStatus;
}

export async function saveSpec(db: Db, owner: { id: string; name: string }, id: string, input: SaveInput): Promise<ProjectRecord> {
  return db.tx(async (t) => {
    const current = await getProject(t, owner.id, id);
    if (current.revision !== input.baseRevision) throw conflict("revision_conflict", `O projeto foi alterado em outra sessão (versão atual v${current.revision}). Recarregue antes de salvar.`, { revision: current.revision });
    const next = parseSpec(input.spec);
    const violations = findApprovalViolations(current.spec, next);
    if (violations.length && !input.reason?.trim()) throw conflict("approval_reason_required", "Esta alteração modifica informações aprovadas. Informe o motivo para registrar no histórico.", { violations });
    const sections = changedSections(current.spec as unknown as Record<string, unknown>, next as unknown as Record<string, unknown>);
    if (!sections.length && !input.status) return current;
    const revision = current.revision + 1;
    const meta = deriveMeta(next, current.templateId, current.status, input.status);
    const now = nowIso();
    await t.run("UPDATE projects SET spec = ?, revision = ?, status = ?, phase = ?, progress = ?, pending_count = ?, document_count = ?, updated_at = ?, name = ? WHERE id = ? AND owner_id = ?", [JSON.stringify(next), revision, meta.status, meta.phase, meta.progress, meta.pending, meta.documents, now, current.name, id, owner.id]);
    const reason = violations.length ? `${input.reason?.trim()} (itens aprovados alterados: ${violations.map((v) => v.id).join(", ")})` : input.reason?.trim() ?? "";
    await insertVersion(t, id, revision, next, input.summary || "Alteração na especificação", sections, reason, owner);
    await logActivity(t, owner.id, id, "project.updated", `${current.name}: ${input.summary || "especificação atualizada"} (v${revision}).`);
    return getProject(t, owner.id, id);
  });
}

export async function updateMeta(db: Db, owner: { id: string; name: string }, id: string, patch: { name?: string; description?: string; status?: ProjectStatus }): Promise<ProjectRecord> {
  const current = await getProject(db, owner.id, id);
  const name = patch.name?.trim() || current.name;
  const description = patch.description ?? current.description;
  const meta = deriveMeta(current.spec, current.templateId, current.status, patch.status);
  if (patch.status === "completed" && meta.status !== "completed") throw conflict("critical_pending", "O projeto não pode ser concluído enquanto houver pendências críticas no relatório de validação.");
  const status = patch.status === "specifying" ? deriveMeta(current.spec, current.templateId).status : meta.status;
  await db.run("UPDATE projects SET name = ?, description = ?, status = ?, updated_at = ? WHERE id = ? AND owner_id = ?", [name, description, status, nowIso(), id, owner.id]);
  await logActivity(db, owner.id, id, "project.meta", `Projeto "${name}" atualizado.`);
  return getProject(db, owner.id, id);
}

export async function duplicateProject(db: Db, owner: { id: string; name: string }, id: string, name?: string): Promise<ProjectRecord> {
  const src = await getProject(db, owner.id, id);
  const spec = JSON.parse(JSON.stringify(src.spec)) as ProjectSpec;
  spec.discovery.messages = [];
  spec.docOverrides = {};
  spec.validation = parseSpec({}).validation;
  return createProject(db, owner, { name: name?.trim() || `${src.name} (cópia)`, description: src.description, templateId: src.templateId, spec });
}

export async function archiveProject(db: Db, owner: { id: string }, id: string): Promise<void> {
  await getProject(db, owner.id, id);
  await db.run("UPDATE projects SET deleted_at = ?, updated_at = ? WHERE id = ? AND owner_id = ?", [nowIso(), nowIso(), id, owner.id]);
  await logActivity(db, owner.id, id, "project.deleted", "Projeto removido da lista.");
}

export async function listVersions(db: Db, ownerId: string, id: string): Promise<VersionSummary[]> {
  await getProject(db, ownerId, id);
  const rows = await db.all<{ id: string; project_id: string; version: number; summary: string; sections: string; reason: string; author_name: string; created_at: string }>("SELECT id, project_id, version, summary, sections, reason, author_name, created_at FROM project_versions WHERE project_id = ? ORDER BY version DESC", [id]);
  return rows.map((r) => ({ id: r.id, projectId: r.project_id, version: Number(r.version), summary: r.summary, sections: JSON.parse(r.sections), reason: r.reason, author: r.author_name, createdAt: r.created_at }));
}

export async function getVersionSpec(db: Db, ownerId: string, id: string, version: number): Promise<{ version: VersionSummary; spec: ProjectSpec }> {
  await getProject(db, ownerId, id);
  const r = await db.get<{ id: string; project_id: string; version: number; summary: string; sections: string; reason: string; author_name: string; created_at: string; spec: string }>("SELECT * FROM project_versions WHERE project_id = ? AND version = ?", [id, version]);
  if (!r) throw notFound("Versão não encontrada.");
  return { version: { id: r.id, projectId: r.project_id, version: Number(r.version), summary: r.summary, sections: JSON.parse(r.sections), reason: r.reason, author: r.author_name, createdAt: r.created_at }, spec: parseSpec(JSON.parse(r.spec)) };
}

export async function restoreVersion(db: Db, owner: { id: string; name: string }, id: string, version: number, reason: string): Promise<ProjectRecord> {
  const current = await getProject(db, owner.id, id);
  const { spec } = await getVersionSpec(db, owner.id, id, version);
  return saveSpec(db, owner, id, { spec, baseRevision: current.revision, summary: `Restaurada a versão v${version}`, reason: reason || `Restauração da versão v${version}` });
}
