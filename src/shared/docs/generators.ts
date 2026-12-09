import { agentRules as profileRules, profileConstraints, profileLines } from "../academic";
import type { Character, Color, Entity, Feature, ProjectSpec, Requirement } from "../schema";
import { documents, FRAMEWORK_NAME, statusLabels } from "../methodology";
import { dimensionById } from "../discovery/dimensions";
import { auditSpec } from "../audit";
import { designTokens } from "../identity";
import { topoOrder } from "../engineering";
import { NONE, bullets, code, join, mermaidId, numbered, table, text } from "./md";

export interface DocContext {
  project: { id: string; name: string; revision: number; templateId: string; updatedAt: string };
  spec: ProjectSpec;
  assets: Array<{ id: string; name: string; kind: string; label: string; notes: string; path: string }>;
  generatedAt?: string;
}

export interface GeneratedDoc {
  key: string;
  path: string;
  title: string;
  content: string;
  edited: boolean;
}

const L = statusLabels;

function header(ctx: DocContext, title: string, purpose: string): string {
  const date = (ctx.generatedAt ?? new Date().toISOString()).slice(0, 10);
  return join(
    `# ${title}: ${ctx.project.name}`,
    `> ${purpose}`,
    table(["Campo", "Valor"], [["Projeto", ctx.project.name], ["Versão da especificação", `v${ctx.project.revision}`], ["Gerado em", date], ["Metodologia", FRAMEWORK_NAME], ["Ferramenta", "CK Product Maker (CK Group)"]]),
  );
}

const statusLegend = "Legenda de status: **Aprovado** (decisão validada pelo responsável), **Rascunho** (registrado, ainda não validado), **Sugerido** (proposto pelo sistema ou pela IA, não é requisito aprovado), **Exige validação** (precisa de confirmação explícita), **Descartado** (fora do projeto).";

const active = <T extends { status: string }>(items: T[]) => items.filter((i) => i.status !== "discarded");

function roleName(spec: ProjectSpec, id: string) {
  return spec.roles.find((r) => r.id === id)?.name ?? id;
}

function featureName(spec: ProjectSpec, id: string) {
  const f = spec.features.find((x) => x.id === id);
  return f ? `${f.id} ${f.name}` : id;
}

function moduleOf(spec: ProjectSpec, f: Feature) {
  return spec.modules.find((m) => m.id === f.moduleId)?.name ?? "Sem módulo";
}

function entityName(spec: ProjectSpec, id: string) {
  return spec.dataModel.entities.find((e) => e.id === id)?.name ?? id;
}

export function visionDoc(ctx: DocContext): string {
  const { spec } = ctx;
  const v = spec.vision;
  const confirmed = spec.knowledge.filter((k) => k.status === "confirmed");
  const byDim = new Map<string, string[]>();
  for (const k of confirmed) byDim.set(k.dimension, [...(byDim.get(k.dimension) ?? []), k.statement]);
  const knowledgeSections = [...byDim.entries()].map(([d, items]) => `### ${dimensionById.get(d)?.label ?? (d === "suggestion" ? "Sugestões aceitas" : d)}\n\n${bullets(items)}`).join("\n\n");
  return join(
    header(ctx, "Visão do projeto", "Documento da fase 01 (Concepção). Define o que será construído, para quem e por quê."),
    "## 1. Resumo",
    text(v.solution ? `**${v.name || ctx.project.name}** é ${v.productType ? `um(a) ${v.productType.toLowerCase()} que` : "um produto que"} ${v.solution.charAt(0).toLowerCase()}${v.solution.slice(1)}` : ""),
    profileLines(spec).length ? `**Perfil do projeto**\n\n${bullets(profileLines(spec))}` : "",
    "## 2. Problema",
    text(v.problem),
    "## 3. Solução proposta",
    text(v.solution),
    "## 4. Público-alvo",
    text(v.audience),
    "## 5. Contexto de utilização",
    text(v.context),
    "## 6. Objetivo principal",
    text(v.mainGoal),
    "### Indicadores de sucesso",
    text(v.successMetrics),
    "## 7. Diferenciais",
    text(v.differentiators),
    "## 8. Resultado esperado",
    text(v.expectedOutcome),
    "## 9. Tipo de produto",
    text(v.productType),
    "## 10. Modelo de negócio",
    text(v.businessModel),
    "## 11. Conhecimento confirmado na descoberta",
    knowledgeSections || NONE,
    "## 12. Informações que exigem validação",
    bullets(spec.knowledge.filter((k) => k.status === "needs_validation" || k.status === "suggested").map((k) => `${k.id} (${L.knowledge[k.status]}): ${k.statement}`), "_Nenhuma._"),
    "## 13. Pendências",
    bullets(spec.knowledge.filter((k) => k.status === "pending").map((k) => `${k.id}: ${k.statement}`), "_Nenhuma._"),
    "## 14. Riscos identificados",
    table(["ID", "Risco", "Impacto", "Probabilidade", "Mitigação", "Status"], active(spec.risks.map((r) => ({ ...r, status: r.status === "discarded" ? "discarded" : r.status }))).map((r) => [r.id, r.description, r.impact, r.likelihood, r.mitigation, r.status])),
    "## 15. Decisões registradas",
    table(["ID", "Decisão", "Status", "Justificativa"], spec.decisions.map((d) => [d.id, d.title, L.decision[d.status], d.rationale])),
  );
}

function reqTable(spec: ProjectSpec, list: Requirement[]) {
  return table(["ID", "Requisito", "Prioridade", "Status", "Origem"], list.map((r) => [r.id, r.title, r.priority, L.item[r.status], L.source[r.source]]));
}

function reqDetails(spec: ProjectSpec, list: Requirement[]) {
  return list
    .map((r) =>
      join(
        `#### ${r.id}: ${r.title}`,
        r.description && r.description !== r.title ? r.description : "",
        r.rationale ? `**Justificativa:** ${r.rationale}` : "",
        r.roleIds.length ? `**Perfis:** ${r.roleIds.map((id) => roleName(spec, id)).join(", ")}` : "",
        r.featureIds.length ? `**Funcionalidades:** ${r.featureIds.map((id) => featureName(spec, id)).join(", ")}` : "",
        r.acceptanceCriteria.length ? `**Critérios de aceitação:**\n${bullets(r.acceptanceCriteria)}` : "",
      ).trim(),
    )
    .join("\n\n");
}

