import type { ProjectSpec } from "./schema";

export interface ApprovalViolation {
  collection: string;
  id: string;
  label: string;
  change: "modified" | "removed";
}

type Getter = (s: ProjectSpec) => Array<{ id: string; status?: string } & Record<string, unknown>>;

const collections: Array<[string, Getter, (x: Record<string, unknown>) => string, string[]]> = [
  ["requirements", (s) => s.requirements, (x) => String(x.title), ["approved"]],
  ["features", (s) => s.features, (x) => String(x.name), ["approved"]],
  ["decisions", (s) => s.decisions, (x) => String(x.title), ["approved"]],
  ["knowledge", (s) => s.knowledge, (x) => String(x.statement).slice(0, 80), ["confirmed"]],
  ["roles", (s) => s.roles, (x) => String(x.name), ["approved"]],
  ["entities", (s) => s.dataModel.entities, (x) => String(x.name), ["approved"]],
  ["screens", (s) => s.ux.screens, (x) => String(x.name), ["approved"]],
  ["flows", (s) => s.flows, (x) => String(x.name), ["approved"]],
  ["businessRules", (s) => s.businessRules, (x) => String(x.title), ["approved"]],
  ["stack", (s) => s.architecture.stack, (x) => `${x.layer}: ${x.technology}`, ["approved"]],
];

export function findApprovalViolations(before: ProjectSpec, after: ProjectSpec): ApprovalViolation[] {
  const out: ApprovalViolation[] = [];
  for (const [name, get, label, protectedStatuses] of collections) {
    const next = new Map(get(after).map((x) => [x.id, x]));
    for (const item of get(before)) {
      if (!protectedStatuses.includes(String(item.status))) continue;
      const now = next.get(item.id);
      if (!now) out.push({ collection: name, id: item.id, label: label(item), change: "removed" });
      else {
        const a = { ...item, updatedAt: undefined };
        const b = { ...now, updatedAt: undefined };
        if (JSON.stringify(a) !== JSON.stringify(b)) out.push({ collection: name, id: item.id, label: label(item), change: "modified" });
      }
    }
  }
  if (before.identity.approved) {
    const a = JSON.stringify({ ...before.identity, approved: true });
    const b = JSON.stringify({ ...after.identity, approved: true });
    if (a !== b || !after.identity.approved) out.push({ collection: "identity", id: "identity", label: "Identidade visual aprovada", change: "modified" });
  }
  return out;
}

export function mergeKeepingApproved<T extends { id: string; status?: string }>(current: T[], incoming: T[], protectedStatuses = ["approved", "confirmed"]): T[] {
  const byId = new Map(current.map((x) => [x.id, x]));
  for (const item of incoming) {
    const existing = byId.get(item.id);
    if (existing && protectedStatuses.includes(String(existing.status))) continue;
    byId.set(item.id, item);
  }
  return [...byId.values()];
}
