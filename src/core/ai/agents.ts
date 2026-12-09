import { agentRules, profileLines } from "../../shared/academic";
import { z } from "../../shared/zod-locale";
import type { AgentRole } from "../../shared/methodology";
import { agentRoles, requirementPrefixes } from "../../shared/methodology";
import type { Entity, ProjectSpec } from "../../shared/schema";
import { colorSchema, complexities, identitySchema, priorities, releases, requirementTypes } from "../../shared/schema";
import { nextCode, normalizeText, nowIso } from "../../shared/ids";
import { applicableDimensions, dimensionById } from "../../shared/discovery/dimensions";
import { applyInsights, buildContext, computeCompleteness, message } from "../../shared/discovery/engine";
import { generateIdentity } from "../../shared/identity";
import { parseAttribute } from "../../shared/templates";
import { ProviderError } from "./providers";

const BASE_RULES = [
  "Você faz parte do CK Product Maker, plataforma da CK Group que transforma ideias em especificações de software prontas para agentes de IA, seguindo o CK Product Engineering Framework (especificação antes da implementação, rastreabilidade, redução de ambiguidades).",
  "Escreva sempre em português brasileiro, de forma objetiva e específica para ESTE projeto. Nada genérico.",
  "Nunca invente fatos sobre o negócio do usuário. Quando algo for inferência sua, marque como inferência.",
  "Não use travessões (o caractere de travessão longo). Use dois-pontos, vírgulas ou hífen simples.",
  "Responda SOMENTE com um objeto JSON válido, sem texto antes ou depois e sem blocos de código.",
].join("\n");

export function systemPrompt(role: AgentRole, task: string): string {
  const r = agentRoles[role];
  return `${BASE_RULES}\n\nSeu papel: ${r.title} (foco: ${r.focus.join(", ")}).\n\nTarefa:\n${task}`;
}

export function extractJson(text: string): unknown {
  const cleaned = text.replace(/^\s*```(?:json)?/i, "").replace(/```\s*$/i, "").trim();
  try {
    return JSON.parse(cleaned);
  } catch {
    const start = cleaned.indexOf("{");
    const end = cleaned.lastIndexOf("}");
    if (start >= 0 && end > start) {
      try {
        return JSON.parse(cleaned.slice(start, end + 1));
      } catch {}
    }
    throw new ProviderError("invalid_output", "A IA retornou uma resposta que não é JSON válido.");
  }
}

const s = (max = 4000) => z.string().max(max).catch("").default("");
const sl = (n = 40) => z.array(z.string().max(2000)).max(n).catch([]).default([]);

function compactSpec(spec: ProjectSpec, parts: Array<"vision" | "knowledge" | "requirements" | "roles" | "features" | "architecture" | "entities" | "screens" | "constraints" | "identity">): string {
  const out: Record<string, unknown> = {};
  const active = <T extends { status: string }>(l: T[]) => l.filter((x) => x.status !== "discarded");
  if (profileLines(spec).length) out.profile = { summary: profileLines(spec), rules: agentRules(spec) };
  for (const p of parts) {
    if (p === "vision") out.vision = Object.fromEntries(Object.entries(spec.vision).filter(([, v]) => v));
    if (p === "knowledge") out.knowledge = spec.knowledge.filter((k) => k.status === "confirmed" || k.status === "needs_validation").map((k) => `[${k.dimension}${k.status === "needs_validation" ? ", a validar" : ""}] ${k.statement.slice(0, 400)}`);
    if (p === "requirements") out.requirements = active(spec.requirements).map((r) => `${r.id} (${r.status}): ${r.title.slice(0, 240)}`);
    if (p === "roles") out.roles = active(spec.roles).map((r) => ({ name: r.name, permissions: r.permissions.slice(0, 12) }));
    if (p === "features") out.features = active(spec.features).map((f) => ({ id: f.id, name: f.name, actor: f.actor, priority: f.priority, release: f.release, goal: f.goal.slice(0, 200), hasCriteria: f.acceptanceCriteria.length > 0 }));
    if (p === "architecture") out.architecture = { style: spec.architecture.style, stack: active(spec.architecture.stack).map((t) => `${t.layer}: ${t.technology}`), preferences: spec.architecture.preferences, mandatory: spec.architecture.mandatoryTechnologies };
    if (p === "entities") out.entities = active(spec.dataModel.entities).map((e) => ({ name: e.name, attributes: e.attributes.map((a) => `${a.name}:${a.type}`) }));
    if (p === "screens") out.screens = active(spec.ux.screens).map((x) => `${x.id} ${x.name}`);
    if (p === "constraints") out.constraints = spec.constraints;
    if (p === "identity") out.identity = { mode: spec.identity.mode, personality: spec.identity.personality, concept: spec.identity.concept, characters: spec.identity.characters.map((c) => c.name) };
  }
  return JSON.stringify(out);
}

export interface AgentTask<T> {
  role: AgentRole;
  system: string;
  user: string;
  schema: z.ZodType<T>;
  maxTokens?: number;
}