export function requirementsDoc(ctx: DocContext): string {
  const { spec } = ctx;
  const reqs = active(spec.requirements);
  const groups: Array<[Requirement["type"], string]> = [
    ["functional", "Requisitos funcionais (RF)"],
    ["non_functional", "Requisitos não funcionais (RNF)"],
    ["business_rule", "Regras de negócio (RN)"],
    ["security", "Requisitos de segurança (RS)"],
    ["accessibility", "Requisitos de acessibilidade (RA)"],
    ["integration", "Integrações (RI)"],
    ["constraint", "Restrições (RC)"],
  ];
  const roles = active(spec.roles);
  return join(
    header(ctx, "Requisitos", "Documento da fase 02 (Descoberta e requisitos). Cada requisito possui identificador único e status de aprovação."),
    statusLegend,
    "## 1. Resumo",
    table(["Tipo", "Total", "Aprovados", "Pendentes de aprovação"], groups.map(([t, label]) => {
      const l = reqs.filter((r) => r.type === t);
      return [label, String(l.length), String(l.filter((r) => r.status === "approved").length), String(l.filter((r) => r.status !== "approved").length)];
    })),
    ...groups.flatMap(([t, label], i) => {
      const l = reqs.filter((r) => r.type === t);
      return [`## ${i + 2}. ${label}`, reqTable(spec, l), l.length ? reqDetails(spec, l) : ""];
    }),
    `## ${groups.length + 2}. Perfis de usuário e permissões`,
    roles.length
      ? roles.map((r) => join(`### ${r.id}: ${r.name} (${L.item[r.status]})`, text(r.description, ""), `**Pode:**\n${bullets(r.permissions)}`, r.restrictions.length ? `**Não pode:**\n${bullets(r.restrictions)}` : "").trim()).join("\n\n")
      : NONE,
    `## ${groups.length + 3}. Jornadas dos usuários`,
    spec.journeys.length ? spec.journeys.map((j) => join(`### ${j.id}: ${j.name}`, `**Perfil:** ${roleName(spec, j.roleId) || "-"}`, `**Objetivo:** ${text(j.goal)}`, numbered(j.steps), j.painPoints.length ? `**Pontos de atenção:**\n${bullets(j.painPoints)}` : "").trim()).join("\n\n") : NONE,
    `## ${groups.length + 4}. Casos de uso`,
    spec.useCases.length
      ? spec.useCases.map((u) => join(`### ${u.id}: ${u.name}`, `**Ator:** ${text(u.actor)}`, `**Pré-condições:**\n${bullets(u.preconditions)}`, `**Fluxo principal:**\n${numbered(u.mainFlow)}`, `**Fluxos alternativos:**\n${bullets(u.alternativeFlows)}`, `**Pós-condições:**\n${bullets(u.postconditions)}`, u.requirementIds.length ? `**Requisitos:** ${u.requirementIds.join(", ")}` : "").trim()).join("\n\n")
      : NONE,
    `## ${groups.length + 5}. Restrições gerais`,
    bullets([...profileConstraints(spec.profile), ...spec.constraints]),
    `## ${groups.length + 6}. Dependências`,
    bullets(spec.dependencies),
    `## ${groups.length + 7}. Rastreabilidade`,
    table(["Requisito", "Funcionalidades", "Perfis"], reqs.map((r) => [r.id, r.featureIds.join(", ") || spec.features.filter((f) => f.requirementIds.includes(r.id)).map((f) => f.id).join(", "), r.roleIds.map((id) => roleName(spec, id)).join(", ")])),
  );
}

function featureBlock(spec: ProjectSpec, f: Feature): string {
  return join(
    `### ${f.id}: ${f.name}`,
    table(["Campo", "Valor"], [["Módulo", moduleOf(spec, f)], ["Usuário responsável", f.actor], ["Prioridade", L.priority[f.priority]], ["Complexidade estimada", f.complexity], ["Entrega", L.release[f.release]], ["Status", L.item[f.status]], ["Requisitos relacionados", f.requirementIds.join(", ")]]),
    `**Objetivo:** ${text(f.goal)}`,
    f.description && f.description !== f.goal ? `**Descrição:** ${f.description}` : "",
    `**Regras:**\n${bullets(f.rules)}`,
    `**Entradas:**\n${bullets(f.inputs)}`,
    `**Processamento:**\n${numbered(f.processing)}`,
    `**Saídas:**\n${bullets(f.outputs)}`,
    `**Dependências:**\n${bullets(f.dependencies.map((d) => featureName(spec, d)), "_Nenhuma._")}`,
    `**Critérios de aceitação:**\n${bullets(f.acceptanceCriteria, "_Pendente: definir critérios verificáveis antes da implementação._")}`,
  ).trim();
}

export function scopeDoc(ctx: DocContext): string {
  const { spec } = ctx;
  const feats = active(spec.features);
  const rel = (r: Feature["release"]) => feats.filter((f) => f.release === r).sort((a, b) => a.priority.localeCompare(b.priority));
  const relTable = (list: Feature[]) => table(["ID", "Funcionalidade", "Módulo", "Prioridade", "Complexidade", "Status"], list.map((f) => [f.id, f.name, moduleOf(spec, f), f.priority, f.complexity, L.item[f.status]]));
  const modules = [...spec.modules, ...(feats.some((f) => !f.moduleId) ? [{ id: "", name: "Sem módulo", description: "Funcionalidades ainda não associadas a um módulo." }] : [])];
  return join(
    header(ctx, "Escopo do produto", "Documento da fase 03 (Escopo e funcionalidades). Organiza o produto em módulos e define o recorte de cada entrega."),
    "## 1. Classificação de prioridade",
    table(["Prioridade", "Significado"], [["P0", "Indispensável: sem ela o produto não cumpre seu objetivo."], ["P1", "Importante: agrega valor significativo, mas o produto funciona sem ela."], ["P2", "Complementar: melhora a experiência."], ["P3", "Futura possibilidade: registrada para avaliação posterior."]]),
    "## 2. Módulos",
    table(["ID", "Módulo", "Descrição", "Funcionalidades"], modules.map((m) => [m.id || "-", m.name, m.description, String(feats.filter((f) => f.moduleId === m.id).length)])),
    "## 3. Recorte de entregas",
    `### MVP (${rel("mvp").length})`,
    relTable(rel("mvp")),
    `### Versão posterior (${rel("next").length})`,
    relTable(rel("next")),
    `### Funcionalidades futuras (${rel("future").length})`,
    relTable(rel("future")),
    "## 4. Detalhamento por módulo",
    modules.map((m) => {
      const list = feats.filter((f) => f.moduleId === m.id);
      return list.length ? join(`## Módulo: ${m.name}`, text(m.description, ""), ...list.map((f) => featureBlock(spec, f))).trim() : "";
    }).filter(Boolean).join("\n\n") || NONE,
    "## 5. Fora do escopo",
    bullets(spec.features.filter((f) => f.status === "discarded").map((f) => `${f.id}: ${f.name}`), "_Nenhuma funcionalidade descartada._"),
  );
}

