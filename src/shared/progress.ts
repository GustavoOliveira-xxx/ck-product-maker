import type { ProjectPhase, ProjectSpec, ProjectStatus } from "./schema";
import { auditSpec } from "./audit";
import { computeCompleteness } from "./discovery/engine";

export interface PhaseProgress {
  id: ProjectPhase;
  value: number;
}

const ratio = (num: number, den: number) => (den ? Math.round((num / den) * 100) : 0);

export function phaseProgress(spec: ProjectSpec, templateId: string): PhaseProgress[] {
  const v = spec.vision;
  const visionFields = [v.name, v.problem, v.solution, v.audience, v.mainGoal, v.productType, v.expectedOutcome, v.differentiators];
  const reqs = spec.requirements.filter((r) => r.status !== "discarded");
  const feats = spec.features.filter((f) => f.status !== "discarded");
  const a = spec.architecture;
  const archFields = [a.style, a.frontend, a.backend, a.database, a.authentication, a.authorization, a.deployment, a.security];
  const ents = spec.dataModel.entities.filter((e) => e.status !== "discarded");
  const audit = spec.validation.runAt ? spec.validation.score : 0;
  const id = spec.identity;
  return [
    { id: "conception", value: ratio(visionFields.filter((x) => x.trim()).length, visionFields.length) },
    { id: "discovery", value: Math.round(computeCompleteness(spec, templateId) * 0.6 + (reqs.length ? ratio(reqs.filter((r) => r.status === "approved").length, reqs.length) * 0.4 : 0)) },
    { id: "scope", value: feats.length ? Math.round(ratio(feats.filter((f) => f.acceptanceCriteria.length).length, feats.length) * 0.5 + ratio(feats.filter((f) => f.status === "approved").length, feats.length) * 0.5) : 0 },
    { id: "architecture", value: Math.round(ratio(archFields.filter((x) => x.trim()).length, archFields.length) * 0.7 + (a.stack.length ? 30 : 0)) },
    { id: "modeling", value: ents.length ? Math.min(100, 40 + ratio(ents.filter((e) => e.attributes.length > 1).length, ents.length) * 0.4 + (spec.dataModel.relationships.length ? 20 : 0)) : 0 },
    { id: "ux", value: spec.ux.screens.length ? Math.min(100, 50 + (spec.ux.navigation ? 20 : 0) + (spec.ux.accessibility ? 15 : 0) + (id.primary.length ? 15 : 0)) : 0 },
    { id: "rules", value: Math.min(100, (spec.flows.length ? 60 : 0) + (spec.stateMachines.length ? 20 : 0) + (spec.businessRules.length ? 20 : 0)) },
    { id: "planning", value: spec.roadmap.epics.length ? Math.min(100, 60 + (spec.roadmap.testStrategy ? 20 : 0) + (spec.roadmap.definitionOfDone.length ? 20 : 0)) : 0 },
    { id: "validation", value: audit },
    { id: "delivery", value: spec.validation.runAt && spec.validation.issues.every((i) => i.severity !== "critical") ? 100 : 0 },
  ];
}

export function overallProgress(spec: ProjectSpec, templateId: string): number {
  const list = phaseProgress(spec, templateId);
  return Math.round(list.reduce((s, p) => s + p.value, 0) / list.length);
}

export function currentPhase(spec: ProjectSpec, templateId: string): ProjectPhase {
  const list = phaseProgress(spec, templateId);
  return (list.find((p) => p.value < 70) ?? list[list.length - 1]).id;
}

export function deriveStatus(spec: ProjectSpec, templateId: string, requested?: ProjectStatus): ProjectStatus {
  if (requested === "archived") return "archived";
  const audit = auditSpec(spec, templateId);
  if (requested === "completed" && audit.counts.critical === 0) return "completed";
  const completeness = computeCompleteness(spec, templateId);
  if (completeness < 60 && spec.requirements.length < 3) return "discovery";
  if (spec.roadmap.epics.length && audit.counts.critical === 0) return "awaiting_validation";
  return "specifying";
}

export function pendingCount(spec: ProjectSpec): number {
  return (
    spec.knowledge.filter((k) => k.status === "pending" || k.status === "needs_validation").length +
    spec.contradictions.filter((c) => c.status === "open").length +
    spec.decisions.filter((d) => d.status === "proposed").length
  );
}