export const discoveryOutput = z.object({
  acknowledgement: s(1200),
  facts: z.array(z.object({ dimension: s(60), statement: s(1500), origin: z.enum(["user", "inference"]).catch("inference") })).max(20).catch([]).default([]),
  suggestions: sl(8),
  contradictions: sl(5),
  risks: z.array(z.object({ description: s(800), impact: z.enum(["high", "medium", "low"]).catch("medium"), mitigation: s(800) })).max(6).catch([]).default([]),
  question: z.object({ text: s(1500), context: s(1000), dimension: s(60), options: sl(6) }).nullable().catch(null).default(null),
});

export function discoveryTask(spec: ProjectSpec, templateId: string, answer: string, dimension: string): AgentTask<z.infer<typeof discoveryOutput>> {
  const ctx = buildContext(spec, templateId);
  const done = new Set([...spec.discovery.coveredDimensions, ...spec.discovery.skippedDimensions]);
  const open = applicableDimensions(ctx).filter((d) => !done.has(d.id)).map((d) => `${d.id} (${d.label}${d.required ? ", obrigatória" : ""})`);
  const recent = spec.discovery.messages.slice(-8).map((m) => `${m.role === "user" ? "Usuário" : "Product Maker"}: ${m.content.slice(0, 700)}`);
  const dims = applicableDimensions(ctx).map((d) => d.id).join(", ");
  return {
    role: "product_analyst",
    system: systemPrompt(
      "product_analyst",
      `Conduza uma entrevista de descoberta de requisitos. A cada resposta do usuário:
1. Extraia fatos. origin "user" apenas para o que o usuário afirmou explicitamente; "inference" para deduções suas (elas viram itens que exigem validação, nunca requisitos aprovados).
2. Detecte contradições com o que já foi registrado.
3. Aponte riscos relevantes (segurança, LGPD, escala, custo, prazo) somente se houver base.
4. Sugira até 3 funcionalidades realmente úteis para este contexto (serão marcadas como sugestão).
5. Faça UMA próxima pergunta, contextual, derivada das respostas anteriores. Não repita perguntas e não pergunte o que já foi respondido. Prefira a lacuna de maior impacto entre as dimensões em aberto. Quando fizer sentido, ofereça de 2 a 4 opções curtas, mas a pergunta deve aceitar texto livre. Se puder inferir algo com segurança, apresente a inferência e peça confirmação.
Use como "dimension" um destes identificadores: ${dims}, ou "suggestion". Se todas as dimensões relevantes estiverem cobertas, retorne "question": null.
Formato: {"acknowledgement": string, "facts": [{"dimension","statement","origin"}], "suggestions": [string], "contradictions": [string], "risks": [{"description","impact":"high|medium|low","mitigation"}], "question": {"text","context","dimension","options":[string]} | null}`,
    ),
    user: `Projeto: ${compactSpec(spec, ["vision", "knowledge", "roles"])}\n\nDimensões ainda em aberto: ${open.join("; ") || "nenhuma"}\n\nConversa recente:\n${recent.join("\n")}\n\nPergunta respondida agora (dimensão ${dimension || "livre"}). Resposta do usuário:\n"""${answer}"""`,
    schema: discoveryOutput,
    maxTokens: 6000,
  };
}

export function applyDiscoveryOutput(input: ProjectSpec, templateId: string, answer: string, dimension: string, out: z.infer<typeof discoveryOutput>) {
  const spec: ProjectSpec = JSON.parse(JSON.stringify(input));
  const dimId = dimension || spec.discovery.currentDimension || "idea";
  spec.discovery.messages.push(message("user", answer, { dimension: dimId }));
  const add = (dim: string, statement: string, status: "confirmed" | "needs_validation" | "suggested", source: "user" | "ai") => {
    const n = normalizeText(statement).trim();
    if (!n || spec.knowledge.some((k) => normalizeText(k.statement).trim() === n)) return;
    spec.knowledge.push({ id: nextCode("K", spec.knowledge.map((k) => k.id)), dimension: dimensionById.has(dim) || dim === "suggestion" ? dim : dimId, statement, status, source, note: "", createdAt: nowIso(), updatedAt: nowIso() });
  };
  add(dimId, answer, "confirmed", "user");
  const dim = dimensionById.get(dimId);
  if (dim?.visionField && !spec.vision[dim.visionField]) spec.vision[dim.visionField] = answer;
  if (!spec.discovery.coveredDimensions.includes(dimId)) spec.discovery.coveredDimensions.push(dimId);
  for (const f of out.facts) if (f.statement.trim() && normalizeText(f.statement) !== normalizeText(answer)) add(f.dimension, f.statement, f.origin === "user" ? "needs_validation" : "needs_validation", "ai");
  for (const sug of out.suggestions) add("suggestion", sug, "suggested", "ai");
  for (const c of out.contradictions) {
    if (!c.trim()) continue;
    spec.contradictions.push({ id: nextCode("CTR", spec.contradictions.map((x) => x.id)), description: c, references: [], status: "open", resolution: "", source: "ai" });
  }
  for (const r of out.risks) {
    if (!r.description.trim() || spec.risks.some((x) => normalizeText(x.description) === normalizeText(r.description))) continue;
    spec.risks.push({ id: nextCode("RSK", spec.risks.map((x) => x.id)), description: r.description, impact: r.impact, likelihood: "medium", mitigation: r.mitigation, status: "open", source: "ai" });
  }
  applyInsights(spec, templateId);
  spec.discovery.completeness = computeCompleteness(spec, templateId);
  const q = out.question;
  if (q?.text) {
    const qd = dimensionById.has(q.dimension) ? q.dimension : "";
    spec.discovery.currentDimension = qd;
    spec.discovery.messages.push(message("assistant", `${out.acknowledgement ? out.acknowledgement + "\n\n" : ""}${q.text}`, { dimension: qd, context: q.context, options: q.options, engine: "ai" }));
  } else {
    spec.discovery.currentDimension = "";
    spec.discovery.messages.push(message("assistant", `${out.acknowledgement ? out.acknowledgement + "\n\n" : ""}Os tópicos de descoberta relevantes foram cobertos. Revise os itens que exigem validação e use "Consolidar descoberta" para gerar visão e requisitos.`, { engine: "ai" }));
  }
  spec.discovery.lastEngine = "ai";
  spec.discovery.lastError = "";
  return spec;
}