export function architectureDoc(ctx: DocContext): string {
  const { spec } = ctx;
  const a = spec.architecture;
  const hasMobile = a.stack.some((s) => s.layer === "Mobile");
  const diagram = [
    "flowchart LR",
    "  U[Usuários] --> W[Frontend web]",
    hasMobile ? "  U --> M[App mobile]" : "",
    "  W --> A[API / Backend]",
    hasMobile ? "  M --> A" : "",
    "  A --> D[(Banco de dados)]",
    a.fileStorage && !/nao ha upload|não há upload/i.test(a.fileStorage) ? "  A --> S[(Armazenamento de arquivos)]" : "",
    ...a.integrations.split("\n").filter((l) => l.includes(":")).slice(0, 6).map((l, i) => `  A --> I${i}[${l.split(":")[0].replace(/[[\]]/g, "")}]`),
  ].filter(Boolean).join("\n");
  const sec = (title: string, value: string) => `## ${title}\n\n${text(value)}`;
  return join(
    header(ctx, "Arquitetura", "Documento da fase 04 (Arquitetura). Descreve a solução técnica recomendada e o motivo de cada escolha."),
    "## 1. Estilo arquitetural",
    `**${text(a.style)}**`,
    "### Justificativa",
    text(a.rationale),
    "## 2. Visão geral",
    code("mermaid", diagram),
    sec("3. Frontend", a.frontend),
    sec("4. Backend", a.backend),
    sec("5. Banco de dados", a.database),
    sec("6. Autenticação", a.authentication),
    sec("7. Autorização", a.authorization),
    sec("8. APIs", a.apis),
    sec("9. Integrações", a.integrations),
    sec("10. Armazenamento de arquivos", a.fileStorage),
    sec("11. Serviços externos", a.externalServices),
    sec("12. Estratégia de implantação", a.deployment),
    sec("13. Segurança", a.security),
    sec("14. Escalabilidade", a.scalability),
    sec("15. Observabilidade", a.observability),
    "## 16. Estrutura de diretórios",
    a.directoryStructure ? code("text", a.directoryStructure) : NONE,
    "## 17. Decisões arquiteturais",
    table(["ID", "Decisão", "Status", "Justificativa", "Alternativas"], spec.decisions.filter((d) => d.phase === "architecture" || d.phase === "modeling").map((d) => [d.id, d.title, L.decision[d.status], d.rationale, d.alternatives])),
    "## 18. Restrições técnicas",
    bullets(a.restrictions, "_Nenhuma restrição técnica registrada._"),
  );
}

export function stackDoc(ctx: DocContext): string {
  const a = ctx.spec.architecture;
  return join(
    header(ctx, "Stack tecnológica", "Documento da fase 04. Tecnologias recomendadas por camada, com justificativa e status de aprovação."),
    statusLegend,
    "## 1. Tecnologias por camada",
    table(["ID", "Camada", "Tecnologia", "Justificativa", "Alternativas", "Obrigatória", "Status"], active(a.stack).map((s) => [s.id, s.layer, s.technology, s.rationale, s.alternatives, s.mandatory ? "Sim" : "Não", L.item[s.status]])),
    "## 2. Tecnologias obrigatórias",
    bullets(a.mandatoryTechnologies, "_Nenhuma tecnologia obrigatória informada._"),
    "## 3. Preferências informadas",
    bullets(a.preferences, "_Nenhuma preferência informada._"),
    "## 4. Regras para alteração da stack",
    bullets(["Tecnologias com status Aprovado não podem ser substituídas sem autorização explícita registrada em decisão.", "Novas dependências exigem justificativa: problema resolvido, alternativa nativa avaliada e impacto no bundle ou na manutenção.", "Versões principais devem ser fixadas no gerenciador de pacotes."]),
  );
}

const sqlType = (t: string) => ({ uuid: "UUID", string: "VARCHAR(255)", text: "TEXT", int: "INTEGER", integer: "INTEGER", bigint: "BIGINT", decimal: "NUMERIC(14,2)", number: "NUMERIC", float: "DOUBLE PRECISION", boolean: "BOOLEAN", bool: "BOOLEAN", datetime: "TIMESTAMPTZ", timestamp: "TIMESTAMPTZ", date: "DATE", time: "TIME", json: "JSONB", enum: "TEXT" })[t.toLowerCase()] ?? "TEXT";

function tableName(e: Entity) {
  return e.name.normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/([a-z])([A-Z])/g, "$1_$2").replace(/[^A-Za-z0-9_]/g, "_").toLowerCase();
}

export function ddl(spec: ProjectSpec): string {
  const ents = active(spec.dataModel.entities);
  const out: string[] = [];
  for (const e of ents) {
    const cols = e.attributes.map((a) => {
      const parts = [`  ${a.name} ${sqlType(a.type)}`];
      if (a.name === "id") parts.push(a.type === "uuid" ? "PRIMARY KEY DEFAULT gen_random_uuid()" : "PRIMARY KEY");
      else {
        if (a.required) parts.push("NOT NULL");
        if (a.unique) parts.push("UNIQUE");
        if (a.defaultValue) parts.push(`DEFAULT ${a.defaultValue}`);
      }
      return parts.join(" ");
    });
    for (const r of spec.dataModel.relationships.filter((x) => x.to === e.id && (x.cardinality === "1:N" || x.cardinality === "1:1"))) {
      const parent = ents.find((x) => x.id === r.from);
      if (!parent) continue;
      const fk = e.attributes.find((a) => a.name === `${tableName(parent)}_id` || a.name.replace(/_id$/, "") === tableName(parent).replace(/_/g, ""));
      if (fk) cols.push(`  FOREIGN KEY (${fk.name}) REFERENCES ${tableName(parent)}(id) ON DELETE ${r.onDelete.replace("_", " ").toUpperCase()}`);
    }
    out.push(`CREATE TABLE ${tableName(e)} (\n${cols.join(",\n")}\n);`);
    for (const idx of e.indexes) if (!e.attributes.find((a) => a.name === idx)?.unique) out.push(`CREATE INDEX idx_${tableName(e)}_${idx.replace(/[^a-z0-9_]/gi, "_")} ON ${tableName(e)} (${idx});`);
  }
  return out.join("\n\n");
}

export function erMermaid(spec: ProjectSpec): string {
  const ents = active(spec.dataModel.entities);
  const ids = new Set(ents.map((e) => e.id));
  const card = { "1:1": "||--||", "1:N": "||--o{", "N:1": "}o--||", "N:N": "}o--o{" } as const;
  return [
    "erDiagram",
    ...spec.dataModel.relationships.filter((r) => ids.has(r.from) && ids.has(r.to)).map((r) => `  ${mermaidId(entityName(spec, r.from))} ${card[r.cardinality]} ${mermaidId(entityName(spec, r.to))} : "${(r.description || "relaciona").replace(/"/g, "'").slice(0, 40)}"`),
    ...ents.map((e) => `  ${mermaidId(e.name)} {\n${e.attributes.map((a) => `    ${mermaidId(a.type)} ${mermaidId(a.name)}${a.name === "id" ? " PK" : /_id$/.test(a.name) ? " FK" : ""}`).join("\n")}\n  }`),
  ].join("\n");
}

