import type { ProjectRecord, ProjectSpec } from "../../shared/schema";
import { answerTurn, revisitTurn, skipTurn, startDiscovery } from "../../shared/discovery/engine";
import { proposeArchitecture, proposeDataModel, proposeFlows, proposeRoadmap, proposeUx, synthesizeDiscovery } from "../../shared/engineering";
import { auditSpec } from "../../shared/audit";
import { generateIdentity } from "../../shared/identity";
import { nextCode, nowIso } from "../../shared/ids";
import { badRequest } from "../errors";
import * as A from "../ai/agents";
import { aiPreferences, describeAiError, resolveProvider, runAgent, type AiDeps, type ResolvedProvider } from "../ai/service";

export type EngineMode = "auto" | "local" | "ai";

export interface EngineOutcome {
  spec: ProjectSpec;
  engine: "local" | "ai";
  summary: string;
  warning?: string;
  report?: Record<string, unknown>;
}

async function pickProvider(deps: AiDeps, ownerId: string, mode: EngineMode, area: "discovery" | "generation"): Promise<ResolvedProvider | null> {
  if (mode === "local") return null;
  const prefs = await aiPreferences(deps.db, ownerId);
  const p = await resolveProvider(deps, ownerId);
  if (mode === "ai") {
    if (!p) throw badRequest("Nenhum provedor de IA configurado. Configure em Configurações > Inteligência artificial ou use o motor local.");
    return p;
  }
  if (!prefs.enabled || !prefs[area] || !p) return null;
  return p;
}

async function withFallback(deps: AiDeps, ownerId: string, mode: EngineMode, run: () => Promise<EngineOutcome>, local: () => EngineOutcome): Promise<EngineOutcome> {
  try {
    return await run();
  } catch (e) {
    const prefs = await aiPreferences(deps.db, ownerId);
    if (mode === "ai" || !prefs.allowLocalFallback) throw badRequest(describeAiError(e));
    const out = local();
    return { ...out, warning: `${describeAiError(e)}. O motor local foi usado no lugar.` };
  }
}

export async function discoveryAnswer(deps: AiDeps, ownerId: string, project: ProjectRecord, answer: string, dimension: string | undefined, mode: EngineMode): Promise<EngineOutcome> {
  const text = answer.trim();
  if (!text) throw badRequest("Escreva uma resposta.");
  const local = (): EngineOutcome => {
    const r = answerTurn(project.spec, project.templateId, text, dimension);
    return { spec: r.spec, engine: "local", summary: "Descoberta: resposta registrada", report: r.added };
  };
  const provider = await pickProvider(deps, ownerId, mode, "discovery");
  if (!provider) return local();
  const dim = dimension || project.spec.discovery.currentDimension;
  return withFallback(deps, ownerId, mode, async () => {
    const out = await runAgent(deps, ownerId, project.id, provider, A.discoveryTask(project.spec, project.templateId, text, dim));
    const spec = A.applyDiscoveryOutput(project.spec, project.templateId, text, dim, out);
    return { spec, engine: "ai", summary: "Descoberta: resposta registrada (IA)", report: { facts: out.facts.length, suggestions: out.suggestions.length, risks: out.risks.length, contradictions: out.contradictions.length } };
  }, () => {
    const o = local();
    o.spec.discovery.lastError = "Falha na IA; pergunta gerada pelo motor local.";
    return o;
  });
}

export function discoveryStart(project: ProjectRecord, idea: string): EngineOutcome {
  return { spec: startDiscovery(project.spec, project.templateId, idea), engine: "local", summary: "Descoberta iniciada" };
}

export function discoverySkip(project: ProjectRecord): EngineOutcome {
  return { spec: skipTurn(project.spec, project.templateId).spec, engine: "local", summary: "Descoberta: pergunta adiada" };
}

export function discoveryRevisit(project: ProjectRecord, dimension: string): EngineOutcome {
  return { spec: revisitTurn(project.spec, project.templateId, dimension).spec, engine: "local", summary: `Descoberta: revisitando ${dimension}` };
}

