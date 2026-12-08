import type { ProjectSpec } from "./schema";
import { normalizeText } from "./ids";

export interface SearchHit {
  kind: "requirement" | "feature" | "decision" | "knowledge" | "entity" | "screen" | "flow" | "task" | "document";
  id: string;
  title: string;
  snippet: string;
  section: string;
}

function snippet(text: string, q: string): string {
  const n = normalizeText(text);
  const i = n.indexOf(q);
  if (i < 0) return text.slice(0, 140);
  const start = Math.max(0, i - 50);
  return (start ? "…" : "") + text.slice(start, i + q.length + 90) + (i + q.length + 90 < text.length ? "…" : "");
}

export function searchSpec(spec: ProjectSpec, query: string, limit = 40): SearchHit[] {
  const q = normalizeText(query.trim());
  if (q.length < 2) return [];
  const hits: SearchHit[] = [];
  const test = (kind: SearchHit["kind"], id: string, title: string, body: string, section: string) => {
    const hay = `${id} ${title} ${body}`;
    if (normalizeText(hay).includes(q)) hits.push({ kind, id, title, snippet: snippet(body || title, q), section });
  };
  for (const r of spec.requirements) test("requirement", r.id, r.title, `${r.description} ${r.rationale}`, "requirements");
  for (const f of spec.features) test("feature", f.id, f.name, `${f.goal} ${f.description} ${f.acceptanceCriteria.join(" ")}`, "features");
  for (const d of spec.decisions) test("decision", d.id, d.title, `${d.description} ${d.rationale}`, "history");
  for (const k of spec.knowledge) test("knowledge", k.id, k.statement.slice(0, 80), k.statement, "discovery");
  for (const e of spec.dataModel.entities) test("entity", e.id, e.name, `${e.description} ${e.attributes.map((a) => a.name).join(" ")}`, "data-model");
  for (const s of spec.ux.screens) test("screen", s.id, s.name, `${s.purpose} ${s.route}`, "ux");
  for (const f of spec.flows) test("flow", f.id, f.name, f.steps.join(" "), "flows");
  for (const e of spec.roadmap.epics) for (const s of e.stories) for (const t of s.tasks) test("task", t.id, t.title, t.description, "roadmap");
  return hits.slice(0, limit);
}