export function dataModelDoc(ctx: DocContext): string {
  const { spec } = ctx;
  const ents = active(spec.dataModel.entities);
  const er = erMermaid(spec);
  return join(
    header(ctx, "Modelo de dados", "Documento da fase 05 (Modelagem). Entidades, atributos, relacionamentos, restrições e estrutura inicial do banco."),
    "## 1. Diagrama entidade-relacionamento",
    ents.length ? code("mermaid", er) : NONE,
    "## 2. Entidades",
    ents.map((e) => join(`### ${e.id}: ${e.name} (${L.item[e.status]})`, text(e.description, ""), table(["Atributo", "Tipo", "Obrigatório", "Único", "Padrão", "Descrição"], e.attributes.map((a) => [a.name, a.type, a.required ? "Sim" : "Não", a.unique ? "Sim" : "Não", a.defaultValue, a.description])), e.indexes.length ? `**Índices:** ${e.indexes.join(", ")}` : "", e.constraints.length ? `**Restrições:**\n${bullets(e.constraints)}` : "").trim()).join("\n\n") || NONE,
    "## 3. Relacionamentos",
    table(["ID", "De", "Para", "Cardinalidade", "Ao excluir", "Descrição"], spec.dataModel.relationships.map((r) => [r.id, entityName(spec, r.from), entityName(spec, r.to), r.cardinality, r.onDelete, r.description])),
    "## 4. Regras de integridade",
    bullets([
      "Toda tabela possui chave primária id.",
      "Chaves estrangeiras com índice e ação de exclusão explícita (restrict por padrão).",
      "Valores monetários em NUMERIC, nunca em ponto flutuante.",
      "Datas e horas em TIMESTAMPTZ (UTC), convertidas para o fuso do usuário apenas na exibição.",
      ...(ents.some((e) => e.attributes.some((a) => /organizacao_id|escola_id|empresa_id|clinica_id|loja_id/.test(a.name))) ? ["Toda consulta a tabelas de domínio filtra pelo identificador da organização; políticas RLS reforçam o isolamento."] : []),
      ...ents.flatMap((e) => e.constraints.map((c) => `${e.name}: ${c}`)),
    ]),
    "## 5. Observações",
    text(spec.dataModel.notes, "_Sem observações adicionais._"),
    "## 6. Estrutura inicial (PostgreSQL)",
    ents.length ? code("sql", ddl(spec)) : NONE,
  );
}

export function uxDoc(ctx: DocContext): string {
  const { spec } = ctx;
  const u = spec.ux;
  const id = spec.identity;
  return join(
    header(ctx, "Especificação UX/UI", "Documento da fase 06 (Experiência e interface). A identidade visual está em identity/VISUAL_IDENTITY_BRIEF.md e identity/design-tokens.json."),
    "## 1. Estrutura de navegação",
    text(u.navigation),
    "## 2. Hierarquia visual",
    text(u.visualHierarchy),
    "## 3. Layouts",
    text(u.layouts),
    "## 4. Mapa de telas",
    table(["ID", "Tela", "Rota", "Perfis", "Funcionalidades", "Status"], active(u.screens).map((s) => [s.id, s.name, s.route, s.roleIds.map((r) => roleName(spec, r)).join(", ") || "Todos", s.featureIds.join(", "), L.item[s.status]])),
    "## 5. Telas",
    active(u.screens).map((s) => join(`### ${s.id}: ${s.name}`, `**Rota:** \`${s.route || "-"}\``, `**Propósito:** ${text(s.purpose)}`, `**Layout:** ${text(s.layout)}`, `**Componentes:**\n${bullets(s.components)}`, `**Interações:**\n${bullets(s.interactions)}`, table(["Estado", "Comportamento"], [["Carregando", s.loadingState], ["Vazio", s.emptyState], ["Erro", s.errorState], ["Responsivo", s.responsive]])).trim()).join("\n\n") || NONE,
    "## 6. Componentes",
    bullets(u.components),
    "## 7. Padrões de interação",
    text(u.interactionPatterns),
    "## 8. Microanimações",
    text(u.microAnimations),
    "## 9. Acessibilidade",
    text(u.accessibility),
    "## 10. Responsividade",
    text(u.responsiveness),
    "## 11. Comportamento de carregamento",
    text(u.loadingBehavior),
    "## 12. Estados vazios",
    text(u.emptyStates),
    "## 13. Tratamento de erros",
    text(u.errorHandling),
    "## 14. Aplicação da identidade visual",
    id.primary.length ? `Aplicar os tokens de identity/design-tokens.json. Tipografia: ${id.headingFont || "-"} (títulos) e ${id.bodyFont || "-"} (textos). Raio base: ${id.radius} px. Estilo de componentes: ${id.componentStyle || "-"}` : "_Identidade visual ainda não definida._",
  );
}

export function flowsDoc(ctx: DocContext): string {
  const { spec } = ctx;
  const rules = active(spec.businessRules);
  const reqRules = active(spec.requirements).filter((r) => r.type === "business_rule" && !rules.some((b) => b.title === r.title));
  return join(
    header(ctx, "Regras de negócio e fluxos", "Documento da fase 07 (Regras e fluxos). Fluxos principais, alternativos, exceções, validações e transições de estado."),
    "## 1. Regras de negócio",
    table(["ID", "Regra", "Condição", "Ação", "Exceções", "Status"], [...rules.map((r) => [r.id, r.title, r.condition, r.action, r.exceptions, L.item[r.status]]), ...reqRules.map((r) => [r.id, r.title, "", "", "", L.item[r.status]])]),
    "## 2. Fluxos",
    active(spec.flows).map((f) => join(
      `### ${f.id}: ${f.name} (${({ main: "principal", alternative: "alternativo", exception: "exceção", automation: "automação", integration: "integração" } as const)[f.kind]})`,
      `**Gatilho:** ${text(f.trigger)}  \n**Ator:** ${text(f.actor)}  \n**Funcionalidades:** ${f.featureIds.map((id) => featureName(spec, id)).join(", ") || "-"}`,
      `**Pré-condições:**\n${bullets(f.preconditions)}`,
      `**Passos:**\n${numbered(f.steps)}`,
      `**Fluxos alternativos:**\n${bullets(f.alternatives, "_Nenhum._")}`,
      `**Exceções:**\n${bullets(f.exceptions, "_Nenhuma documentada._")}`,
      `**Validações:**\n${bullets(f.validations)}`,
      `**Pós-condições:**\n${bullets(f.postconditions)}`,
      f.steps.length > 1 ? code("mermaid", ["flowchart TD", ...f.steps.map((s, i) => `  S${i}["${s.replace(/"/g, "'").slice(0, 60)}"]`), ...f.steps.slice(1).map((_, i) => `  S${i} --> S${i + 1}`)].join("\n")) : "",
    ).trim()).join("\n\n") || NONE,
    "## 3. Estados e transições",
    spec.stateMachines.map((m) => join(`### ${m.entity}`, `**Estados:** ${m.states.join(", ")}`, table(["De", "Para", "Evento", "Condição"], m.transitions.map((t) => [t.from, t.to, t.event, t.guard])), code("mermaid", ["stateDiagram-v2", `  [*] --> ${mermaidId(m.states[0] ?? "inicio")}`, ...m.transitions.map((t) => `  ${mermaidId(t.from)} --> ${mermaidId(t.to)} : ${t.event.replace(/:/g, " ").slice(0, 50)}`)].join("\n"))).trim()).join("\n\n") || NONE,
    "## 4. Comunicação entre módulos",
    bullets(spec.modules.map((m) => {
      const deps = new Set(active(spec.features).filter((f) => f.moduleId === m.id).flatMap((f) => f.dependencies.map((d) => spec.features.find((x) => x.id === d || x.name === d)?.moduleId).filter((x): x is string => !!x && x !== m.id)));
      return deps.size ? `${m.name} depende de: ${[...deps].map((d) => spec.modules.find((x) => x.id === d)?.name ?? d).join(", ")}` : `${m.name}: sem dependências diretas registradas.`;
    })),
  );
}

