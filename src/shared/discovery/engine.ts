import type { Contradiction, KnowledgeItem, Message, ProjectSpec, Risk } from "../schema";
import { nextCode, normalizeText, nowIso, uid } from "../ids";
import { applicableDimensions, dimensionById, type DimensionContext } from "./dimensions";
import { extractSignals, isNegativeAnswer, isUnknownAnswer, type Signals } from "./lexicon";

export interface TurnResult {
  spec: ProjectSpec;
  reply: Message;
  added: { knowledge: number; risks: number; contradictions: number; suggestions: number };
}

const clone = <T>(v: T): T => JSON.parse(JSON.stringify(v));

export function knowledgeText(spec: ProjectSpec): string {
  const parts = spec.knowledge.filter((k) => k.status !== "discarded" && k.source === "user").map((k) => k.statement);
  const msgs = spec.discovery.messages.filter((m) => m.role === "user").map((m) => m.content);
  const v = spec.vision;
  return [v.name, v.problem, v.solution, v.audience, v.context, v.mainGoal, v.businessModel, ...parts, ...msgs].join("\n");
}

export function buildContext(spec: ProjectSpec, templateId: string): DimensionContext {
  const signals = extractSignals(knowledgeText(spec));
  if (spec.profile.kind === "academic") signals.flags.academic = true;
  if (spec.profile.zeroCost) signals.flags.lowBudget = true;
  const answers: Record<string, string[]> = {};
  for (const k of spec.knowledge) {
    if (k.status === "discarded" || k.source !== "user") continue;
    (answers[k.dimension] ??= []).push(k.statement);
  }
  return { spec, signals, templateId, answers };
}

export function computeCompleteness(spec: ProjectSpec, templateId: string): number {
  const ctx = buildContext(spec, templateId);
  const dims = applicableDimensions(ctx);
  const total = dims.reduce((s, d) => s + d.weight * (d.required ? 1.5 : 1), 0);
  if (!total) return 0;
  let got = 0;
  for (const d of dims) {
    const w = d.weight * (d.required ? 1.5 : 1);
    const items = spec.knowledge.filter((k) => k.dimension === d.id && k.status !== "discarded");
    if (spec.discovery.coveredDimensions.includes(d.id) && items.some((k) => k.status === "confirmed")) got += w;
    else if (items.some((k) => k.status === "confirmed")) got += w * 0.85;
    else if (items.some((k) => k.status === "needs_validation" || k.status === "suggested")) got += w * 0.4;
  }
  return Math.round((got / total) * 100);
}

export function nextDimension(spec: ProjectSpec, templateId: string) {
  const ctx = buildContext(spec, templateId);
  const done = new Set([...spec.discovery.coveredDimensions, ...spec.discovery.skippedDimensions]);
  const dim = applicableDimensions(ctx).find((d) => !done.has(d.id));
  return dim ? { dimension: dim, question: dim.ask(ctx), ctx } : null;
}

function hasStatement(spec: ProjectSpec, dimension: string, statement: string): boolean {
  const n = normalizeText(statement).trim();
  return spec.knowledge.some((k) => k.dimension === dimension && normalizeText(k.statement).trim() === n);
}

function addKnowledge(spec: ProjectSpec, item: Omit<KnowledgeItem, "id" | "createdAt" | "updatedAt" | "note"> & { note?: string }): KnowledgeItem | null {
  if (hasStatement(spec, item.dimension, item.statement)) return null;
  const k: KnowledgeItem = {
    id: nextCode("K", spec.knowledge.map((x) => x.id)),
    note: "",
    createdAt: nowIso(),
    updatedAt: nowIso(),
    ...item,
  };
  spec.knowledge.push(k);
  return k;
}

interface ContradictionRule {
  key: string;
  test: (s: Signals, spec: ProjectSpec) => boolean;
  a: RegExp;
  b: RegExp;
  message: string;
}

