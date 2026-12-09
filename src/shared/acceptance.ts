import type { ProjectSpec } from "./schema";

export type AcceptKind = "knowledge" | "item" | "decision";

export const acceptable: Record<AcceptKind, { from: string[]; to: string }> = {
  knowledge: { from: ["suggested", "needs_validation"], to: "confirmed" },
  item: { from: ["draft", "suggested", "needs_validation"], to: "approved" },
  decision: { from: ["proposed"], to: "approved" },
};

type Group = { key: string; label: string; kind: AcceptKind; get: (s: ProjectSpec) => Array<{ id: string; status: string }> };

export const acceptGroups: Group[] = [
  { key: "knowledge", label: "Conhecimento", kind: "knowledge", get: (s) => s.knowledge },
  { key: "decisions", label: "Decisões", kind: "decision", get: (s) => s.decisions },
  { key: "requirements", label: "Requisitos", kind: "item", get: (s) => s.requirements },
  { key: "roles", label: "Perfis", kind: "item", get: (s) => s.roles },
  { key: "journeys", label: "Jornadas", kind: "item", get: (s) => s.journeys },
  { key: "useCases", label: "Casos de uso", kind: "item", get: (s) => s.useCases },
  { key: "features", label: "Funcionalidades", kind: "item", get: (s) => s.features },
  { key: "stack", label: "Tecnologias", kind: "item", get: (s) => s.architecture.stack },
  { key: "entities", label: "Entidades", kind: "item", get: (s) => s.dataModel.entities },
  { key: "screens", label: "Telas", kind: "item", get: (s) => s.ux.screens },
  { key: "flows", label: "Fluxos", kind: "item", get: (s) => s.flows },
  { key: "businessRules", label: "Regras de negócio", kind: "item", get: (s) => s.businessRules },
];

export function isAcceptable(kind: AcceptKind, status: string | undefined) {
  return status !== undefined && acceptable[kind].from.includes(status);
}

export function pendingAcceptance(spec: ProjectSpec) {
  const groups = acceptGroups.map((g) => ({ key: g.key, label: g.label, count: g.get(spec).filter((x) => isAcceptable(g.kind, x.status)).length })).filter((g) => g.count > 0);
  return { groups, total: groups.reduce((n, g) => n + g.count, 0) };
}

export function acceptAllPending(spec: ProjectSpec, only?: string[]) {
  const counts: Record<string, number> = {};
  for (const g of acceptGroups) {
    if (only && !only.includes(g.key)) continue;
    for (const x of g.get(spec)) {
      if (!isAcceptable(g.kind, x.status)) continue;
      x.status = acceptable[g.kind].to;
      if ("updatedAt" in x) (x as { updatedAt?: string }).updatedAt = new Date().toISOString();
      counts[g.key] = (counts[g.key] ?? 0) + 1;
    }
  }
  return { counts, total: Object.values(counts).reduce((a, b) => a + b, 0) };
}