export function roadmapDoc(ctx: DocContext): string {
  const { spec } = ctx;
  const rm = spec.roadmap;
  const order = rm.implementationOrder.length ? rm.implementationOrder : topoOrder(rm.epics);
  const allTasks = new Map(rm.epics.flatMap((e) => e.stories.flatMap((s) => s.tasks.map((t) => [t.id, t] as const))));
  return join(
    header(ctx, "Roadmap de desenvolvimento", "Documento da fase 08 (Planejamento). Cada tarefa é específica o suficiente para um agente de programação executar sem adivinhar comportamentos."),
    "## 1. Estratégia",
    text(rm.strategy),
    "## 2. Épicos",
    table(["Ordem", "ID", "Épico", "Objetivo", "Histórias", "Tarefas"], rm.epics.map((e) => [String(e.order === 999 ? "Final" : e.order), e.id, e.name, e.goal, String(e.stories.length), String(e.stories.reduce((s, x) => s + x.tasks.length, 0))])),
    "## 3. Histórias e tarefas",
    rm.epics.map((e) => join(
      `## Épico ${e.id}: ${e.name}`,
      text(e.goal, ""),
      ...e.stories.map((s) => join(
        `### ${s.id}: Como ${s.asA}, quero ${s.iWant}, para que ${s.soThat}.`,
        `**Prioridade:** ${s.priority}${s.featureIds.length ? `  \n**Funcionalidades:** ${s.featureIds.map((id) => featureName(spec, id)).join(", ")}` : ""}`,
        `**Critérios de aceitação:**\n${bullets(s.acceptanceCriteria, "_Ver funcionalidade relacionada._")}`,
        ...s.tasks.map((t) => join(`#### ${t.id}: ${t.title}`, `Tipo: ${t.type} · Estimativa: ${t.estimate || "-"} · Depende de: ${t.dependencies.join(", ") || "nenhuma"}`, t.description, t.subtasks.length ? `**Subtarefas:**\n${bullets(t.subtasks.map((x) => `[ ] ${x}`))}` : "", `**Critérios de conclusão:**\n${bullets(t.doneCriteria)}`).trim()),
      ).trim()),
    ).trim()).join("\n\n") || NONE,
    "## 4. Ordem de implementação",
    numbered(order.map((id) => `${id}: ${allTasks.get(id)?.title ?? ""}`)),
    "## 5. Estratégia de testes",
    text(rm.testStrategy),
    "## 6. Definição de pronto",
    bullets(rm.definitionOfDone),
  );
}

export function validationDoc(ctx: DocContext): string {
  const audit = auditSpec(ctx.spec, ctx.project.templateId);
  const sev = L.severity;
  return join(
    header(ctx, "Relatório de validação", "Documento da fase 09 (Validação). Auditoria automática da especificação. O projeto só é considerado totalmente especificado sem pendências críticas."),
    "## 1. Resultado",
    table(["Indicador", "Valor"], [["Pontuação de qualidade", `${audit.score}/100`], ["Pendências críticas", String(audit.counts.critical)], ["Pendências altas", String(audit.counts.high)], ["Pendências médias", String(audit.counts.medium)], ["Pendências baixas", String(audit.counts.low)], ["Pronto para desenvolvimento", audit.ready ? "Sim" : "Não"]]),
    audit.ready ? "> A especificação não possui pendências críticas ou altas e pode ser entregue para desenvolvimento." : "> **A especificação ainda não está pronta.** Resolva as pendências críticas e altas antes de iniciar a implementação.",
    "## 2. Pendências",
    table(["ID", "Severidade", "Categoria", "Pendência", "Sugestão"], audit.issues.map((i) => [i.id, sev[i.severity], i.category, i.message, i.suggestion])),
    "## 3. Contradições em aberto",
    bullets(ctx.spec.contradictions.filter((c) => c.status === "open").map((c) => `${c.id}: ${c.description}`), "_Nenhuma._"),
    "## 4. Decisões não aprovadas",
    bullets(ctx.spec.decisions.filter((d) => d.status === "proposed").map((d) => `${d.id}: ${d.title}`), "_Nenhuma._"),
    ctx.spec.validation.aiNotes ? `## 5. Observações do QA Analyst\n\n${ctx.spec.validation.aiNotes}` : "",
  );
}

const colorRows = (list: Color[]) => list.map((c) => [c.name, c.hex.toUpperCase(), c.role]);

function characterSheet(ctx: DocContext, ch: Character): string {
  const refs = ch.referenceAssetIds.map((id) => ctx.assets.find((a) => a.id === id)).filter(Boolean);
  return join(
    `### ${ch.name} (${ch.kind === "mascot" ? "mascote" : "personagem"})`,
    text(ch.description, ""),
    table(["Campo", "Definição"], [["Papel na marca", ch.role], ["Personalidade", ch.personality.join(", ")], ["Estilo artístico", ch.artStyle], ["Proporções", ch.proportions], ["Silhueta", ch.silhouette], ["Onde aparece", ch.usageAreas.join(", ")]]),
    `**Características visuais:**\n${bullets(ch.traits)}`,
    `**Cores do personagem:**\n${table(["Cor", "HEX", "Aplicação"], colorRows(ch.colors))}`,
    `**Expressões:**\n${bullets(ch.expressions)}`,
    `**Poses:**\n${bullets(ch.poses)}`,
    `**Roupas:**\n${bullets(ch.outfits)}`,
    `**Acessórios:**\n${bullets(ch.accessories)}`,
    `**Aplicações permitidas:**\n${bullets(ch.allowedUses)}`,
    `**Aplicações proibidas:**\n${bullets(ch.forbiddenUses)}`,
    `**Regras de consistência:**\n${bullets(["As imagens de referência são a fonte da verdade: não alterar silhueta, proporções, cores ou traços marcantes.", ...ch.consistencyRules])}`,
    `**Referências visuais:**\n${bullets(refs.map((a) => `\`${a!.path}\`${a!.notes ? `: ${a!.notes}` : ""}`), "_Nenhuma referência enviada. Envie imagens para evitar descaracterização._")}`,
  ).trim();
}

export function identityBriefDoc(ctx: DocContext): string {
  const id = ctx.spec.identity;
  const logos = id.logoAssetIds.map((x) => ctx.assets.find((a) => a.id === x)).filter(Boolean);
  const refs = id.referenceAssetIds.map((x) => ctx.assets.find((a) => a.id === x)).filter(Boolean);
  const modeLabel = { own: "Identidade própria definida pelo usuário", ck: "Identidade CK como ponto de partida", generated: "Identidade proposta pelo Product Maker e revisada pelo usuário" }[id.mode];
  return join(
    `# Visual Identity Brief: ${id.visualName || ctx.project.name}`,
    `> Briefing completo para uma IA especializada em design. Reflete as escolhas reais do projeto ${ctx.project.name}. Origem: ${modeLabel}. Status: ${id.approved ? "aprovada" : "em revisão"}.`,
    "## 1. Conceito da marca",
    text(id.concept),
    "## 2. Posicionamento",
    text(id.positioning),
    "## 3. Personalidade",
    bullets(id.personality),
    `**Público:** ${text(id.audience)}`,
    "## 4. Direção artística",
    text(id.artDirection),
    `**Estilo gráfico:** ${text(id.graphicStyle)}`,
    "## 5. Paleta de cores",
    "### Principal",
    table(["Cor", "HEX", "Uso"], colorRows(id.primary)),
    "### Secundária",
    table(["Cor", "HEX", "Uso"], colorRows(id.secondary)),
    "### Destaque",
    table(["Cor", "HEX", "Uso"], colorRows(id.accent)),
    "### Neutras",
    table(["Cor", "HEX", "Uso"], colorRows(id.neutral)),
    "### Semânticas",
    table(["Cor", "HEX", "Uso"], colorRows(id.semantic)),
    "## 6. Tipografia",
    table(["Uso", "Família"], [["Títulos", id.headingFont], ["Textos", id.bodyFont], ["Código e dados", id.monoFont]]),
    text(id.typographyNotes, ""),
    "## 7. Regras de utilização do logotipo",
    bullets(id.logoRules),
    `**Arquivos de logotipo fornecidos:**\n${bullets(logos.map((a) => `\`${a!.path}\` (${a!.label || a!.kind})`), "_Nenhum arquivo de logotipo enviado. Não criar logotipo sem autorização._")}`,
    "## 8. Regras de utilização dos personagens",
    id.characters.length ? id.characters.map((c) => characterSheet(ctx, c)).join("\n\n") : "_O projeto não utiliza personagens ou mascotes._",
    "## 9. Estilo de ilustração",
    text(id.illustrationStyle),
    "## 10. Direção de arte",
    bullets([id.artDirection, id.decorativeElements ? `Elementos decorativos: ${id.decorativeElements}` : "", id.textures ? `Texturas: ${id.textures}` : "", id.gradients ? `Gradientes: ${id.gradients}` : ""]),
    "## 11. Estilo dos componentes",
    table(["Elemento", "Definição"], [["Componentes", id.componentStyle], ["Botões", id.buttonStyle], ["Cartões", id.cardStyle], ["Raio base", `${id.radius} px`], ["Bordas", id.borderStyle], ["Sombras", id.shadowStyle]]),
    "## 12. Estilo de ícones",
    text(id.iconStyle),
    "## 13. Estilo de fundos",
    text(id.backgroundStyle),
    "## 14. Direção de animação",
    text(id.motionStyle),
    "## 15. Referências fornecidas",
    bullets(refs.map((a) => `\`${a!.path}\`${a!.notes ? `: ${a!.notes}` : ""}`), "_Nenhuma referência visual enviada._"),
    "## 16. Elementos obrigatórios",
    bullets(id.mandatoryElements),
    "## 17. Elementos proibidos",
    bullets(id.forbiddenElements),
    "## 18. Exemplos de aplicação",
    bullets(id.applicationExamples),
    "## 19. Instruções de consistência visual",
    bullets([...id.consistencyRules, "Usar exclusivamente as cores HEX desta paleta.", "Manter as mesmas famílias tipográficas em todas as peças.", "Imagens de referência de personagens e logotipos têm prioridade sobre qualquer interpretação criativa."]),
  );
}