export const synthesisOutput = z.object({
  vision: z.object({ name: s(200), problem: s(), solution: s(), audience: s(), context: s(), mainGoal: s(), differentiators: s(), expectedOutcome: s(), productType: s(200), businessModel: s(), successMetrics: s() }).partial().catch({}).default({}),
  roles: z.array(z.object({ name: s(200), description: s(1000), permissions: sl(20), restrictions: sl(10) })).max(15).catch([]).default([]),
  modules: z.array(z.object({ name: s(200), description: s(1000) })).max(15).catch([]).default([]),
  requirements: z.array(z.object({ type: z.enum(requirementTypes).catch("functional"), title: s(400), description: s(2000), priority: z.enum(priorities).catch("P1"), rationale: s(1000) })).max(80).catch([]).default([]),
  features: z.array(z.object({ module: s(200), name: s(300), goal: s(1000), actor: s(200), priority: z.enum(priorities).catch("P1"), release: z.enum(releases).catch("mvp"), complexity: z.enum(complexities).catch("M"), rules: sl(10), inputs: sl(10), outputs: sl(10), acceptanceCriteria: sl(10) })).max(60).catch([]).default([]),
});

export function synthesisTask(spec: ProjectSpec): AgentTask<z.infer<typeof synthesisOutput>> {
  return {
    role: "product_analyst",
    system: systemPrompt("product_analyst", `Consolide a descoberta em: visão do produto (apenas campos sustentados pelo conhecimento confirmado), perfis com permissões, módulos, requisitos (funcionais, não funcionais, regras de negócio, segurança, acessibilidade, integração, restrição) escritos de forma verificável ("O sistema deverá...") e funcionalidades com critérios de aceitação no formato Dado/Quando/Então. Não repita requisitos que já existem. Tudo que você gerar será tratado como sugestão até o usuário aprovar.
Formato: {"vision":{...},"roles":[{"name","description","permissions":[],"restrictions":[]}],"modules":[{"name","description"}],"requirements":[{"type","title","description","priority":"P0|P1|P2|P3","rationale"}],"features":[{"module","name","goal","actor","priority","release":"mvp|next|future","complexity":"XS|S|M|L|XL","rules":[],"inputs":[],"outputs":[],"acceptanceCriteria":[]}]}`),
    user: compactSpec(spec, ["vision", "knowledge", "requirements", "roles", "features", "constraints"]),
    schema: synthesisOutput,
    maxTokens: 16000,
  };
}

const same = (a: string, b: string) => normalizeText(a).replace(/[^a-z0-9]/g, "") === normalizeText(b).replace(/[^a-z0-9]/g, "");