const contradictionRules: ContradictionRule[] = [
  {
    key: "login-vs-roles",
    test: (s) => s.flags.noLogin && (s.roles.length > 1 || s.flags.approvals),
    a: /sem login|sem cadastro|anonim|nao precisa (de )?(login|cadastro)/,
    b: /administrador|professor|gestor|perfil|perfis|aprova|coordenador/,
    message: "Foi informado acesso sem login, mas também perfis com permissões diferentes. Perfis distintos exigem identificar o usuário. Defina quais áreas são públicas e quais exigem autenticação.",
  },
  {
    key: "offline-vs-realtime",
    test: (s) => s.flags.offline && s.flags.realtime,
    a: /offline|sem internet|sem conexao/,
    b: /tempo real|ao vivo|instantane/,
    message: "Uso offline e atualização em tempo real foram citados juntos. Defina quais dados são sincronizados depois e como conflitos serão resolvidos.",
  },
  {
    key: "free-vs-paid",
    test: (s) => s.flags.free && (s.flags.subscription || s.flags.payments),
    a: /gratuito|gratis|sem custo|free/,
    b: /assinatura|mensalidade|plano pago|cobranca|pagamento|licenciamento/,
    message: "O produto foi descrito como gratuito e também com cobrança. Esclareça se haverá um plano gratuito com recursos pagos (freemium) ou se a cobrança é de terceiros.",
  },
  {
    key: "webonly-vs-mobile",
    test: (s) => s.flags.webOnly && (s.platforms.includes("Android") || s.platforms.includes("iOS")),
    a: /somente web|apenas web|so web|sem app/,
    b: /android|ios|iphone|loja de aplicativos|play store|app store/,
    message: "Foi dito que o produto será somente web, mas também foram citadas plataformas mobile nativas. Confirme se haverá app nas lojas.",
  },
  {
    key: "mobileonly-vs-web",
    test: (s) => s.flags.mobileOnly && s.platforms.includes("Web"),
    a: /somente app|apenas app|so app|somente mobile/,
    b: /painel web|navegador|site/,
    message: "Foi dito que o produto será somente app, mas também foi citado acesso web. Confirme se haverá painel web.",
  },
  {
    key: "nopersonal-vs-personal",
    test: (s) => s.flags.noPersonalData && s.flags.personalData,
    a: /sem (armazenar|guardar|coletar) dados pessoais|nao (armazena|guarda|coleta) dados pessoais/,
    b: /cpf|rg|endereco|telefone|data de nascimento/,
    message: "Foi informado que o produto não armazena dados pessoais, mas também foram citados CPF, endereço ou telefone. Esses são dados pessoais pela LGPD.",
  },
  {
    key: "budget-vs-scale",
    test: (s) => s.flags.lowBudget && s.flags.highScale,
    a: /baixo custo|orcamento (curto|baixo|limitado)|custo zero|plano gratuito/,
    b: /milh(ao|oes) de usuarios|milhares de acessos|alta escala|nacional/,
    message: "Orçamento de infraestrutura muito limitado e alta escala esperada estão em tensão. Defina uma meta de escala para o MVP e quando o investimento aumenta.",
  },
  {
    key: "tenancy-shared-vs-isolated",
    test: (_s, spec) => {
      const t = spec.knowledge.filter((k) => k.dimension === "tenancy" && k.status === "confirmed").map((k) => normalizeText(k.statement)).join(" ");
      const all = normalizeText(spec.knowledge.filter((k) => k.status !== "discarded").map((k) => k.statement).join(" "));
      return /ambiente unico compartilhado/.test(t) && /isolad|cada (escola|empresa|clinica) com seu/.test(all.replace(t, ""));
    },
    a: /ambiente unico compartilhado/,
    b: /isolad|cada (escola|empresa|clinica) com seu/,
    message: "A separação de dados foi definida como ambiente único compartilhado, mas outras respostas indicam dados isolados por organização. Essa decisão precisa ser única.",
  },
];

export function detectContradictions(spec: ProjectSpec, signals: Signals): Contradiction[] {
  const found: Contradiction[] = [];
  for (const rule of contradictionRules) {
    if (!rule.test(signals, spec)) continue;
    const refs = spec.knowledge
      .filter((k) => k.status !== "discarded")
      .filter((k) => rule.a.test(normalizeText(k.statement)) || rule.b.test(normalizeText(k.statement)))
      .map((k) => k.id);
    found.push({ id: `CTR-${rule.key}`, description: rule.message, references: refs, status: "open", resolution: "", source: "system" });
  }
  return found;
}

interface RiskRule {
  key: string;
  test: (s: Signals) => boolean;
  description: string;
  impact: Risk["impact"];
  likelihood: Risk["likelihood"];
  mitigation: string;
}