export function identityPromptDoc(ctx: DocContext): string {
  const id = ctx.spec.identity;
  const v = ctx.spec.vision;
  const hex = (l: Color[]) => l.map((c) => `${c.name} ${c.hex.toUpperCase()} (${c.role})`).join("; ") || "não definida";
  const chars = id.characters.map((c) => {
    const refs = c.referenceAssetIds.map((x) => ctx.assets.find((a) => a.id === x)?.path).filter(Boolean);
    return [
      `PERSONAGEM: ${c.name} (${c.kind === "mascot" ? "mascote" : "personagem"})`,
      `- Papel: ${c.role || "-"}`,
      `- Descrição: ${c.description || "-"}`,
      `- Personalidade: ${c.personality.join(", ") || "-"}`,
      `- Traços obrigatórios: ${c.traits.join("; ") || "-"}`,
      `- Silhueta e proporções: ${[c.silhouette, c.proportions].filter(Boolean).join(". ") || "-"}`,
      `- Cores: ${hex(c.colors)}`,
      `- Estilo artístico: ${c.artStyle || "-"}`,
      `- Expressões necessárias: ${c.expressions.join(", ") || "-"}`,
      `- Poses necessárias: ${c.poses.join(", ") || "-"}`,
      `- Roupas e acessórios: ${[...c.outfits, ...c.accessories].join(", ") || "-"}`,
      `- Pode aparecer em: ${[...c.allowedUses, ...c.usageAreas].join(", ") || "-"}`,
      `- Nunca usar em: ${c.forbiddenUses.join(", ") || "-"}`,
      `- Imagens de referência (anexar junto com este prompt): ${refs.join(", ") || "nenhuma"}`,
      "- As referências são a fonte da verdade. Não redesenhe, não simplifique e não altere silhueta, cores ou proporções. Gere novas poses e expressões mantendo o personagem reconhecível.",
    ].join("\n");
  }).join("\n\n");
  const logos = id.logoAssetIds.map((x) => ctx.assets.find((a) => a.id === x)?.path).filter(Boolean);
  return join(
    `# Visual Design AI Prompt: ${id.visualName || ctx.project.name}`,
    "> Copie o bloco abaixo e envie para a IA de design ou de geração de imagens. Anexe os arquivos citados na seção de referências.",
    code("text", [
      `Você é um diretor de arte e designer de marca sênior. Desenvolva a identidade visual do produto "${v.name || ctx.project.name}".`,
      "",
      "CONTEXTO DO PRODUTO",
      `- O que é: ${v.solution || v.productType || "-"}`,
      `- Problema que resolve: ${v.problem || "-"}`,
      `- Público: ${id.audience || v.audience || "-"}`,
      `- Posicionamento: ${id.positioning || "-"}`,
      "",
      "CONCEITO E PERSONALIDADE",
      `- Conceito: ${id.concept || "-"}`,
      `- Personalidade: ${id.personality.join(", ") || "-"}`,
      `- Direção artística: ${id.artDirection || "-"}`,
      `- Estilo gráfico: ${id.graphicStyle || "-"}`,
      "",
      "PALETA (use somente estas cores, em HEX)",
      `- Principal: ${hex(id.primary)}`,
      `- Secundária: ${hex(id.secondary)}`,
      `- Destaque: ${hex(id.accent)}`,
      `- Neutras: ${hex(id.neutral)}`,
      "",
      "TIPOGRAFIA",
      `- Títulos: ${id.headingFont || "-"}; Textos: ${id.bodyFont || "-"}`,
      "",
      "ESTILO",
      `- Ícones: ${id.iconStyle || "-"}`,
      `- Ilustrações: ${id.illustrationStyle || "-"}`,
      `- Componentes: ${id.componentStyle || "-"} Botões: ${id.buttonStyle || "-"} Cartões: ${id.cardStyle || "-"}`,
      `- Fundos: ${id.backgroundStyle || "-"}`,
      `- Elementos decorativos: ${id.decorativeElements || "-"}`,
      `- Movimento: ${id.motionStyle || "-"}`,
      "",
      "LOGOTIPO",
      logos.length ? `- Use exclusivamente os arquivos anexados (${logos.join(", ")}). Não redesenhe o logotipo. Aplique-o respeitando: ${id.logoRules.join("; ")}` : `- Nenhum logotipo foi fornecido. ${id.logoRules.length ? `Ao propor um, siga: ${id.logoRules.join("; ")}` : "Proponha alternativas de logotipo apenas se solicitado."}`,
      "",
      chars ? `PERSONAGENS E MASCOTES\n${chars}` : "PERSONAGENS E MASCOTES\n- O projeto não utiliza personagens.",
      "",
      "OBRIGATÓRIO",
      ...id.mandatoryElements.map((x) => `- ${x}`),
      "",
      "PROIBIDO",
      ...id.forbiddenElements.map((x) => `- ${x}`),
      "",
      "ENTREGÁVEIS ESPERADOS",
      "1. Prancha de identidade com paleta, tipografia e exemplos de aplicação.",
      `2. Exemplos de aplicação: ${id.applicationExamples.join("; ") || "tela inicial, cartões, botões"}.`,
      ...(id.characters.length ? ["3. Folha de personagem (turnaround frente, perfil, costas) e folha de expressões para cada personagem, fiéis às referências."] : []),
      "",
      "CONSISTÊNCIA",
      ...[...id.consistencyRules, "Não introduza cores, fontes ou estilos fora deste briefing.", "Quando houver dúvida, prefira a opção mais fiel às referências anexadas."].map((x) => `- ${x}`),
    ].join("\n")),
    "## Referências para anexar",
    bullets([...logos, ...id.referenceAssetIds.map((x) => ctx.assets.find((a) => a.id === x)?.path), ...id.characters.flatMap((c) => c.referenceAssetIds.map((x) => ctx.assets.find((a) => a.id === x)?.path))].filter((x): x is string => !!x), "_Nenhuma referência enviada._"),
  );
}