export function applySynthesis(input: ProjectSpec, out: z.infer<typeof synthesisOutput>) {
  const spec: ProjectSpec = JSON.parse(JSON.stringify(input));
  const added = { requirements: 0, features: 0, roles: 0, modules: 0 };
  for (const [k, v] of Object.entries(out.vision ?? {})) {
    const key = k as keyof ProjectSpec["vision"];
    if (typeof v === "string" && v.trim() && key in spec.vision && !spec.vision[key].trim()) spec.vision[key] = v.trim();
  }
  for (const r of out.roles) {
    if (!r.name.trim()) continue;
    const ex = spec.roles.find((x) => same(x.name, r.name));
    if (ex) {
      if (ex.status !== "approved" && !ex.permissions.length) ex.permissions = r.permissions;
      if (ex.status !== "approved" && !ex.description) ex.description = r.description;
      continue;
    }
    spec.roles.push({ id: nextCode("PER", spec.roles.map((x) => x.id), 2), name: r.name, description: r.description, permissions: r.permissions, restrictions: r.restrictions, status: "suggested", source: "ai" });
    added.roles++;
  }
  for (const m of out.modules) {
    if (!m.name.trim() || spec.modules.some((x) => same(x.name, m.name))) continue;
    spec.modules.push({ id: nextCode("MOD", spec.modules.map((x) => x.id), 2), name: m.name, description: m.description });
    added.modules++;
  }
  for (const r of out.requirements) {
    if (!r.title.trim() || spec.requirements.some((x) => same(x.title, r.title))) continue;
    spec.requirements.push({ id: nextCode(requirementPrefixes[r.type], spec.requirements.map((x) => x.id)), type: r.type, title: r.title, description: r.description || r.title, rationale: r.rationale, priority: r.priority, status: "suggested", source: "ai", roleIds: [], featureIds: [], acceptanceCriteria: [] });
    added.requirements++;
  }
  for (const f of out.features) {
    if (!f.name.trim() || spec.features.some((x) => same(x.name, f.name))) continue;
    const mod = spec.modules.find((m) => same(m.name, f.module));
    spec.features.push({ id: nextCode("FT", spec.features.map((x) => x.id)), moduleId: mod?.id ?? spec.modules[0]?.id ?? "", name: f.name, goal: f.goal, description: "", actor: f.actor, rules: f.rules, inputs: f.inputs, processing: [], outputs: f.outputs, dependencies: [], acceptanceCriteria: f.acceptanceCriteria, priority: f.priority, complexity: f.complexity, release: f.release, requirementIds: [], status: "suggested", source: "ai" });
    added.features++;
  }
  return { spec, added };
}

export const architectureOutput = z.object({
  style: s(400), rationale: s(), frontend: s(), backend: s(), database: s(), authentication: s(), authorization: s(), apis: s(), integrations: s(), fileStorage: s(), externalServices: s(), deployment: s(), security: s(), scalability: s(), observability: s(), directoryStructure: s(8000),
  stack: z.array(z.object({ layer: s(120), technology: s(200), rationale: s(1000), alternatives: s(500) })).max(30).catch([]).default([]),
  decisions: z.array(z.object({ title: s(300), rationale: s(1500), alternatives: s(800) })).max(10).catch([]).default([]),
});

export function architectureTask(spec: ProjectSpec): AgentTask<z.infer<typeof architectureOutput>> {
  return {
    role: "software_architect",
    system: systemPrompt("software_architect", `Proponha a arquitetura técnica mais adequada às necessidades REAIS deste projeto. Não force uma stack padrão: justifique cada escolha pelos requisitos, pela escala, pelo orçamento e pelas preferências. Respeite tecnologias obrigatórias. Prefira simplicidade (monólito modular) a menos que haja motivo comprovado. Inclua segurança, escalabilidade, observabilidade, implantação e estrutura de diretórios em texto.
Formato: {"style","rationale","frontend","backend","database","authentication","authorization","apis","integrations","fileStorage","externalServices","deployment","security","scalability","observability","directoryStructure","stack":[{"layer","technology","rationale","alternatives"}],"decisions":[{"title","rationale","alternatives"}]}`),
    user: compactSpec(spec, ["vision", "requirements", "roles", "features", "architecture", "constraints", "knowledge"]),
    schema: architectureOutput,
    maxTokens: 16000,
  };
}

export function applyArchitecture(input: ProjectSpec, out: z.infer<typeof architectureOutput>, overwrite: boolean) {
  const spec: ProjectSpec = JSON.parse(JSON.stringify(input));
  const a = spec.architecture;
  const keys = ["style", "rationale", "frontend", "backend", "database", "authentication", "authorization", "apis", "integrations", "fileStorage", "externalServices", "deployment", "security", "scalability", "observability", "directoryStructure"] as const;
  for (const k of keys) if (out[k]?.trim() && (overwrite || !a[k].trim())) a[k] = out[k].trim();
  for (const t of out.stack) {
    if (!t.layer.trim() || !t.technology.trim()) continue;
    const ex = a.stack.find((x) => same(x.layer, t.layer));
    if (ex) {
      if (overwrite && ex.status !== "approved") Object.assign(ex, { technology: t.technology, rationale: t.rationale, alternatives: t.alternatives, status: "suggested" });
      continue;
    }
    a.stack.push({ id: nextCode("TEC", a.stack.map((x) => x.id), 2), layer: t.layer, technology: t.technology, rationale: t.rationale, alternatives: t.alternatives, mandatory: false, status: "suggested" });
  }
  for (const d of out.decisions) {
    if (!d.title.trim() || spec.decisions.some((x) => same(x.title, d.title))) continue;
    spec.decisions.push({ id: nextCode("DEC", spec.decisions.map((x) => x.id)), title: d.title, description: "", rationale: d.rationale, alternatives: d.alternatives, phase: "architecture", status: "proposed", source: "ai", createdAt: nowIso(), decidedAt: "" });
  }
  return spec;
}