const riskRules: RiskRule[] = [
  { key: "tenant-leak", test: (s) => s.flags.multiTenant || s.flags.b2b, description: "Vazamento de dados entre organizações em um ambiente multi-tenant.", impact: "high", likelihood: "medium", mitigation: "Aplicar filtro obrigatório por organização em todas as consultas (ou RLS no banco), testes automatizados de isolamento e revisão de cada endpoint." },
  { key: "minors", test: (s) => s.flags.minors, description: "Tratamento de dados de menores sem consentimento específico de um responsável.", impact: "high", likelihood: "medium", mitigation: "Fluxo de consentimento do responsável, minimização de dados, ausência de publicidade e revisão jurídica (LGPD art. 14)." },
  { key: "health", test: (s) => s.flags.health, description: "Exposição de dados sensíveis de saúde.", impact: "high", likelihood: "medium", mitigation: "Criptografia em repouso, controle de acesso por necessidade, trilha de auditoria de acesso e política de retenção." },
  { key: "payments", test: (s) => s.flags.payments && !s.flags.academic, description: "Falhas de cobrança, conciliação ou exposição de dados de pagamento.", impact: "high", likelihood: "medium", mitigation: "Usar gateway certificado (sem armazenar cartão), webhooks idempotentes, conciliação diária e logs de transação." },
  { key: "ai", test: (s) => s.flags.ai, description: "Respostas incorretas da IA, indisponibilidade do provedor ou custos acima do previsto.", impact: "medium", likelihood: "high", mitigation: "Fallback manual, revisão humana em decisões de impacto, limites de uso, cache de respostas e camada de abstração de provedor." },
  { key: "offline", test: (s) => s.flags.offline, description: "Conflitos de sincronização entre dados criados offline.", impact: "medium", likelihood: "high", mitigation: "Definir estratégia de resolução (última escrita, merge por campo ou revisão manual) e identificadores gerados no cliente." },
  { key: "files", test: (s) => s.flags.files, description: "Upload de arquivos maliciosos ou crescimento descontrolado do armazenamento.", impact: "medium", likelihood: "medium", mitigation: "Validar tipo e tamanho no servidor, armazenar fora do banco principal, URLs assinadas e política de retenção." },
  { key: "realtime", test: (s) => s.flags.realtime || s.flags.chat, description: "Custos e complexidade de conexões em tempo real.", impact: "medium", likelihood: "medium", mitigation: "Usar serviço gerenciado ou SSE quando a comunicação for unidirecional; definir limites de conexões." },
  { key: "personal-data", test: (s) => s.flags.personalData, description: "Não conformidade com a LGPD no tratamento de dados pessoais.", impact: "high", likelihood: "medium", mitigation: "Mapear base legal de cada dado, termos de uso, política de privacidade, exportação e exclusão a pedido do titular." },
  { key: "public-api", test: (s) => s.flags.publicApi || s.platforms.includes("API"), description: "Abuso da API, quebra de compatibilidade e vazamento de chaves.", impact: "medium", likelihood: "medium", mitigation: "Chaves com escopo, limites de requisição, versionamento explícito e rotação de credenciais." },
  { key: "scale", test: (s) => s.flags.highScale, description: "Degradação de desempenho com o crescimento do número de usuários.", impact: "medium", likelihood: "medium", mitigation: "Metas de desempenho, índices adequados, cache, filas para tarefas pesadas e testes de carga antes de campanhas." },
  { key: "deadline", test: (s) => s.flags.tightDeadline, description: "Prazo curto pode levar a um MVP grande demais e com baixa qualidade.", impact: "high", likelihood: "high", mitigation: "Reduzir o MVP às funcionalidades P0, congelar o escopo e manter testes dos fluxos críticos." },
  { key: "integrations", test: (s) => s.integrations.length >= 3, description: "Dependência de muitas integrações externas no início do projeto.", impact: "medium", likelihood: "medium", mitigation: "Priorizar integrações essenciais para o MVP, isolar cada integração atrás de um adaptador e prever modo de falha." },
  { key: "payments-demo", test: (s) => s.flags.payments && s.flags.academic, description: "Cobrança real não faz sentido num TCC e expõe dados de pagamento sem necessidade.", impact: "medium", likelihood: "medium", mitigation: "Simular o pagamento ou usar o modo de teste (sandbox) de um gateway. Nenhuma cobrança real e nenhum dado de cartão armazenado." },
  { key: "free-tier", test: (s) => s.flags.lowBudget, description: "Limites dos planos gratuitos: servidor que hiberna sem uso, cota de banco e de requisições podem atrapalhar a demonstração.", impact: "medium", likelihood: "high", mitigation: "Acordar o servidor alguns minutos antes da apresentação, manter poucos dados de demonstração, conhecer os limites de cada serviço e gravar um vídeo da demo como plano B." },
  { key: "academic-scope", test: (s) => s.flags.academic, description: "Escopo maior do que cabe no prazo do TCC e no tamanho da equipe.", impact: "high", likelihood: "high", mitigation: "Fechar o MVP com o orientador, priorizar o que será demonstrado à banca e registrar o restante como trabalhos futuros." },
  { key: "invoicing", test: (s) => s.flags.invoicing, description: "Complexidade fiscal e regras que variam por município ou estado.", impact: "high", likelihood: "medium", mitigation: "Usar provedor especializado de emissão fiscal e validar regras com contador." },
];