export async function synthesize(deps: AiDeps, ownerId: string, project: ProjectRecord, mode: EngineMode): Promise<EngineOutcome> {
  const local = (): EngineOutcome => {
    const r = synthesizeDiscovery(project.spec, project.templateId);
    return { spec: r.spec, engine: "local", summary: "Descoberta consolidada em visão e requisitos", report: r.report as unknown as Record<string, unknown> };
  };
  const provider = await pickProvider(deps, ownerId, mode, "generation");
  if (!provider) return local();
  return withFallback(deps, ownerId, mode, async () => {
    const base = synthesizeDiscovery(project.spec, project.templateId).spec;
    const out = await runAgent(deps, ownerId, project.id, provider, A.synthesisTask(base));
    const r = A.applySynthesis(base, out);
    return { spec: r.spec, engine: "ai", summary: "Descoberta consolidada em visão e requisitos (IA)", report: { added: r.added } };
  }, local);
}

export type GenerateKind = "architecture" | "data-model" | "ux" | "flows" | "roadmap" | "acceptance" | "identity" | "character";

export interface GenerateOptions {
  overwrite?: boolean;
  personality?: string[];
  notes?: string;
  characterId?: string;
  referenceNotes?: string[];
  dark?: boolean | null;
  preferredHue?: number | null;
}

export async function generate(deps: AiDeps, ownerId: string, project: ProjectRecord, kind: GenerateKind, mode: EngineMode, opts: GenerateOptions = {}): Promise<EngineOutcome> {
  const spec = project.spec;
  const t = project.templateId;
  const overwrite = !!opts.overwrite;
  const labels: Record<GenerateKind, string> = { architecture: "Arquitetura proposta", "data-model": "Modelo de dados proposto", ux: "Especificação UX/UI proposta", flows: "Regras e fluxos propostos", roadmap: "Roadmap gerado", acceptance: "Critérios de aceitação completados", identity: "Identidade visual gerada", character: "Ficha de personagem completada" };
  const localFor = (): EngineOutcome => {
    switch (kind) {
      case "architecture": {
        const r = proposeArchitecture(spec, t);
        return { spec: r.spec, engine: "local", summary: labels[kind], report: r.report as never };
      }
      case "data-model": {
        const r = proposeDataModel(spec, t);
        return { spec: r.spec, engine: "local", summary: labels[kind], report: r.report as never };
      }
      case "ux": {
        const r = proposeUx(spec, t);
        return { spec: r.spec, engine: "local", summary: labels[kind], report: r.report as never };
      }
      case "flows": {
        const r = proposeFlows(spec);
        return { spec: r.spec, engine: "local", summary: labels[kind], report: r.report as never };
      }
      case "roadmap": {
        const r = proposeRoadmap(spec);
        return { spec: r.spec, engine: "local", summary: labels[kind], report: r.report as never };
      }
      case "acceptance": {
        const next: ProjectSpec = JSON.parse(JSON.stringify(spec));
        let updated = 0;
        for (const f of next.features) {
          if (f.status === "approved" || f.status === "discarded" || f.acceptanceCriteria.length) continue;
          const actor = f.actor || "o usuário autorizado";
          f.acceptanceCriteria = [
            `Dado que ${actor} está autenticado e tem permissão, quando executa "${f.name}" com dados válidos, então a operação é concluída e o resultado é exibido.`,
            `Dado dados inválidos ou incompletos, quando ${actor} tenta executar "${f.name}", então o sistema informa os campos com problema e não persiste nada.`,
            `Dado um usuário sem permissão, quando tenta executar "${f.name}", então recebe acesso negado.`,
          ];
          updated++;
        }
        return { spec: next, engine: "local", summary: labels[kind], report: { updated } };
      }
      case "identity": {
        const next: ProjectSpec = JSON.parse(JSON.stringify(spec));
        if (next.identity.approved && !overwrite) throw badRequest("A identidade visual está aprovada. Desaprove-a antes de gerar outra.");
        const gen = generateIdentity(next, { personality: opts.personality, dark: opts.dark ?? null, preferredHue: opts.preferredHue ?? null });
        next.identity = { ...gen, characters: next.identity.characters, logoAssetIds: next.identity.logoAssetIds, referenceAssetIds: next.identity.referenceAssetIds, libraryId: "", approved: false };
        return { spec: next, engine: "local", summary: labels[kind] };
      }
      case "character":
        throw badRequest("Completar a ficha de personagem exige um provedor de IA configurado. Você pode preenchê-la manualmente.");
    }
  };
  if (kind === "identity" && spec.identity.approved && !overwrite) throw badRequest("A identidade visual está aprovada. Desaprove-a antes de gerar outra.");
  if (kind === "roadmap") return localFor();
  const provider = await pickProvider(deps, ownerId, kind === "character" ? (mode === "local" ? "local" : "ai") : mode, "generation");
  if (!provider) return localFor();
  return withFallback(deps, ownerId, mode, async () => {
    switch (kind) {
      case "architecture": {
        const base = proposeArchitecture(spec, t).spec;
        const out = await runAgent(deps, ownerId, project.id, provider, A.architectureTask(base));
        return { spec: A.applyArchitecture(base, out, overwrite), engine: "ai", summary: `${labels[kind]} (IA)` };
      }
      case "data-model": {
        const out = await runAgent(deps, ownerId, project.id, provider, A.dataModelTask(spec));
        const merged = A.applyDataModel(spec, out);
        return { spec: proposeDataModel(merged, t).spec, engine: "ai", summary: `${labels[kind]} (IA)` };
      }
      case "ux": {
        const out = await runAgent(deps, ownerId, project.id, provider, A.uxTask(spec));
        return { spec: A.applyUx(spec, out, overwrite), engine: "ai", summary: `${labels[kind]} (IA)` };
      }
      case "flows": {
        const out = await runAgent(deps, ownerId, project.id, provider, A.flowsTask(spec));
        return { spec: A.applyFlows(spec, out, overwrite), engine: "ai", summary: `${labels[kind]} (IA)` };
      }
      case "acceptance": {
        const out = await runAgent(deps, ownerId, project.id, provider, A.acceptanceTask(spec));
        const r = A.applyAcceptance(spec, out);
        return { spec: r.spec, engine: "ai", summary: `${labels[kind]} (IA)`, report: { updated: r.updated } };
      }
      case "identity": {
        const hints = { personality: opts.personality ?? [], notes: opts.notes ?? "" };
        const out = await runAgent(deps, ownerId, project.id, provider, A.identityTask(spec, hints));
        return { spec: A.applyIdentity(spec, out, hints), engine: "ai", summary: `${labels[kind]} (IA)` };
      }
      case "character": {
        if (!opts.characterId || !spec.identity.characters.some((c) => c.id === opts.characterId)) throw badRequest("Personagem não encontrado.");
        const out = await runAgent(deps, ownerId, project.id, provider, A.characterTask(spec, opts.characterId, opts.referenceNotes ?? []));
        return { spec: A.applyCharacter(spec, opts.characterId, out), engine: "ai", summary: `${labels[kind]} (IA)` };
      }
      default:
        return localFor();
    }
  }, localFor);
}