export const dataModelOutput = z.object({
  notes: s(),
  entities: z.array(z.object({ name: s(120), description: s(1000), attributes: sl(60), indexes: sl(20), constraints: sl(20) })).max(60).catch([]).default([]),
  relationships: z.array(z.object({ from: s(120), to: s(120), cardinality: z.enum(["1:1", "1:N", "N:1", "N:N"]).catch("1:N"), description: s(400) })).max(120).catch([]).default([]),
});

export function dataModelTask(spec: ProjectSpec): AgentTask<z.infer<typeof dataModelOutput>> {
  return {
    role: "software_architect",
    system: systemPrompt("software_architect", `Modele os dados do projeto: entidades com atributos no formato "nome:tipo" (tipos: uuid, string, text, int, decimal, boolean, datetime, date, time, json, enum; acrescente ! para obrigatório e * para único, ex.: "email:string!*"), índices, restrições e relacionamentos com cardinalidade. Use nomes de entidade em PascalCase sem acento e atributos em snake_case. Inclua chave primária "id:uuid!*". Para produtos multi-organização, inclua a chave da organização em todas as entidades de domínio. Mantenha as entidades existentes e complemente.
Formato: {"notes","entities":[{"name","description","attributes":[],"indexes":[],"constraints":[]}],"relationships":[{"from","to","cardinality","description"}]}`),
    user: compactSpec(spec, ["vision", "requirements", "features", "entities", "roles", "knowledge"]),
    schema: dataModelOutput,
    maxTokens: 16000,
  };
}

export function applyDataModel(input: ProjectSpec, out: z.infer<typeof dataModelOutput>) {
  const spec: ProjectSpec = JSON.parse(JSON.stringify(input));
  const dm = spec.dataModel;
  if (out.notes && !dm.notes) dm.notes = out.notes;
  for (const e of out.entities) {
    if (!e.name.trim()) continue;
    const ex = dm.entities.find((x) => same(x.name, e.name));
    if (ex) {
      if (ex.status === "approved") continue;
      for (const raw of e.attributes) {
        const a = parseAttribute(raw);
        if (a.name && !ex.attributes.some((x) => x.name === a.name)) ex.attributes.push(a);
      }
      continue;
    }
    const ent: Entity = { id: nextCode("ENT", dm.entities.map((x) => x.id), 2), name: e.name.replace(/[^A-Za-z0-9_]/g, ""), description: e.description, attributes: e.attributes.map(parseAttribute).filter((a) => a.name), indexes: e.indexes, constraints: e.constraints, status: "suggested", source: "ai" };
    dm.entities.push(ent);
  }
  for (const r of out.relationships) {
    const a = dm.entities.find((x) => same(x.name, r.from));
    const b = dm.entities.find((x) => same(x.name, r.to));
    if (!a || !b || dm.relationships.some((x) => x.from === a.id && x.to === b.id)) continue;
    dm.relationships.push({ id: nextCode("REL", dm.relationships.map((x) => x.id), 2), from: a.id, to: b.id, cardinality: r.cardinality, description: r.description, onDelete: "restrict" });
  }
  return spec;
}

export const uxOutput = z.object({
  navigation: s(), visualHierarchy: s(), layouts: s(), interactionPatterns: s(), microAnimations: s(), accessibility: s(), responsiveness: s(), loadingBehavior: s(), emptyStates: s(), errorHandling: s(),
  components: sl(60),
  screens: z.array(z.object({ name: s(200), route: s(300), roles: sl(10), purpose: s(1000), layout: s(1000), components: sl(30), features: sl(20), loadingState: s(600), emptyState: s(600), errorState: s(600), responsive: s(600), interactions: sl(20) })).max(60).catch([]).default([]),
});

export function uxTask(spec: ProjectSpec): AgentTask<z.infer<typeof uxOutput>> {
  return {
    role: "ux_specialist",
    system: systemPrompt("ux_specialist", `Especifique a experiência do produto: navegação, hierarquia visual, layouts, padrões de interação, microanimações, acessibilidade (WCAG 2.2 AA), responsividade, carregamento, estados vazios e tratamento de erros. Liste as telas com rota, perfis, propósito, layout, componentes, funcionalidades atendidas (use os IDs FT-xxx) e os estados de carregamento, vazio e erro. Seja específico para os perfis e funcionalidades deste projeto.
Formato: {"navigation","visualHierarchy","layouts","interactionPatterns","microAnimations","accessibility","responsiveness","loadingBehavior","emptyStates","errorHandling","components":[],"screens":[{"name","route","roles":[],"purpose","layout","components":[],"features":[],"loadingState","emptyState","errorState","responsive","interactions":[]}]}`),
    user: compactSpec(spec, ["vision", "roles", "features", "screens", "identity"]),
    schema: uxOutput,
    maxTokens: 16000,
  };
}