export function detectRisks(signals: Signals): Risk[] {
  return riskRules
    .filter((r) => r.test(signals))
    .map((r) => ({ id: `RSK-${r.key}`, description: r.description, impact: r.impact, likelihood: r.likelihood, mitigation: r.mitigation, status: "open" as const, source: "system" as const }));
}

interface SuggestionRule {
  test: (s: Signals, templateId: string) => boolean;
  text: string;
}

const suggestionRules: SuggestionRule[] = [
  { test: (s) => s.flags.multiTenant || s.flags.b2b, text: "Onboarding de nova organização com convite do primeiro administrador." },
  { test: (s) => s.roles.length > 1, text: "Gestão de usuários e permissões por perfil." },
  { test: (s) => s.flags.guardians || s.roles.includes("Responsável"), text: "Painel do responsável para acompanhar atividades e avisos." },
  { test: (s) => s.flags.notifications, text: "Central de notificações com preferências por usuário." },
  { test: (s) => s.flags.reports, text: "Painel de indicadores para gestores com filtros por período." },
  { test: (s) => s.flags.files, text: "Upload com validação de tipo, tamanho e pré-visualização." },
  { test: (s) => s.flags.approvals, text: "Histórico de aprovações com responsável, data e justificativa." },
  { test: (s) => s.flags.payments, text: "Controle de status de pagamento (pendente, pago, estornado) com conciliação." },
  { test: (s) => s.flags.personalData, text: "Exportação e exclusão de dados pessoais a pedido do titular (LGPD)." },
  { test: (s) => s.flags.ai, text: "Modo manual quando a IA estiver indisponível ou desativada." },
  { test: (s) => s.flags.scheduling, text: "Lembretes automáticos antes dos agendamentos." },
  { test: (s, t) => t === "education" || s.organizations.includes("Escola"), text: "Calendário de atividades com prazos e status de entrega por aluno." },
  { test: (s) => s.flags.b2b, text: "Registro de auditoria das ações administrativas." },
  { test: (s) => s.flags.multiUnit, text: "Filtro global por unidade em listas e relatórios." },
  { test: (s, t) => t === "crm", text: "Quadro kanban do funil com arrastar e soltar entre etapas." },
  { test: (s, t) => t === "finance", text: "Fechamento mensal com bloqueio de lançamentos de períodos encerrados." },
  { test: (s) => s.flags.offline, text: "Indicador de sincronização pendente e fila de envio offline." },
];

export function detectSuggestions(signals: Signals, templateId: string): string[] {
  return suggestionRules.filter((r) => r.test(signals, templateId)).map((r) => r.text);
}

function mergeById<T extends { id: string; status: string }>(current: T[], incoming: T[]): number {
  let added = 0;
  for (const item of incoming) {
    if (current.some((c) => c.id === item.id)) continue;
    current.push(item);
    added++;
  }
  return added;
}

function appendVision(spec: ProjectSpec, field: keyof ProjectSpec["vision"], text: string) {
  const cur = spec.vision[field];
  if (!cur) spec.vision[field] = text;
  else if (!normalizeText(cur).includes(normalizeText(text)) && cur.length + text.length < 99000) spec.vision[field] = `${cur}\n${text}`;
}

export function message(role: Message["role"], content: string, extra: Partial<Message> = {}): Message {
  return { id: uid("msg"), role, content, dimension: "", context: "", options: [], engine: "local", createdAt: nowIso(), ...extra };
}