export async function validate(deps: AiDeps, ownerId: string, project: ProjectRecord, mode: EngineMode): Promise<EngineOutcome> {
  const next: ProjectSpec = JSON.parse(JSON.stringify(project.spec));
  const audit = auditSpec(next, project.templateId);
  next.validation = { runAt: audit.runAt || nowIso(), score: audit.score, issues: audit.issues, aiNotes: next.validation.aiNotes };
  const local: EngineOutcome = { spec: next, engine: "local", summary: `Auditoria executada: ${audit.score}/100`, report: { counts: audit.counts, ready: audit.ready } };
  const provider = await pickProvider(deps, ownerId, mode, "generation");
  if (!provider) return local;
  return withFallback(deps, ownerId, mode, async () => {
    const out = await runAgent(deps, ownerId, project.id, provider, A.auditTask(next, audit.issues.map((i) => `[${i.severity}] ${i.message}`)));
    const s2: ProjectSpec = JSON.parse(JSON.stringify(next));
    s2.validation.aiNotes = out.notes;
    for (const c of out.contradictions) {
      if (!c.trim() || s2.contradictions.some((x) => x.description === c)) continue;
      s2.contradictions.push({ id: nextCode("CTR", s2.contradictions.map((x) => x.id)), description: c, references: [], status: "open", resolution: "", source: "ai" });
    }
    return { spec: s2, engine: "ai", summary: `Auditoria executada com revisão da IA: ${audit.score}/100`, report: local.report };
  }, () => local);
}

export async function reviseDocument(deps: AiDeps, ownerId: string, projectId: string, title: string, content: string, instruction: string): Promise<string> {
  const provider = await resolveProvider(deps, ownerId);
  if (!provider) throw badRequest("Revisar documentos com IA exige um provedor configurado.");
  try {
    const out = await runAgent(deps, ownerId, projectId, provider, A.documentTask(title, content, instruction));
    return out.content;
  } catch (e) {
    throw badRequest(describeAiError(e));
  }
}