export function applyUx(input: ProjectSpec, out: z.infer<typeof uxOutput>, overwrite: boolean) {
  const spec: ProjectSpec = JSON.parse(JSON.stringify(input));
  const u = spec.ux;
  const keys = ["navigation", "visualHierarchy", "layouts", "interactionPatterns", "microAnimations", "accessibility", "responsiveness", "loadingBehavior", "emptyStates", "errorHandling"] as const;
  for (const k of keys) if (out[k]?.trim() && (overwrite || !u[k].trim())) u[k] = out[k].trim();
  if (out.components.length && (overwrite || !u.components.length)) u.components = out.components;
  for (const sc of out.screens) {
    if (!sc.name.trim()) continue;
    const ex = u.screens.find((x) => same(x.name, sc.name));
    if (ex && (ex.status === "approved" || !overwrite)) continue;
    const data = { name: sc.name, route: sc.route, roleIds: spec.roles.filter((r) => sc.roles.some((n) => same(n, r.name))).map((r) => r.id), purpose: sc.purpose, layout: sc.layout, components: sc.components, featureIds: sc.features.filter((f) => spec.features.some((x) => x.id === f)), loadingState: sc.loadingState, emptyState: sc.emptyState, errorState: sc.errorState, responsive: sc.responsive, interactions: sc.interactions, status: "suggested" as const };
    if (ex) Object.assign(ex, data);
    else u.screens.push({ id: nextCode("TEL", u.screens.map((x) => x.id)), ...data });
  }
  return spec;
}

export const flowsOutput = z.object({
  flows: z.array(z.object({ name: s(300), kind: z.enum(["main", "alternative", "exception", "automation", "integration"]).catch("main"), trigger: s(600), actor: s(200), preconditions: sl(10), steps: sl(30), alternatives: sl(15), exceptions: sl(15), validations: sl(15), postconditions: sl(10), features: sl(10) })).max(40).catch([]).default([]),
  businessRules: z.array(z.object({ title: s(400), description: s(1500), condition: s(800), action: s(800), exceptions: s(800) })).max(60).catch([]).default([]),
  stateMachines: z.array(z.object({ entity: s(120), states: sl(20), transitions: z.array(z.object({ from: s(120), to: s(120), event: s(300), guard: s(300) })).max(60).catch([]).default([]) })).max(20).catch([]).default([]),
});

export function flowsTask(spec: ProjectSpec): AgentTask<z.infer<typeof flowsOutput>> {
  return {
    role: "product_analyst",
    system: systemPrompt("product_analyst", `Documente regras de negócio (condição, ação, exceções), fluxos principais, alternativos, exceções e automações, com passos concretos e validações, e máquinas de estado das entidades com ciclo de vida. Referencie funcionalidades pelos IDs FT-xxx.
Formato: {"flows":[{"name","kind","trigger","actor","preconditions":[],"steps":[],"alternatives":[],"exceptions":[],"validations":[],"postconditions":[],"features":[]}],"businessRules":[{"title","description","condition","action","exceptions"}],"stateMachines":[{"entity","states":[],"transitions":[{"from","to","event","guard"}]}]}`),
    user: compactSpec(spec, ["vision", "requirements", "features", "entities", "roles"]),
    schema: flowsOutput,
    maxTokens: 16000,
  };
}

export function applyFlows(input: ProjectSpec, out: z.infer<typeof flowsOutput>, overwrite: boolean) {
  const spec: ProjectSpec = JSON.parse(JSON.stringify(input));
  for (const f of out.flows) {
    if (!f.name.trim()) continue;
    const ex = spec.flows.find((x) => same(x.name, f.name) && x.kind === f.kind);
    if (ex && (ex.status === "approved" || !overwrite)) continue;
    const data = { name: f.name, kind: f.kind, trigger: f.trigger, actor: f.actor, preconditions: f.preconditions, steps: f.steps, alternatives: f.alternatives, exceptions: f.exceptions, validations: f.validations, postconditions: f.postconditions, featureIds: f.features.filter((id) => spec.features.some((x) => x.id === id)), status: "suggested" as const };
    if (ex) Object.assign(ex, data);
    else spec.flows.push({ id: nextCode("FL", spec.flows.map((x) => x.id)), ...data });
  }
  for (const r of out.businessRules) {
    if (!r.title.trim() || spec.businessRules.some((x) => same(x.title, r.title))) continue;
    spec.businessRules.push({ id: nextCode("RNG", spec.businessRules.map((x) => x.id)), title: r.title, description: r.description, condition: r.condition, action: r.action, exceptions: r.exceptions, featureIds: [], status: "suggested", source: "ai" });
  }
  for (const m of out.stateMachines) {
    if (!m.entity.trim() || !m.states.length) continue;
    const ex = spec.stateMachines.find((x) => same(x.entity, m.entity));
    if (ex && !overwrite) continue;
    if (ex) Object.assign(ex, { states: m.states, transitions: m.transitions });
    else spec.stateMachines.push({ id: nextCode("SM", spec.stateMachines.map((x) => x.id), 2), entity: m.entity, states: m.states, transitions: m.transitions });
  }
  return spec;
}