export function applyInsights(spec: ProjectSpec, templateId: string) {
  const ctx = buildContext(spec, templateId);
  const s = ctx.signals;
  let knowledge = 0;
  const mentionDims: Array<[string[], string, string]> = [
    [s.roles, "roles", "Perfil mencionado"],
    [s.platforms, "platform", "Plataforma mencionada"],
    [s.integrations, "integrations", "Integração mencionada"],
  ];
  for (const [items, dimension, label] of mentionDims) {
    for (const name of items) {
      const statement = `${label}: ${name}`;
      const confirmedSame = spec.knowledge.some((k) => k.dimension === dimension && k.status === "confirmed" && normalizeText(k.statement).includes(normalizeText(name)));
      if (confirmedSame) continue;
      if (addKnowledge(spec, { dimension, statement, status: "needs_validation", source: "system" })) knowledge++;
    }
  }
  for (const role of s.roles) {
    if (spec.roles.some((r) => normalizeText(r.name) === normalizeText(role))) continue;
    spec.roles.push({ id: nextCode("PER", spec.roles.map((r) => r.id), 2), name: role, description: "", permissions: [], restrictions: [], status: "needs_validation", source: "system" });
  }
  let suggestions = 0;
  for (const text of detectSuggestions(s, templateId)) {
    if (spec.knowledge.some((k) => k.dimension === "suggestion" && k.statement === text)) continue;
    if (addKnowledge(spec, { dimension: "suggestion", statement: text, status: "suggested", source: "system" })) suggestions++;
  }
  const risks = mergeById(spec.risks, detectRisks(s));
  const contradictions = mergeById(spec.contradictions, detectContradictions(spec, s));
  return { knowledge, suggestions, risks, contradictions, signals: s };
}

export function startDiscovery(spec: ProjectSpec, templateId: string, idea: string): ProjectSpec {
  const next = clone(spec);
  if (idea.trim()) {
    next.discovery.messages.push(message("user", idea.trim(), { dimension: "idea" }));
    addKnowledge(next, { dimension: "idea", statement: idea.trim(), status: "confirmed", source: "user" });
    appendVision(next, "solution", idea.trim());
    if (!next.discovery.coveredDimensions.includes("idea")) next.discovery.coveredDimensions.push("idea");
  }
  applyInsights(next, templateId);
  const q = nextDimension(next, templateId);
  if (q) {
    next.discovery.currentDimension = q.dimension.id;
    const intro = idea.trim()
      ? "Ideia registrada. Antes de gerar qualquer documento, vou entender os pontos que ainda estão em aberto."
      : "Vamos começar pela ideia.";
    next.discovery.messages.push(message("assistant", `${intro}\n\n${q.question.text}`, { dimension: q.dimension.id, context: q.question.context, options: q.question.options }));
  }
  next.discovery.completeness = computeCompleteness(next, templateId);
  return next;
}

function summarizeAdds(r: ReturnType<typeof applyInsights>): string[] {
  const out: string[] = [];
  if (r.signals.roles.length) out.push(`perfis identificados: ${r.signals.roles.join(", ")}`);
  if (r.risks) out.push(`${r.risks} risco(s) novo(s) registrado(s)`);
  if (r.contradictions) out.push(`${r.contradictions} possível(is) contradição(ões) para revisar`);
  if (r.suggestions) out.push(`${r.suggestions} sugestão(ões) de funcionalidade aguardando sua validação`);
  return out;
}