function agentRules(spec?: ProjectSpec): string[] {
  return [
    ...(spec ? profileRules(spec) : []),
    "Leia a documentação em `project/` e `identity/` antes de escrever código. Comece por README.md.",
    "Não invente requisitos. Se algo não estiver especificado, pare e pergunte ou registre a dúvida.",
    "Não ignore a documentação nem substitua decisões com status Aprovado sem autorização explícita.",
    "Não crie funcionalidades fora do escopo silenciosamente. Itens Sugeridos não são requisitos aprovados.",
    "Não utilize dados simulados como se fossem dados reais. Seeds só em ambiente de desenvolvimento e identificados.",
    "Não deixe botões, links ou rotas sem funcionamento.",
    "Não considere uma tarefa concluída sem testes passando e critérios de aceitação verificados.",
    "Registre mudanças relevantes de comportamento ou arquitetura na documentação e na seção de decisões.",
    "Nunca exponha segredos: use variáveis de ambiente e mantenha .env fora do repositório.",
    "Não descaracterize logotipos ou personagens: use somente os arquivos de `identity/references/`.",
  ];
}

export function claudeDoc(ctx: DocContext): string {
  const { spec } = ctx;
  const stack = active(spec.architecture.stack).map((s) => `${s.layer}: ${s.technology}${s.status === "approved" ? "" : " (sugerido)"}`);
  return join(
    `# CLAUDE.md: ${ctx.project.name}`,
    "Instruções para o Claude Code. Este arquivo é curto de propósito: os detalhes estão nos documentos referenciados.",
    "## Produto",
    `${spec.vision.name || ctx.project.name}: ${text(spec.vision.solution, "ver project/01-project-vision.md")}`,
    "## Regras inegociáveis",
    bullets(agentRules(spec)),
    "## Onde está cada coisa",
    table(["Assunto", "Documento"], documents.filter((d) => d.group === "project" || d.group === "identity").map((d) => [d.title, `\`${d.path}\``])),
    "## Stack",
    bullets(stack, "_Ver project/05-technology-stack.md._"),
    "## Fluxo de trabalho",
    numbered(["Abra `ai-agents/TASKS.md` e pegue a próxima tarefa cujas dependências estejam concluídas.", "Leia a funcionalidade, os requisitos e o fluxo relacionados.", "Implemente com testes. Rode lint, typecheck e testes.", "Marque a tarefa como concluída em TASKS.md e registre decisões novas.", "Se a especificação estiver ambígua, pare e pergunte antes de supor."]),
    "## Comandos",
    "Defina aqui os comandos do projeto assim que a fundação estiver criada (instalar, rodar, testar, migrar).",
  );
}

export function agentsDoc(ctx: DocContext): string {
  return join(
    `# AGENTS.md: ${ctx.project.name}`,
    "Instruções para agentes de programação (Codex e agentes genéricos). Compatível com o formato AGENTS.md; valide particularidades da ferramenta utilizada.",
    "## Contexto mínimo",
    `- Produto: ${ctx.spec.vision.name || ctx.project.name}`,
    `- Tipo: ${ctx.spec.vision.productType || "-"}`,
    `- Arquitetura: ${ctx.spec.architecture.style || "ver project/04-architecture.md"}`,
    "## Regras",
    bullets(agentRules(ctx.spec)),
    "## Ordem de leitura",
    numbered(["README.md", "project/01-project-vision.md", "project/02-requirements.md", "project/03-product-scope.md", "project/04-architecture.md e 05-technology-stack.md", "project/06-data-model.md", "project/07-ux-ui-specification.md e identity/", "project/08-business-rules-and-flows.md", "ai-agents/TASKS.md"]),
    "## Convenções",
    bullets(["Commits pequenos, um por tarefa, mencionando o ID da tarefa (ex.: T-012).", "Testes junto com o código da tarefa.", "Erros padronizados e mensagens em português brasileiro na interface.", "Nenhuma chave de API no código ou no frontend."]),
    "## Validação antes de entregar",
    bullets(["Lint, typecheck e testes passando.", "Critérios de aceitação da funcionalidade verificados.", "Estados de carregamento, vazio e erro implementados.", "Documentação atualizada se o comportamento mudou."]),
  );
}

export function implementationDoc(ctx: DocContext): string {
  const { spec } = ctx;
  const rm = spec.roadmap;
  return join(
    `# Guia de implementação: ${ctx.project.name}`,
    "## 1. Sequência",
    numbered(rm.epics.map((e) => `${e.name}: ${e.goal}`), "_Gere o roadmap no CK Product Maker._"),
    "## 2. Fundação técnica",
    bullets([spec.architecture.frontend && `Frontend: ${spec.architecture.frontend}`, spec.architecture.backend && `Backend: ${spec.architecture.backend}`, spec.architecture.database && `Banco: ${spec.architecture.database}`, spec.architecture.authentication && `Autenticação: ${spec.architecture.authentication}`].filter(Boolean) as string[]),
    "## 3. Estrutura de diretórios",
    spec.architecture.directoryStructure ? code("text", spec.architecture.directoryStructure) : NONE,
    "## 4. Para cada funcionalidade",
    numbered(["Migração e modelo de dados (06-data-model.md).", "Esquema de validação de entrada.", "Serviço com regras de negócio (08-business-rules-and-flows.md).", "Endpoint com autorização por perfil.", "Testes de integração cobrindo critérios de aceitação e permissões.", "Tela com estados de carregamento, vazio e erro (07-ux-ui-specification.md).", "Teste ponta a ponta do fluxo principal."]),
    "## 5. Identidade visual",
    spec.identity.primary.length ? "Use `identity/design-tokens.json` como fonte única de cores, tipografia e raios. Não crie cores fora dos tokens. Consulte `identity/VISUAL_IDENTITY_BRIEF.md` para regras de logotipo e personagens." : "Identidade visual ainda não definida: use componentes neutros e aguarde os tokens.",
    "## 6. Segurança",
    bullets(active(spec.requirements).filter((r) => r.type === "security").map((r) => `${r.id}: ${r.title}`), "_Ver arquitetura._"),
    "## 7. Testes",
    text(rm.testStrategy),
    "## 8. Definição de pronto",
    bullets(rm.definitionOfDone),
    "## 9. Decisões aprovadas",
    bullets(spec.decisions.filter((d) => d.status === "approved").map((d) => `${d.id}: ${d.title}`), "_Nenhuma decisão aprovada ainda._"),
  );
}