export const acceptanceOutput = z.object({
  features: z.array(z.object({ id: s(40), acceptanceCriteria: sl(12), rules: sl(10), inputs: sl(10), processing: sl(10), outputs: sl(10) })).max(80).catch([]).default([]),
});

export function acceptanceTask(spec: ProjectSpec): AgentTask<z.infer<typeof acceptanceOutput>> {
  const targets = spec.features.filter((f) => f.status !== "discarded" && f.status !== "approved" && (!f.acceptanceCriteria.length || !f.inputs.length)).slice(0, 40);
  return {
    role: "qa_analyst",
    system: systemPrompt("qa_analyst", `Para cada funcionalidade, escreva critérios de aceitação verificáveis no formato "Dado ..., quando ..., então ...", incluindo caminho feliz, validação, permissão e erro. Complete regras, entradas, processamento e saídas quando estiverem vazios. Não altere o objetivo da funcionalidade.
Formato: {"features":[{"id","acceptanceCriteria":[],"rules":[],"inputs":[],"processing":[],"outputs":[]}]}`),
    user: JSON.stringify({ vision: spec.vision.solution.slice(0, 600), roles: spec.roles.map((r) => r.name), features: targets.map((f) => ({ id: f.id, name: f.name, goal: f.goal, actor: f.actor, rules: f.rules, inputs: f.inputs, outputs: f.outputs })) }),
    schema: acceptanceOutput,
    maxTokens: 16000,
  };
}

export function applyAcceptance(input: ProjectSpec, out: z.infer<typeof acceptanceOutput>) {
  const spec: ProjectSpec = JSON.parse(JSON.stringify(input));
  let updated = 0;
  for (const f of out.features) {
    const ex = spec.features.find((x) => x.id === f.id);
    if (!ex || ex.status === "approved") continue;
    if (!ex.acceptanceCriteria.length && f.acceptanceCriteria.length) ex.acceptanceCriteria = f.acceptanceCriteria;
    if (!ex.rules.length) ex.rules = f.rules;
    if (!ex.inputs.length) ex.inputs = f.inputs;
    if (!ex.processing.length) ex.processing = f.processing;
    if (!ex.outputs.length) ex.outputs = f.outputs;
    updated++;
  }
  return { spec, updated };
}

export const auditOutput = z.object({
  notes: s(8000),
  contradictions: sl(10),
});

export function auditTask(spec: ProjectSpec, localIssues: string[]): AgentTask<z.infer<typeof auditOutput>> {
  return {
    role: "qa_analyst",
    system: systemPrompt("qa_analyst", `Audite a especificação como um QA sênior. A auditoria automática já encontrou as pendências listadas; NÃO as repita. Procure problemas que regras automáticas não detectam: requisitos ambíguos ou não testáveis, regras de negócio incompletas, falhas de segurança previstas, problemas arquiteturais, lacunas entre requisitos, funcionalidades e telas, e contradições semânticas. Escreva "notes" em Markdown com seções curtas e itens acionáveis.
Formato: {"notes": string, "contradictions": [string]}`),
    user: `${compactSpec(spec, ["vision", "requirements", "roles", "features", "architecture", "entities", "screens", "constraints"])}\n\nPendências já detectadas:\n${localIssues.slice(0, 60).join("\n")}`,
    schema: auditOutput,
    maxTokens: 12000,
  };
}

export const identityOutput = z.object({
  visualName: s(200), concept: s(), personality: sl(8), positioning: s(2000), graphicStyle: s(1000),
  primary: z.array(colorSchema).max(4).catch([]).default([]),
  secondary: z.array(colorSchema).max(4).catch([]).default([]),
  accent: z.array(colorSchema).max(4).catch([]).default([]),
  neutral: z.array(colorSchema).max(8).catch([]).default([]),
  headingFont: s(120), bodyFont: s(120), typographyNotes: s(1000), iconStyle: s(1000), illustrationStyle: s(1000), componentStyle: s(1000), buttonStyle: s(1000), cardStyle: s(1000),
  radius: z.number().min(0).max(48).catch(12).default(12),
  shadowStyle: s(600), gradients: s(1000), textures: s(1000), decorativeElements: s(1000), motionStyle: s(1000), backgroundStyle: s(1000), artDirection: s(),
  logoRules: sl(10), mandatoryElements: sl(10), forbiddenElements: sl(10), applicationExamples: sl(10), consistencyRules: sl(10),
});