export function answerTurn(spec: ProjectSpec, templateId: string, answer: string, dimensionId?: string): TurnResult {
  const next = clone(spec);
  const text = answer.trim();
  const dimId = dimensionId || next.discovery.currentDimension || "idea";
  const dim = dimensionById.get(dimId);
  next.discovery.messages.push(message("user", text, { dimension: dimId }));
  let knowledgeAdded = 0;
  const notes: string[] = [];
  if (isUnknownAnswer(text)) {
    addKnowledge(next, { dimension: dimId, statement: `${dim?.label ?? dimId}: a definir (${text})`, status: "pending", source: "user" });
    if (!next.discovery.skippedDimensions.includes(dimId)) next.discovery.skippedDimensions.push(dimId);
    notes.push(`Marquei "${dim?.label ?? dimId}" como pendente. Ela aparecerá no relatório de validação até ser decidida.`);
  } else {
    const statement = isNegativeAnswer(text) && dim ? `${dim.label}: ${text}` : text;
    if (addKnowledge(next, { dimension: dimId, statement, status: "confirmed", source: "user" })) knowledgeAdded++;
    if (dim?.visionField) appendVision(next, dim.visionField, text);
    if (dimId === "audience") appendVision(next, "audience", text);
    if (dimId === "goal") appendVision(next, "successMetrics", text);
    if (dimId === "constraints") next.constraints = [...new Set([...next.constraints, text])];
    if (dimId === "tech_preferences" && !/sem preferencia|recomende/i.test(normalizeText(text))) {
      next.architecture.preferences = [...new Set([...next.architecture.preferences, text])];
    }
    for (const k of next.knowledge) {
      if (k.dimension === dimId && k.status === "needs_validation" && k.source === "system" && /confirmo|corretos|esses perfis|apenas essas/.test(normalizeText(text))) {
        k.status = "confirmed";
        k.updatedAt = nowIso();
      }
    }
    next.discovery.skippedDimensions = next.discovery.skippedDimensions.filter((d) => d !== dimId);
    if (!next.discovery.coveredDimensions.includes(dimId)) next.discovery.coveredDimensions.push(dimId);
  }
  const insights = applyInsights(next, templateId);
  knowledgeAdded += insights.knowledge;
  const adds = summarizeAdds(insights);
  next.discovery.completeness = computeCompleteness(next, templateId);
  const q = nextDimension(next, templateId);
  const head = notes.length ? notes.join(" ") : `Registrado em "${dim?.label ?? dimId}".`;
  const detail = adds.length ? ` Também ${adds.join("; ")}.` : "";
  let reply: Message;
  if (q) {
    next.discovery.currentDimension = q.dimension.id;
    reply = message("assistant", `${head}${detail}\n\n${q.question.text}`, { dimension: q.dimension.id, context: q.question.context, options: q.question.options });
  } else {
    next.discovery.currentDimension = "";
    reply = message(
      "assistant",
      `${head}${detail}\n\nCobri todos os tópicos de descoberta aplicáveis a este projeto. Revise os itens que exigem validação e use "Consolidar descoberta" para transformar as respostas confirmadas em visão e requisitos sugeridos. Você pode continuar escrevendo para acrescentar detalhes ou voltar a qualquer etapa.`,
      { dimension: "", context: "" },
    );
  }
  next.discovery.messages.push(reply);
  next.discovery.lastEngine = "local";
  return { spec: next, reply, added: { knowledge: knowledgeAdded, risks: insights.risks, contradictions: insights.contradictions, suggestions: insights.suggestions } };
}

export function skipTurn(spec: ProjectSpec, templateId: string): TurnResult {
  return answerTurn(spec, templateId, "Pular por enquanto");
}

export function revisitTurn(spec: ProjectSpec, templateId: string, dimensionId: string): TurnResult {
  const next = clone(spec);
  const dim = dimensionById.get(dimensionId);
  if (!dim) throw new Error("dimension_not_found");
  next.discovery.coveredDimensions = next.discovery.coveredDimensions.filter((d) => d !== dimensionId);
  next.discovery.skippedDimensions = next.discovery.skippedDimensions.filter((d) => d !== dimensionId);
  next.discovery.currentDimension = dimensionId;
  const ctx = buildContext(next, templateId);
  const q = dim.ask(ctx);
  const current = next.knowledge.filter((k) => k.dimension === dimensionId && k.status !== "discarded");
  const recap = current.length ? `Registro atual em "${dim.label}":\n${current.map((k) => `- ${k.statement}`).join("\n")}\n\nSe quiser alterar, responda novamente. Itens anteriores continuam no histórico e podem ser descartados no painel de conhecimento.\n\n` : "";
  const reply = message("assistant", `Voltando para "${dim.label}".\n\n${recap}${q.text}`, { dimension: dimensionId, context: q.context, options: q.options });
  next.discovery.messages.push(reply);
  next.discovery.completeness = computeCompleteness(next, templateId);
  return { spec: next, reply, added: { knowledge: 0, risks: 0, contradictions: 0, suggestions: 0 } };
}

export function dimensionProgress(spec: ProjectSpec, templateId: string) {
  const ctx = buildContext(spec, templateId);
  return applicableDimensions(ctx).map((d) => {
    const items = spec.knowledge.filter((k) => k.dimension === d.id && k.status !== "discarded");
    const state = spec.discovery.coveredDimensions.includes(d.id)
      ? "covered"
      : spec.discovery.skippedDimensions.includes(d.id)
        ? "pending"
        : items.length
          ? "partial"
          : "open";
    return { id: d.id, label: d.label, group: d.group, required: d.required, state, count: items.length };
  });
}