export function tasksDoc(ctx: DocContext): string {
  const rm = ctx.spec.roadmap;
  const order = rm.implementationOrder.length ? rm.implementationOrder : topoOrder(rm.epics);
  const all = new Map(rm.epics.flatMap((e) => e.stories.flatMap((s) => s.tasks.map((t) => [t.id, { t, e, s }] as const))));
  return join(
    `# TASKS.md: ${ctx.project.name}`,
    "Lista executável na ordem recomendada. Marque `[x]` ao concluir. Só inicie uma tarefa quando suas dependências estiverem concluídas.",
    order.map((id) => {
      const item = all.get(id);
      if (!item) return "";
      const { t, e, s } = item;
      return join(`- [${t.status === "done" ? "x" : " "}] **${t.id}** ${t.title}`, `  - Épico: ${e.name} · História: ${s.id} · Tipo: ${t.type} · Depende de: ${t.dependencies.join(", ") || "nenhuma"}`, `  - Concluído quando: ${t.doneCriteria.join("; ") || "critérios da história atendidos"}`).trimEnd();
    }).filter(Boolean).join("\n") || NONE,
  );
}

export function devPromptDoc(ctx: DocContext): string {
  const { spec } = ctx;
  const feats = active(spec.features).filter((f) => f.release === "mvp");
  const extra = spec.delivery.extraInstructions;
  return join(
    `# Prompt de desenvolvimento: ${ctx.project.name}`,
    "> Copie o bloco abaixo para iniciar a implementação com um agente de programação. Ele orienta o agente a ler a documentação antes de programar.",
    code("text", [
      `Você vai implementar o produto "${spec.vision.name || ctx.project.name}" a partir de uma especificação completa gerada pelo CK Product Maker.`,
      "",
      "ANTES DE PROGRAMAR",
      "1. Leia README.md e todos os documentos de project/ e identity/ na ordem indicada.",
      "2. Leia ai-agents/CLAUDE.md (ou AGENTS.md) e ai-agents/IMPLEMENTATION_GUIDE.md.",
      "3. Confirme que entendeu escopo, arquitetura e regras. Liste dúvidas antes de começar.",
      "",
      "CONTEXTO",
      `- Objetivo: ${spec.vision.mainGoal || spec.vision.solution || "-"}`,
      `- Público: ${spec.vision.audience || "-"}`,
      `- Arquitetura: ${spec.architecture.style || "-"}`,
      `- Stack: ${active(spec.architecture.stack).map((s) => `${s.layer}=${s.technology}`).join(", ") || "ver 05-technology-stack.md"}`,
      `- Banco de dados: ${active(spec.dataModel.entities).map((e) => e.name).join(", ") || "ver 06-data-model.md"}`,
      `- Telas: ${active(spec.ux.screens).length} (ver 07-ux-ui-specification.md)`,
      `- Identidade visual: ${spec.identity.visualName || "ver identity/"} (tokens em identity/design-tokens.json)`,
      "",
      `ESCOPO DO MVP (${feats.length} funcionalidades)`,
      ...feats.map((f) => `- ${f.id} ${f.name} [${f.priority}]: ${f.goal || f.description}`),
      "",
      "SEGURANÇA",
      ...active(spec.requirements).filter((r) => r.type === "security").map((r) => `- ${r.id}: ${r.title}`),
      "",
      "COMO TRABALHAR",
      "- Siga ai-agents/TASKS.md na ordem, respeitando dependências.",
      "- Cada tarefa termina com testes passando e critérios de aceitação verificados.",
      "",
      "REGRAS",
      ...agentRules(spec).map((r) => `- ${r.replace(/`/g, "")}`),
      ...(extra ? ["", "INSTRUÇÕES ADICIONAIS", extra] : []),
    ].join("\n")),
  );
}

export function readmeDoc(ctx: DocContext, docs: Array<{ path: string; title: string }>): string {
  const audit = auditSpec(ctx.spec, ctx.project.templateId);
  return join(
    `# ${ctx.project.name}`,
    `Pacote de especificação gerado pelo **CK Product Maker** (CK Group) com o ${FRAMEWORK_NAME}.`,
    text(ctx.spec.vision.solution, ""),
    "## Estado da especificação",
    table(["Indicador", "Valor"], [["Versão", `v${ctx.project.revision}`], ["Qualidade", `${audit.score}/100`], ["Pendências críticas", String(audit.counts.critical)], ["Pronto para desenvolvimento", audit.ready ? "Sim" : "Não"]]),
    "## Ordem de leitura",
    numbered(docs.filter((d) => d.path !== "README.md").map((d) => `\`${d.path}\`: ${d.title}`)),
    "## Para agentes de IA",
    "Comece por `ai-agents/CLAUDE.md` (Claude Code) ou `ai-agents/AGENTS.md` (outros agentes). Use `ai-agents/DEVELOPMENT_PROMPT.md` como mensagem inicial.",
  );
}

const generators: Record<string, (ctx: DocContext) => string> = {
  vision: visionDoc,
  requirements: requirementsDoc,
  scope: scopeDoc,
  architecture: architectureDoc,
  stack: stackDoc,
  "data-model": dataModelDoc,
  ux: uxDoc,
  flows: flowsDoc,
  roadmap: roadmapDoc,
  validation: validationDoc,
  "identity-brief": identityBriefDoc,
  "identity-prompt": identityPromptDoc,
  "design-tokens": (ctx) => JSON.stringify(designTokens(ctx.spec.identity), null, 2) + "\n",
  claude: claudeDoc,
  agents: agentsDoc,
  implementation: implementationDoc,
  tasks: tasksDoc,
  "dev-prompt": devPromptDoc,
};

export function generateDocument(key: string, ctx: DocContext, useOverride = true): GeneratedDoc {
  const def = documents.find((d) => d.key === key);
  if (!def) throw new Error("document_not_found");
  const override = useOverride ? ctx.spec.docOverrides[key] : undefined;
  if (override) return { key, path: def.path, title: def.title, content: override.content, edited: true };
  const content = key === "readme" ? readmeDoc(ctx, documents) : generators[key](ctx);
  return { key, path: def.path, title: def.title, content, edited: false };
}

export function generateAll(ctx: DocContext): GeneratedDoc[] {
  return documents.map((d) => generateDocument(d.key, ctx));
}