export function identityTask(spec: ProjectSpec, hints: { personality: string[]; notes: string }): AgentTask<z.infer<typeof identityOutput>> {
  return {
    role: "brand_designer",
    system: systemPrompt("brand_designer", `Proponha uma identidade visual ORIGINAL para o produto (não use a identidade da CK nem de marcas existentes). Defina conceito, personalidade, posicionamento, estilo gráfico, paletas com HEX (#RRGGBB) e papel de cada cor, tipografia (famílias disponíveis no Google Fonts), ícones, ilustrações, componentes, botões, cartões, raio, sombras, gradientes, texturas, decoração, movimento, fundos, direção de arte, regras de logotipo, elementos obrigatórios e proibidos, exemplos de aplicação e regras de consistência. Garanta contraste WCAG AA entre texto e fundo. Se houver personagens, a identidade deve acomodá-los.
Formato: {"visualName","concept","personality":[],"positioning","graphicStyle","primary":[{"name","hex","role"}],"secondary":[...],"accent":[...],"neutral":[...],"headingFont","bodyFont","typographyNotes","iconStyle","illustrationStyle","componentStyle","buttonStyle","cardStyle","radius":number,"shadowStyle","gradients","textures","decorativeElements","motionStyle","backgroundStyle","artDirection","logoRules":[],"mandatoryElements":[],"forbiddenElements":[],"applicationExamples":[],"consistencyRules":[]}`),
    user: `${compactSpec(spec, ["vision", "roles", "identity", "knowledge"])}\n\nPersonalidade desejada: ${hints.personality.join(", ") || "não informada"}\nObservações: ${hints.notes || "nenhuma"}`,
    schema: identityOutput,
    maxTokens: 12000,
  };
}

export function applyIdentity(input: ProjectSpec, out: z.infer<typeof identityOutput>, hints: { personality: string[] }) {
  const spec: ProjectSpec = JSON.parse(JSON.stringify(input));
  const base = generateIdentity(spec, { personality: hints.personality });
  const merged = identitySchema.parse({
    ...base,
    ...Object.fromEntries(Object.entries(out).filter(([, v]) => (Array.isArray(v) ? v.length : typeof v === "string" ? v.trim() : v !== undefined))),
    mode: "generated",
    characters: spec.identity.characters,
    logoAssetIds: spec.identity.logoAssetIds,
    referenceAssetIds: spec.identity.referenceAssetIds,
    libraryId: spec.identity.libraryId,
    approved: false,
  });
  spec.identity = merged;
  return spec;
}

export const characterOutput = z.object({
  description: s(), role: s(1000), personality: sl(10), traits: sl(15), expressions: sl(15), poses: sl(15), outfits: sl(10), accessories: sl(10), artStyle: s(1000), proportions: s(1000), silhouette: s(1000), allowedUses: sl(10), forbiddenUses: sl(10), consistencyRules: sl(10),
});

export function characterTask(spec: ProjectSpec, characterId: string, referenceNotes: string[]): AgentTask<z.infer<typeof characterOutput>> {
  const c = spec.identity.characters.find((x) => x.id === characterId);
  return {
    role: "brand_designer",
    system: systemPrompt("brand_designer", `Complete a ficha técnica do personagem/mascote para orientar ferramentas externas de geração de imagem SEM descaracterizá-lo. Preserve tudo que o usuário já definiu; preencha apenas lacunas e detalhe expressões, poses, proporções, silhueta, aplicações permitidas e proibidas e regras de consistência. As imagens de referência enviadas pelo usuário são a fonte da verdade: não proponha mudanças de aparência.
Formato: {"description","role","personality":[],"traits":[],"expressions":[],"poses":[],"outfits":[],"accessories":[],"artStyle","proportions","silhouette","allowedUses":[],"forbiddenUses":[],"consistencyRules":[]}`),
    user: JSON.stringify({ product: spec.vision.name || spec.vision.solution.slice(0, 300), identity: { concept: spec.identity.concept, personality: spec.identity.personality }, character: c, referenceNotes }),
    schema: characterOutput,
    maxTokens: 8000,
  };
}

export function applyCharacter(input: ProjectSpec, characterId: string, out: z.infer<typeof characterOutput>) {
  const spec: ProjectSpec = JSON.parse(JSON.stringify(input));
  const c = spec.identity.characters.find((x) => x.id === characterId);
  if (!c) return spec;
  for (const [k, v] of Object.entries(out)) {
    const key = k as keyof typeof c;
    const cur = c[key];
    if (Array.isArray(cur) && Array.isArray(v) && !cur.length) (c as Record<string, unknown>)[key] = v;
    else if (typeof cur === "string" && typeof v === "string" && !cur.trim()) (c as Record<string, unknown>)[key] = v;
  }
  return spec;
}

export const documentOutput = z.object({ content: z.string().max(400000) });

export function documentTask(title: string, content: string, instruction: string): AgentTask<z.infer<typeof documentOutput>> {
  return {
    role: "technical_writer",
    system: systemPrompt("technical_writer", `Revise o documento Markdown conforme a instrução do usuário, mantendo identificadores (RF-001, FT-001, etc.), tabelas e fatos. Não invente requisitos. Retorne o documento completo revisado.
Formato: {"content": string}`),
    user: `Documento: ${title}\nInstrução: ${instruction}\n\n${content.slice(0, 120000)}`,
    schema: documentOutput,
    maxTokens: 32000,
  };
}
