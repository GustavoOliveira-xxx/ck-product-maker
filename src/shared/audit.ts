import { paidServices } from "./academic";
import type { AuditIssue, ProjectSpec, Severity } from "./schema";
import { nowIso } from "./ids";
import { buildContext, dimensionProgress } from "./discovery/engine";
import { findDependencyCycles } from "./engineering";

const weights: Record<Severity, number> = { critical: 14, high: 5, medium: 1.6, low: 0.4 };

export interface AuditResult {
  runAt: string;
  score: number;
  issues: AuditIssue[];
  counts: Record<Severity, number>;
  ready: boolean;
}

export function auditSpec(spec: ProjectSpec, templateId: string): AuditResult {
  const issues: AuditIssue[] = [];
  let n = 0;
  const add = (severity: Severity, category: string, message: string, section: string, target = "", suggestion = "") => {
    n++;
    issues.push({ id: `AUD-${String(n).padStart(3, "0")}`, severity, category, message, section, target, suggestion });
  };
  const v = spec.vision;
  if (spec.profile.zeroCost) {
    const paid = paidServices(spec);
    if (paid.length) add("high", "Custo zero", `A arquitetura cita serviços que costumam ser pagos: ${paid.join(", ")}.`, "architecture", "", "Troque por opções com plano gratuito sem cartão de crédito ou simule a integração para a demonstração.");
  }
  const visionFields: Array<[keyof typeof v, string, Severity]> = [
    ["name", "Nome do projeto", "high"],
    ["problem", "Problema a resolver", "critical"],
    ["solution", "Solução proposta", "critical"],
    ["audience", "Público-alvo", "high"],
    ["mainGoal", "Objetivo principal", "high"],
    ["productType", "Tipo de produto", "medium"],
    ["expectedOutcome", "Resultado esperado", "low"],
  ];
  for (const [key, label, sev] of visionFields) if (!v[key].trim()) add(sev, "Visão", `${label} não definido.`, "overview", key, "Preencha na Visão geral ou responda à pergunta correspondente na Descoberta.");
  const progress = dimensionProgress(spec, templateId);
  for (const d of progress) {
    if (d.state === "pending") add(d.required ? "high" : "medium", "Descoberta", `Tópico "${d.label}" marcado como pendente.`, "discovery", d.id, "Volte a esta etapa na Descoberta e registre a decisão.");
    else if (d.state === "open" && d.required) add("medium", "Descoberta", `Tópico obrigatório "${d.label}" ainda não explorado.`, "discovery", d.id, "Continue a entrevista de descoberta.");
  }
  const toValidate = spec.knowledge.filter((k) => k.status === "needs_validation");
  if (toValidate.length) add("medium", "Descoberta", `${toValidate.length} informação(ões) exigem validação.`, "discovery", "", "Confirme ou descarte no painel de conhecimento.");
  const suggested = spec.knowledge.filter((k) => k.status === "suggested");
  if (suggested.length) add("low", "Descoberta", `${suggested.length} sugestão(ões) ainda não avaliadas.`, "discovery", "", "Aceite ou descarte as sugestões no painel de conhecimento.");
  for (const c of spec.contradictions.filter((x) => x.status === "open")) add("critical", "Contradição", c.description, "discovery", c.id, "Resolva a contradição e registre a resolução.");
  for (const r of spec.risks.filter((x) => x.status === "open" && x.impact === "high" && !x.mitigation.trim())) add("high", "Risco", `Risco de alto impacto sem mitigação: ${r.description}`, "overview", r.id, "Defina uma mitigação.");
  const reqs = spec.requirements.filter((r) => r.status !== "discarded");
  if (!reqs.length) add("critical", "Requisitos", "Nenhum requisito registrado.", "requirements", "", "Consolide a descoberta ou cadastre requisitos manualmente.");
  if (!reqs.some((r) => r.type === "functional")) add("high", "Requisitos", "Nenhum requisito funcional registrado.", "requirements");
  if (!reqs.some((r) => r.type === "non_functional")) add("medium", "Requisitos", "Nenhum requisito não funcional registrado (desempenho, disponibilidade, compatibilidade).", "requirements");
  if (!reqs.some((r) => r.type === "security")) add("high", "Segurança", "Nenhum requisito de segurança registrado.", "requirements", "", "Defina requisitos de autenticação, autorização, proteção de dados e auditoria.");
  if (!reqs.some((r) => r.type === "accessibility")) add("medium", "Acessibilidade", "Nenhum requisito de acessibilidade registrado.", "requirements");
  const pendingReqs = reqs.filter((r) => r.status !== "approved");
  if (pendingReqs.length) add(pendingReqs.length > reqs.length / 2 ? "high" : "medium", "Decisões não aprovadas", `${pendingReqs.length} de ${reqs.length} requisito(s) ainda não aprovados.`, "requirements", "", "Revise e aprove os requisitos que representam decisões do projeto.");
  for (const r of reqs.filter((x) => x.title.trim().length < 12)) add("medium", "Requisitos", `Requisito ${r.id} com descrição insuficiente.`, "requirements", r.id);
  const seen = new Map<string, string>();
  for (const r of reqs) {
    const key = r.title.toLowerCase().replace(/[^a-z0-9à-ú]/g, "");
    if (seen.has(key)) add("medium", "Requisitos", `Requisitos ${seen.get(key)} e ${r.id} parecem duplicados.`, "requirements", r.id);
    else seen.set(key, r.id);
  }
  const { signals } = buildContext(spec, templateId);
  if (signals.flags.personalData && !reqs.some((r) => /lgpd|dados pessoais|privacidade/i.test(r.title + r.description))) add("high", "Segurança", "Dados pessoais citados sem requisito de privacidade/LGPD.", "requirements");
  if ((signals.flags.multiTenant || signals.flags.b2b) && !reqs.some((r) => /isolamento|tenant|organiza/i.test(r.title + r.description))) add("critical", "Segurança", "Produto multi-organização sem requisito explícito de isolamento de dados.", "requirements", "", "Adicione um RNF de isolamento e aplique filtro por organização em todas as consultas.");
  const roles = spec.roles.filter((r) => r.status !== "discarded");
  if (!roles.length) add("high", "Perfis", "Nenhum perfil de usuário definido.", "requirements");
  for (const r of roles.filter((x) => !x.permissions.length)) add("medium", "Perfis", `Perfil "${r.name}" sem permissões definidas.`, "requirements", r.id);
  for (const r of roles.filter((x) => x.status === "needs_validation" || x.status === "suggested")) add("low", "Perfis", `Perfil "${r.name}" aguardando validação.`, "requirements", r.id);
  const feats = spec.features.filter((f) => f.status !== "discarded");
  if (!feats.length) add("critical", "Escopo", "Nenhuma funcionalidade registrada.", "features");
  if (feats.length && !feats.some((f) => f.release === "mvp" && f.priority === "P0")) add("high", "Escopo", "O MVP não possui nenhuma funcionalidade P0.", "features");
  for (const f of feats) {
    if (!f.acceptanceCriteria.length) add(f.priority === "P0" ? "high" : "medium", "Critérios de aceitação", `Funcionalidade ${f.id} "${f.name}" sem critérios de aceitação.`, "features", f.id, "Escreva critérios verificáveis (Dado/Quando/Então).");
    if (!f.actor.trim()) add("medium", "Escopo", `Funcionalidade ${f.id} sem usuário responsável.`, "features", f.id);
    if (!f.goal.trim() && !f.description.trim()) add("medium", "Escopo", `Funcionalidade ${f.id} sem objetivo ou descrição.`, "features", f.id);
    if (f.priority === "P0" && f.release !== "mvp") add("medium", "Escopo", `Funcionalidade ${f.id} é P0 mas não está no MVP.`, "features", f.id);
    for (const d of f.dependencies) if (!spec.features.some((x) => x.id === d || x.name.toLowerCase() === d.toLowerCase())) add("high", "Dependências", `Funcionalidade ${f.id} depende de "${d}", que não existe.`, "features", f.id);
    if (f.status !== "approved") add("low", "Decisões não aprovadas", `Funcionalidade ${f.id} ainda não aprovada.`, "features", f.id);
  }
  const mvp = feats.filter((f) => f.release === "mvp");
  if (signals.flags.tightDeadline && mvp.length > 12) add("high", "Escopo", `Prazo curto informado, mas o MVP tem ${mvp.length} funcionalidades.`, "features", "", "Reduza o MVP às funcionalidades P0.");
  const a = spec.architecture;
  const archFields: Array<[keyof typeof a, string]> = [["style", "Estilo arquitetural"], ["frontend", "Frontend"], ["backend", "Backend"], ["database", "Banco de dados"], ["authentication", "Autenticação"], ["authorization", "Autorização"], ["deployment", "Implantação"], ["security", "Segurança"]];
  for (const [k, label] of archFields) if (typeof a[k] === "string" && !(a[k] as string).trim()) add("high", "Arquitetura", `${label} não definido na arquitetura.`, "architecture", k, "Gere a proposta de arquitetura ou preencha manualmente.");
  if (!a.stack.length) add("high", "Arquitetura", "Stack tecnológica não definida.", "architecture");
  const pendingStack = a.stack.filter((s) => s.status !== "approved" && s.status !== "discarded");
  if (pendingStack.length) add("medium", "Decisões não aprovadas", `${pendingStack.length} escolha(s) de tecnologia aguardando aprovação.`, "architecture");
  if (signals.flags.files && !a.fileStorage.trim()) add("medium", "Arquitetura", "Upload de arquivos previsto sem estratégia de armazenamento.", "architecture");
  const dm = spec.dataModel;
  const ents = dm.entities.filter((e) => e.status !== "discarded");
  if (!ents.length) add("high", "Modelagem", "Nenhuma entidade modelada.", "data-model");
  for (const e of ents) {
    if (!e.attributes.length) add("high", "Modelagem", `Entidade "${e.name}" sem atributos.`, "data-model", e.id);
    else if (!e.attributes.some((x) => x.name === "id")) add("medium", "Modelagem", `Entidade "${e.name}" sem chave primária "id".`, "data-model", e.id);
  }
  for (const r of dm.relationships) {
    if (!ents.some((e) => e.id === r.from) || !ents.some((e) => e.id === r.to)) add("critical", "Modelagem", `Relacionamento ${r.id} referencia entidade inexistente.`, "data-model", r.id);
  }
  if (spec.ux.screens.length === 0) add("high", "UX/UI", "Nenhuma tela especificada.", "ux");
  for (const f of feats.filter((x) => x.release === "mvp")) if (!spec.ux.screens.some((s) => s.featureIds.includes(f.id))) add("medium", "UX/UI", `Funcionalidade ${f.id} do MVP sem tela associada.`, "ux", f.id);
  for (const s of spec.ux.screens) if (!s.emptyState.trim() || !s.errorState.trim() || !s.loadingState.trim()) add("low", "UX/UI", `Tela ${s.id} sem todos os estados (carregamento, vazio, erro).`, "ux", s.id);
  if (!spec.ux.accessibility.trim()) add("medium", "UX/UI", "Diretrizes de acessibilidade da interface não definidas.", "ux");
  for (const f of feats.filter((x) => x.priority === "P0")) if (!spec.flows.some((fl) => fl.featureIds.includes(f.id))) add("medium", "Fluxos", `Funcionalidade P0 ${f.id} sem fluxo documentado.`, "flows", f.id);
  for (const fl of spec.flows.filter((x) => !x.exceptions.length)) add("low", "Fluxos", `Fluxo ${fl.id} sem exceções documentadas.`, "flows", fl.id);
  const rm = spec.roadmap;
  if (!rm.epics.length) add("high", "Planejamento", "Roadmap de desenvolvimento não gerado.", "roadmap");
  const allTasks = rm.epics.flatMap((e) => e.stories.flatMap((s) => s.tasks));
  const taskIds = new Set(allTasks.map((t) => t.id));
  for (const t of allTasks) {
    if (!t.doneCriteria.length) add("medium", "Planejamento", `Tarefa ${t.id} sem critério de conclusão.`, "roadmap", t.id);
    for (const d of t.dependencies) if (!taskIds.has(d)) add("high", "Dependências", `Tarefa ${t.id} depende de ${d}, que não existe.`, "roadmap", t.id);
  }
  for (const cycle of findDependencyCycles(rm.epics)) add("critical", "Dependências", `Dependência circular entre tarefas: ${cycle.join(" → ")}.`, "roadmap");
  const plannedFeatures = new Set(rm.epics.flatMap((e) => e.stories.flatMap((s) => s.featureIds)));
  for (const f of feats.filter((x) => x.release === "mvp")) if (rm.epics.length && !plannedFeatures.has(f.id)) add("high", "Planejamento", `Funcionalidade ${f.id} do MVP sem história no roadmap.`, "roadmap", f.id, "Atualize o roadmap.");
  if (!rm.testStrategy.trim()) add("medium", "Planejamento", "Estratégia de testes não definida.", "roadmap");
  const id = spec.identity;
  if (!id.primary.length || !id.headingFont || !id.bodyFont) add("medium", "Identidade visual", "Identidade visual incompleta (paleta principal ou tipografia).", "identity", "", "Defina a identidade no Visual Identity Studio.");
  else if (!id.approved) add("low", "Identidade visual", "Identidade visual ainda não aprovada.", "identity");
  for (const c of id.characters) {
    if (!c.referenceAssetIds.length) add("medium", "Identidade visual", `Personagem "${c.name}" sem imagens de referência.`, "identity", c.id, "Envie referências para que a IA não descaracterize o personagem.");
    if (!c.allowedUses.length) add("low", "Identidade visual", `Personagem "${c.name}" sem aplicações permitidas definidas.`, "identity", c.id);
  }
  const pendingDecisions = spec.decisions.filter((d) => d.status === "proposed");
  if (pendingDecisions.length) add("medium", "Decisões não aprovadas", `${pendingDecisions.length} decisão(ões) propostas aguardando aprovação.`, "history");
  const counts = { critical: 0, high: 0, medium: 0, low: 0 } as Record<Severity, number>;
  let penalty = 0;
  for (const i of issues) {
    counts[i.severity]++;
    penalty += weights[i.severity];
  }
  const order: Severity[] = ["critical", "high", "medium", "low"];
  issues.sort((x, y) => order.indexOf(x.severity) - order.indexOf(y.severity));
  return { runAt: nowIso(), score: Math.max(0, Math.round(100 - penalty)), issues, counts, ready: counts.critical === 0 && counts.high === 0 };
}
