import type { Entity, Epic, Feature, ProjectSpec, Screen, Story, Task, TechChoice } from "./schema";
import { profileConstraints } from "./academic";
import { nextCode, normalizeText } from "./ids";
import { requirementPrefixes } from "./methodology";
import { buildContext } from "./discovery/engine";
import { extractSignals, type Signals } from "./discovery/lexicon";
import { parseAttribute } from "./templates";

const clone = <T>(v: T): T => JSON.parse(JSON.stringify(v));

export interface GenerationReport {
  added: Record<string, number>;
  notes: string[];
}

function answersOf(spec: ProjectSpec, dimension: string): string[] {
  return spec.knowledge.filter((k) => k.dimension === dimension && k.status === "confirmed").map((k) => k.statement);
}

function splitActions(text: string): string[] {
  return text
    .split(/\n|;|•|\u2022|(?:^|\s)\d+[.)]\s|,(?![^()]*\))/)
    .map((s) => s.replace(/^[-*\s]+/, "").trim())
    .filter((s) => s.length > 6 && s.length < 300);
}

const actionVerbs: Array<[RegExp, string]> = [
  [/^gerenci/, "Gerenciar"], [/^control/, "Controlar"], [/^cadastr/, "Cadastrar"], [/^agend/, "Agendar"], [/^envi/, "Enviar"],
  [/^acompanh/, "Acompanhar"], [/^registr/, "Registrar"], [/^emit/, "Emitir"], [/^vend/, "Vender"], [/^reserv/, "Reservar"],
  [/^organiz/, "Organizar"], [/^monitor/, "Monitorar"], [/^consult/, "Consultar"], [/^public/, "Publicar"], [/^receb/, "Receber"],
  [/^lanc/, "Lançar"], [/^administr/, "Administrar"], [/^comprar|^compr[ae]/, "Comprar"], [/^solicit/, "Solicitar"], [/^aprov/, "Aprovar"],
];

export function ideaActions(text: string): string[] {
  const out: string[] = [];
  const words = text.split(/(?<=[.;!?])\s+/);
  for (const sentence of words) {
    const tokens = sentence.split(/\s+/);
    for (let i = 0; i < tokens.length; i++) {
      const w = normalizeText(tokens[i]).replace(/[^a-z]/g, "");
      const verb = actionVerbs.find(([re]) => re.test(w))?.[1];
      if (!verb || w.length < 5) continue;
      const rest = tokens.slice(i + 1).join(" ").split(/[.;:!?]|\b(?:para|que|com o objetivo|onde|quando|porque)\b/)[0];
      const objects = rest.split(/,|\s+e\s+|\s+ou\s+/).map((o) => o.trim().replace(/^(as|os|a|o|suas|seus|sua|seu)\s+/i, "")).filter((o) => o.length > 2 && o.split(/\s+/).length <= 6);
      let current = verb;
      for (const o of objects.slice(0, 8)) {
        const [first, ...tail] = o.split(/\s+/);
        const other = actionVerbs.find(([re]) => re.test(normalizeText(first).replace(/[^a-z]/g, "")))?.[1];
        if (other && tail.length) {
          current = other;
          out.push(`${current} ${tail.join(" ").replace(/^(as|os|a|o)\s+/i, "")}`);
        } else out.push(`${current} ${o}`);
      }
      break;
    }
  }
  return [...new Set(out)].slice(0, 12);
}

function capitalize(s: string): string {
  return s ? s[0].toUpperCase() + s.slice(1) : s;
}

function sameText(a: string, b: string) {
  return normalizeText(a).replace(/[^a-z0-9]/g, "") === normalizeText(b).replace(/[^a-z0-9]/g, "");
}

export function synthesizeDiscovery(input: ProjectSpec, templateId: string): { spec: ProjectSpec; report: GenerationReport } {
  const spec = clone(input);
  const report: GenerationReport = { added: { requirements: 0, features: 0, roles: 0, decisions: 0 }, notes: [] };
  const { signals } = buildContext(spec, templateId);
  const addReq = (type: keyof typeof requirementPrefixes, title: string, rationale: string, priority: "P0" | "P1" | "P2" | "P3" = "P1") => {
    if (spec.requirements.some((r) => sameText(r.title, title))) return;
    spec.requirements.push({
      id: nextCode(requirementPrefixes[type], spec.requirements.map((r) => r.id)),
      type: type as never,
      title,
      description: title,
      rationale,
      priority,
      status: "suggested",
      source: "system",
      roleIds: [],
      featureIds: [],
      acceptanceCriteria: [],
    });
    report.added.requirements++;
  };
  const addFeature = (action: string, reqId: string | undefined, priority: "P0" | "P1") => {
    const name = capitalize(action.replace(/\.$/, "")).slice(0, 120);
    if (spec.features.some((f) => sameText(f.name, name))) return;
    if (!spec.modules.length) spec.modules.push({ id: "MOD-01", name: "Núcleo do produto", description: "Funcionalidades centrais identificadas na descoberta." });
    const actorRole = extractSignals(action).roles[0] ?? "";
    spec.features.push({
      id: nextCode("FT", spec.features.map((f) => f.id)),
      moduleId: spec.modules[0].id,
      name,
      goal: capitalize(action.replace(/\.$/, "")) + ".",
      description: "",
      actor: actorRole,
      rules: [],
      inputs: [],
      processing: [],
      outputs: [],
      dependencies: [],
      acceptanceCriteria: [],
      priority,
      complexity: "M",
      release: priority === "P0" ? "mvp" : "next",
      requirementIds: reqId ? [reqId] : [],
      status: "suggested",
      source: "system",
    });
    report.added.features = (report.added.features ?? 0) + 1;
  };
  for (const answer of answersOf(spec, "core_features")) {
    for (const action of splitActions(answer)) {
      const title = `O sistema deverá permitir: ${action.replace(/\.$/, "")}.`;
      addReq("functional", title, `Derivado da resposta de descoberta: "${answer.slice(0, 140)}"`, "P0");
      addFeature(action, spec.requirements.find((r) => sameText(r.title, title))?.id, "P0");
    }
  }
  if (!answersOf(spec, "core_features").length) {
    const source = [...answersOf(spec, "idea"), spec.vision.solution].filter(Boolean).join(". ");
    const derived = ideaActions(source);
    for (const action of derived) {
      const title = `O sistema deverá permitir: ${action}.`;
      addReq("functional", title, "Derivado da ideia inicial. Confirme na Descoberta, no tópico de funcionalidades principais.", "P1");
      addFeature(action, spec.requirements.find((r) => sameText(r.title, title))?.id, "P0");
    }
    if (derived.length) report.notes.push("Funcionalidades derivadas da ideia inicial porque o tópico de funcionalidades principais ainda não foi respondido.");
  }
  for (const k of spec.knowledge.filter((x) => x.dimension === "suggestion" && x.status === "confirmed")) {
    const title = k.statement.replace(/\.$/, "") + ".";
    addReq("functional", title, "Sugestão validada pelo usuário durante a descoberta.", "P1");
    addFeature(k.statement, spec.requirements.find((r) => sameText(r.title, title))?.id, "P1");
  }
  for (const f of spec.features) {
    for (const r of spec.requirements) {
      if (f.requirementIds.includes(r.id) && !r.featureIds.includes(f.id)) r.featureIds.push(f.id);
    }
  }
  if (signals.flags.multiTenant || answersOf(spec, "tenancy").some((a) => /isolad|sim/i.test(normalizeText(a)))) {
    addReq("non_functional", "O sistema deverá manter isolamento completo entre os dados das diferentes organizações.", "Definido na descoberta (separação de dados entre organizações).", "P0");
  }
  if (answersOf(spec, "auth").length || signals.roles.length > 1) {
    addReq("security", "O acesso às áreas privadas exigirá autenticação, e cada ação será autorizada conforme o perfil do usuário.", "Perfis com permissões diferentes foram identificados.", "P0");
  }
  if (signals.flags.personalData || answersOf(spec, "data_privacy").length) {
    addReq("security", "Dados pessoais serão tratados conforme a LGPD, com base legal registrada, acesso restrito e exclusão a pedido do titular.", "Dados pessoais citados na descoberta.", "P0");
  }
  if (signals.flags.minors) addReq("business_rule", "O cadastro de menores de idade exigirá consentimento registrado de um responsável legal.", "Público com menores de idade (LGPD art. 14).", "P0");
  const a11y = answersOf(spec, "accessibility").join(" ");
  if (!/sem requisito/i.test(a11y)) addReq("accessibility", "As interfaces deverão atender às diretrizes WCAG 2.2 nível AA (contraste, teclado, leitores de tela e textos alternativos).", a11y ? `Resposta: ${a11y.slice(0, 140)}` : "Padrão mínimo recomendado pelo framework CK.", "P1");
  if (signals.flags.files) addReq("security", "Arquivos enviados serão validados no servidor quanto a tipo, extensão e tamanho máximo antes do armazenamento.", "Upload de arquivos citado na descoberta.", "P0");
  if (signals.flags.offline) addReq("non_functional", "O aplicativo deverá permitir as ações definidas como offline e sincronizar quando a conexão voltar.", "Uso sem conexão citado na descoberta.", "P1");
  for (const integ of signals.integrations) addReq("integration", `O sistema deverá integrar-se com ${integ}.`, "Integração citada na descoberta. Confirmar se é obrigatória no MVP.", "P1");
  const scale = answersOf(spec, "scale").join(" ");
  if (scale) addReq("non_functional", `O sistema deverá suportar a escala informada (${scale.slice(0, 120)}) com tempo de resposta p95 abaixo de 500 ms nas operações principais.`, "Escala informada na descoberta.", "P1");
  for (const c of spec.constraints) addReq("constraint", c, "Restrição informada na descoberta.", "P1");
  for (const c of profileConstraints(spec.profile)) addReq("constraint", c, "Perfil do projeto definido na visão geral.", "P0");
  for (const role of signals.roles) {
    if (spec.roles.some((r) => sameText(r.name, role))) continue;
    spec.roles.push({ id: nextCode("PER", spec.roles.map((r) => r.id), 2), name: role, description: "", permissions: [], restrictions: [], status: "needs_validation", source: "system" });
    report.added.roles++;
  }
  if (!spec.vision.name && spec.vision.solution) spec.vision.name = spec.vision.solution.split(/[.!?\n]/)[0].slice(0, 60);
  if (!spec.vision.context && signals.platforms.length) spec.vision.context = `Uso previsto em: ${signals.platforms.join(", ")}.`;
  for (const t of answersOf(spec, "tenancy")) {
    const title = /nao|único|unico|compartilhado/i.test(normalizeText(t)) ? "Ambiente único compartilhado entre organizações" : "Ambiente isolado por organização (multi-tenant)";
    if (spec.decisions.some((d) => d.title === title)) continue;
    spec.decisions.push({ id: nextCode("DEC", spec.decisions.map((d) => d.id)), title, description: t, rationale: "Resposta registrada na descoberta.", alternatives: "", phase: "discovery", status: "proposed", source: "system", createdAt: new Date().toISOString(), decidedAt: "" });
    report.added.decisions++;
  }
  return { spec, report };
}

const knownTech: Array<[RegExp, string, string]> = [
  [/\bnext\.?js\b|\bnextjs\b/, "Frontend", "Next.js"],
  [/\breact native\b|\bexpo\b/, "Mobile", "React Native (Expo)"],
  [/\breact\b(?! native)/, "Frontend", "React"],
  [/\bvue\b|\bnuxt\b/, "Frontend", "Vue.js"],
  [/\bangular\b/, "Frontend", "Angular"],
  [/\bsvelte\b/, "Frontend", "Svelte"],
  [/\bflutter\b/, "Mobile", "Flutter"],
  [/\bnestjs\b|\bnest\b/, "Backend", "NestJS"],
  [/\bfastify\b/, "Backend", "Fastify"],
  [/\bexpress\b/, "Backend", "Express"],
  [/\bdjango\b/, "Backend", "Django"],
  [/\bfastapi\b/, "Backend", "FastAPI"],
  [/\blaravel\b|\bphp\b/, "Backend", "Laravel (PHP)"],
  [/\bspring\b|\bjava\b/, "Backend", "Spring Boot (Java)"],
  [/\b\.net\b|\bc#\b|\bdotnet\b/, "Backend", ".NET"],
  [/\bgolang\b|\bgo\b(?=\s|$)/, "Backend", "Go"],
  [/\brails\b|\bruby\b/, "Backend", "Ruby on Rails"],
  [/\bpostgres(ql)?\b/, "Banco de dados", "PostgreSQL"],
  [/\bmysql\b|\bmariadb\b/, "Banco de dados", "MySQL"],
  [/\bmongo(db)?\b/, "Banco de dados", "MongoDB"],
  [/\bsupabase\b/, "Plataforma", "Supabase"],
  [/\bfirebase\b/, "Plataforma", "Firebase"],
  [/\btypescript\b/, "Linguagem", "TypeScript"],
  [/\bpython\b/, "Linguagem", "Python"],
  [/\btailwind\b/, "Estilo", "Tailwind CSS"],
  [/\bvercel\b/, "Hospedagem", "Vercel"],
  [/\brender\b/, "Hospedagem", "Render"],
  [/\baws\b/, "Hospedagem", "AWS"],
  [/\bazure\b/, "Hospedagem", "Azure"],
  [/\bgoogle cloud\b|\bgcp\b/, "Hospedagem", "Google Cloud"],
  [/\bdocker\b/, "Infraestrutura", "Docker"],
];

export function detectMandatoryTech(texts: string[]): Array<{ layer: string; technology: string }> {
  const text = normalizeText(texts.join(" "));
  const out: Array<{ layer: string; technology: string }> = [];
  for (const [re, layer, technology] of knownTech) if (re.test(text) && !out.some((o) => o.technology === technology)) out.push({ layer, technology });
  return out;
}

interface Profile {
  s: Signals;
  mobile: boolean;
  pwa: boolean;
  web: boolean;
  api: boolean;
  seo: boolean;
  tenancy: boolean;
  large: boolean;
}

function profile(spec: ProjectSpec, templateId: string): Profile {
  const { signals: s } = buildContext(spec, templateId);
  const text = normalizeText([spec.vision.productType, ...answersOf(spec, "platform")].join(" "));
  const mobile = s.platforms.some((p) => ["Mobile", "Android", "iOS"].includes(p)) && !/\bpwa\b/.test(text) && !s.flags.webOnly;
  const pwa = /\bpwa\b/.test(text);
  return {
    s,
    mobile,
    pwa,
    web: !s.flags.mobileOnly || s.platforms.includes("Web") || !mobile,
    api: s.platforms.includes("API") || templateId === "api",
    seo: /marketplace|catalogo publico|landing|blog|loja virtual|e-?commerce/.test(normalizeText(spec.vision.solution + " " + spec.vision.productType)),
    tenancy: s.flags.multiTenant || s.flags.b2b || ["saas", "erp", "crm"].includes(templateId),
    large: !s.flags.academic && (["erp"].includes(templateId) || spec.modules.length > 6 || s.flags.highScale),
  };
}

export function proposeArchitecture(input: ProjectSpec, templateId: string): { spec: ProjectSpec; report: GenerationReport } {
  const spec = clone(input);
  const report: GenerationReport = { added: { stack: 0, decisions: 0 }, notes: [] };
  const p = profile(spec, templateId);
  const mandatory = detectMandatoryTech([...spec.architecture.preferences, ...spec.architecture.mandatoryTechnologies, ...answersOf(spec, "tech_preferences")]);
  const pick = (layer: string, fallback: string) => mandatory.find((m) => m.layer === layer)?.technology ?? fallback;
  const a = spec.architecture;
  const set = (key: keyof typeof a, value: string) => {
    if (typeof a[key] === "string" && !(a[key] as string).trim()) (a as Record<string, unknown>)[key] = value;
  };
  const zero = spec.profile.zeroCost;
  const academic = p.s.flags.academic;
  const frontend = pick("Frontend", p.seo ? "Next.js" : "React + Vite");
  const mobileTech = pick("Mobile", "React Native (Expo)");
  const backend = pick("Backend", p.large ? "NestJS" : "Fastify");
  const database = pick("Banco de dados", "PostgreSQL");
  const lang = mandatory.find((m) => m.layer === "Linguagem")?.technology ?? "TypeScript";
  set("style", p.large ? "Monólito modular com filas para tarefas assíncronas" : "Monólito modular (API + SPA) com camadas bem definidas");
  set(
    "rationale",
    academic ? `Para um TCC, um monólito modular é o caminho mais seguro: um único repositório e um único deploy, fácil de explicar à banca, de testar e de manter dentro dos planos gratuitos. Microsserviços, filas e cache distribuído aumentariam o trabalho e o custo sem ganho para a avaliação; podem ser citados como trabalhos futuros.${zero ? " Todas as escolhas abaixo usam ferramentas de código aberto e planos gratuitos, sem cartão de crédito." : ""}` : `Para o estágio atual (${p.s.flags.highScale ? "escala alta prevista" : "MVP com escala inicial moderada"}), um monólito modular entrega mais rápido, com um único deploy, menos custo operacional e fronteiras claras entre módulos que permitem extrair serviços no futuro se houver necessidade comprovada. Microsserviços não são recomendados agora porque aumentam complexidade de deploy, observabilidade e consistência de dados sem benefício proporcional.`,
  );
  set("frontend", p.web ? `${frontend} com ${lang}, roteamento por área, componentes acessíveis e estado de servidor com cache (TanStack Query ou equivalente).${p.pwa ? " Configurado como PWA instalável com service worker." : ""}` : "Sem frontend web dedicado. Painel administrativo mínimo recomendado.");
  if (p.mobile) set("frontend", `${a.frontend}\nMobile: ${mobileTech}, compartilhando tipos e validações com o backend.`);
  set("backend", `${backend} em ${lang === "TypeScript" ? "Node.js com TypeScript" : lang}, organizado por módulos de domínio (rotas, serviços, repositórios), validação de entrada com esquemas (Zod ou equivalente) e tratamento de erros padronizado.`);
  set("database", `${database} como banco principal${p.tenancy ? ", com coluna organizacao_id em todas as tabelas de domínio e políticas de Row Level Security como segunda barreira de isolamento" : ""}. Migrações versionadas no repositório.`);
  set("authentication", p.s.flags.noLogin ? "Áreas públicas sem login; áreas administrativas com autenticação por e-mail e senha." : `Sessões seguras com cookie httpOnly ou tokens de curta duração com renovação; senhas com hash Argon2id ou scrypt${p.s.integrations.includes("Login social ou SSO") ? "; login social/SSO via OpenID Connect" : ""}. Recuperação de senha por e-mail com token de uso único.`);
  set("authorization", `Controle de acesso baseado em perfis (RBAC)${spec.roles.length ? ` com os perfis ${spec.roles.map((r) => r.name).join(", ")}` : ""}. Toda verificação acontece no servidor; o frontend apenas oculta ações.${p.tenancy ? " Toda requisição carrega o contexto da organização e é filtrada por ele." : ""}`);
  set("apis", `${p.api ? "API REST versionada (/v1) documentada em OpenAPI, com" : "API REST interna documentada em OpenAPI, com"} respostas de erro padronizadas, paginação por cursor e limites de requisição.`);
  const freeNote: Record<string, string> = { WhatsApp: "envio simulado e registrado em log, ou troca por e-mail, porque o envio oficial cobra por mensagem", SMS: "envio simulado e registrado em log, porque cada mensagem tem custo", "Gateway de pagamento": "modo de teste (sandbox), sem cobrança real", Pix: "Pix simulado ou em modo de teste", Boleto: "boleto em modo de teste", "Emissão de nota fiscal": "emissão simulada, porque provedores fiscais são pagos", "Provedor de IA": "plano gratuito ou modelo local, com resposta simulada quando a cota acabar" };
  set("integrations", p.s.integrations.length ? p.s.integrations.map((i) => zero && freeNote[i] ? `${i}: ${freeNote[i]}. Isolado atrás de um adaptador para trocar pela integração real no futuro.` : `${i}: isolado atrás de um adaptador com tratamento de falhas e novas tentativas.`).join("\n") : "Nenhuma integração obrigatória identificada até o momento.");
  set("fileStorage", p.s.flags.files ? "Armazenamento de objetos compatível com S3 (ex.: Cloudflare R2, Supabase Storage), com URLs assinadas, validação de tipo e tamanho e metadados no banco." : "Não há upload de arquivos previsto. Se surgir, usar armazenamento de objetos compatível com S3.");
  set("externalServices", (zero
    ? [p.s.flags.notifications ? "E-mail: plano gratuito de um serviço transacional (ex.: Resend ou Brevo) ou envio simulado, registrado em log, para a demonstração" : "", p.s.flags.payments ? "Pagamentos: modo de teste (sandbox) de um gateway como Mercado Pago ou Stripe, ou pagamento simulado. Nenhuma cobrança real" : "", p.s.flags.ai ? "IA: plano gratuito de um provedor (ex.: Gemini pelo Google AI Studio) ou modelo local (Ollama), com resposta simulada quando a cota acabar" : "", p.mobile ? "Push: Expo Push, gratuito" : "", p.s.integrations.some((i) => /whatsapp|sms/i.test(i)) ? "Mensagens por WhatsApp ou celular têm custo por envio: simular ou usar e-mail" : ""]
    : [p.s.flags.notifications ? "Envio de e-mail transacional (ex.: Resend, SES)" : "", p.s.flags.payments ? "Gateway de pagamento com webhooks" : "", p.s.flags.ai ? "Provedor de IA atrás de camada de abstração" : "", p.mobile ? "Serviço de push (Expo Push / FCM / APNs)" : ""]).filter(Boolean).join("\n") || "Nenhum serviço externo obrigatório identificado.");
  set("deployment", zero ? `Tudo em planos gratuitos, sem cartão de crédito: frontend estático no GitHub Pages, Vercel (Hobby) ou Netlify; API no Render (plano gratuito, hiberna após um período sem uso) ou em funções serverless da Vercel; PostgreSQL gratuito no Neon ou Supabase. Deploy automático pelo GitHub Actions a cada push na branch principal.${academic ? " Antes da banca, acordar o servidor e conferir a demo." : ""} Conferir os limites atuais de cada plano antes de escolher.` : p.s.flags.lowBudget ? "Hospedagem com plano gratuito ou de baixo custo (ex.: Render, Railway ou Fly.io) e PostgreSQL gerenciado (ex.: Neon ou Supabase). Deploy automático a partir da branch principal com migrações executadas no início." : "Contêiner Docker em plataforma gerenciada (Render, Fly.io, Railway ou cloud equivalente), PostgreSQL gerenciado com backups diários, ambientes de staging e produção e pipeline de CI com testes antes do deploy.");
  set("security", "Validação e sanitização de toda entrada no servidor, proteção contra CSRF e XSS, cabeçalhos de segurança, limites de requisição, segredos apenas em variáveis de ambiente, princípio do menor privilégio e registro de auditoria de ações sensíveis.");
  set("scalability", academic ? "Escala de demonstração: poucos usuários simultâneos nos testes e na apresentação. Servidor sem estado e índices nas colunas de busca bastam; cache, filas e réplicas ficam como trabalhos futuros." : p.s.flags.highScale ? "Servidores sem estado atrás de balanceador, cache para leituras frequentes, filas para tarefas pesadas, índices revisados e réplicas de leitura quando necessário." : "Servidor sem estado que permite escalar horizontalmente; índices nas colunas de filtro; filas apenas quando houver tarefas demoradas.");
  set("observability", zero ? "Logs estruturados no console da plataforma de hospedagem, tratamento de erros padronizado e verificação de saúde (/health). Monitoramento de erros com o plano gratuito do Sentry é opcional." : "Logs estruturados em JSON com identificador de requisição, monitoramento de erros (ex.: Sentry), verificação de saúde (/health) e métricas básicas de latência e taxa de erro.");
  set("directoryStructure", directoryFor(frontend, backend, p.mobile));
  const choices: Array<Omit<TechChoice, "id">> = [
    { layer: "Linguagem", technology: lang, rationale: "Tipagem estática compartilhada entre frontend e backend reduz erros de integração.", alternatives: "JavaScript, Python", mandatory: mandatory.some((m) => m.technology === lang), status: "suggested" },
    ...(p.web ? [{ layer: "Frontend", technology: frontend, rationale: p.seo ? "Renderização no servidor favorece SEO das páginas públicas." : "SPA rápida para aplicação autenticada, sem necessidade de SEO.", alternatives: p.seo ? "Astro, Remix" : "Next.js, Vue", mandatory: mandatory.some((m) => m.technology === frontend), status: "suggested" as const }] : []),
    ...(p.mobile ? [{ layer: "Mobile", technology: mobileTech, rationale: "Um único código para Android e iOS, com acesso a recursos nativos e publicação nas lojas.", alternatives: "Flutter, nativo (Kotlin/Swift)", mandatory: mandatory.some((m) => m.technology === mobileTech), status: "suggested" as const }] : []),
    { layer: "Backend", technology: backend, rationale: p.large ? "Estrutura modular opinativa ajuda a organizar muitos domínios." : "Leve, rápido e com validação por esquema integrada.", alternatives: "Express, NestJS, FastAPI", mandatory: mandatory.some((m) => m.technology === backend), status: "suggested" },
    { layer: "Banco de dados", technology: database, rationale: "Relacional, transacional, com JSON e Row Level Security para isolamento.", alternatives: "MySQL", mandatory: mandatory.some((m) => m.technology === database), status: "suggested" },
    { layer: "ORM / acesso a dados", technology: "Drizzle ORM ou Prisma", rationale: "Migrações versionadas e consultas tipadas.", alternatives: "Kysely, SQL puro", mandatory: false, status: "suggested" },
    { layer: "Validação", technology: "Zod", rationale: "Esquemas únicos para validar entrada no servidor e formulários no cliente.", alternatives: "Valibot, Yup", mandatory: false, status: "suggested" },
    { layer: "Estilo", technology: pick("Estilo", "Tailwind CSS com design tokens"), rationale: "Tokens da identidade visual aplicados de forma consistente.", alternatives: "CSS Modules", mandatory: mandatory.some((m) => m.layer === "Estilo"), status: "suggested" },
    { layer: "Testes", technology: "Vitest + Playwright", rationale: "Testes unitários e de integração rápidos e testes ponta a ponta dos fluxos críticos.", alternatives: "Jest, Cypress", mandatory: false, status: "suggested" },
    { layer: "Hospedagem", technology: pick("Hospedagem", zero ? "GitHub Pages ou Vercel (frontend) + Render gratuito (API) + Neon ou Supabase gratuito (banco)" : p.s.flags.lowBudget ? "Render + PostgreSQL gerenciado" : "Contêiner em plataforma gerenciada"), rationale: zero ? "Planos gratuitos, sem cartão de crédito, com HTTPS e deploy automático pelo GitHub." : "Deploy simples, HTTPS automático e custo compatível com o estágio.", alternatives: zero ? "Netlify, Cloudflare Pages, Fly.io" : "Fly.io, Railway, AWS", mandatory: mandatory.some((m) => m.layer === "Hospedagem"), status: "suggested" },
    ...(p.s.flags.files ? [{ layer: "Armazenamento", technology: "Object storage compatível com S3", rationale: "Arquivos fora do banco, com URLs assinadas.", alternatives: "Supabase Storage, Cloudflare R2", mandatory: false, status: "suggested" as const }] : []),
    ...(p.s.flags.realtime || p.s.flags.chat ? [{ layer: "Tempo real", technology: "WebSocket (Socket.IO) ou SSE", rationale: "Atualizações sem recarregar a página.", alternatives: "Supabase Realtime, Pusher", mandatory: false, status: "suggested" as const }] : []),
    ...(p.s.flags.ai ? [{ layer: "IA", technology: "Camada de abstração de provedores", rationale: "Permite trocar de provedor e controlar custos e falhas.", alternatives: "SDK direto de um provedor", mandatory: false, status: "suggested" as const }] : []),
  ];
  for (const m of mandatory) if (!choices.some((c) => c.technology === m.technology)) choices.push({ layer: m.layer, technology: m.technology, rationale: "Tecnologia informada como obrigatória ou preferida.", alternatives: "", mandatory: true, status: "approved" });
  for (const c of choices) {
    if (a.stack.some((x) => x.layer === c.layer)) continue;
    a.stack.push({ id: nextCode("TEC", a.stack.map((x) => x.id), 2), ...c, status: c.mandatory ? "approved" : c.status });
    report.added.stack++;
  }
  a.mandatoryTechnologies = [...new Set([...a.mandatoryTechnologies, ...mandatory.map((m) => m.technology)])];
  const decisionTitle = `Estilo arquitetural: ${a.style.split("\n")[0]}`;
  if (!spec.decisions.some((d) => d.title === decisionTitle)) {
    spec.decisions.push({ id: nextCode("DEC", spec.decisions.map((d) => d.id)), title: decisionTitle, description: a.style, rationale: a.rationale, alternatives: "Microsserviços; serverless puro", phase: "architecture", status: "proposed", source: "system", createdAt: new Date().toISOString(), decidedAt: "" });
    report.added.decisions++;
  }
  return { spec, report };
}

function directoryFor(frontend: string, backend: string, mobile: boolean): string {
  const lines = [
    "/",
    "├── apps/",
    `│   ├── web/                ${frontend}`,
    "│   │   └── src/",
    "│   │       ├── app/        rotas e layouts",
    "│   │       ├── features/   módulos de domínio (telas, hooks, componentes)",
    "│   │       ├── components/ componentes compartilhados e design system",
    "│   │       └── lib/        cliente HTTP, utilitários",
    `│   ├── api/                ${backend}`,
    "│   │   └── src/",
    "│   │       ├── modules/    um diretório por módulo (rotas, serviço, repositório, esquemas)",
    "│   │       ├── db/         migrações e acesso a dados",
    "│   │       ├── auth/       autenticação e autorização",
    "│   │       └── shared/     erros, logs, configuração",
  ];
  if (mobile) lines.push("│   └── mobile/             app React Native (Expo)");
  lines.push("├── packages/", "│   └── shared/             tipos e esquemas de validação compartilhados", "├── docs/                   especificação gerada pelo CK Product Maker", "└── tests/                  testes ponta a ponta");
  return lines.join("\n");
}

const stateHints: Array<[RegExp, string[], Array<[string, string, string]>]> = [
  [/pedido/, ["rascunho", "confirmado", "faturado", "cancelado"], [["rascunho", "confirmado", "Vendedor confirma o pedido"], ["confirmado", "faturado", "Faturamento emitido"], ["rascunho", "cancelado", "Pedido cancelado"], ["confirmado", "cancelado", "Cancelamento autorizado"]]],
  [/entrega/, ["pendente", "enviada", "atrasada", "corrigida"], [["pendente", "enviada", "Aluno envia dentro do prazo"], ["pendente", "atrasada", "Prazo vence sem envio"], ["atrasada", "enviada", "Envio após o prazo, se permitido"], ["enviada", "corrigida", "Professor registra nota"]]],
  [/agendamento/, ["solicitado", "confirmado", "realizado", "cancelado", "nao_compareceu"], [["solicitado", "confirmado", "Prestador confirma"], ["confirmado", "realizado", "Atendimento concluído"], ["solicitado", "cancelado", "Cliente ou prestador cancela"], ["confirmado", "cancelado", "Cancelamento conforme política"], ["confirmado", "nao_compareceu", "Cliente não comparece"]]],
  [/assinatura/, ["teste", "ativa", "inadimplente", "cancelada"], [["teste", "ativa", "Primeiro pagamento aprovado"], ["ativa", "inadimplente", "Falha de cobrança"], ["inadimplente", "ativa", "Pagamento regularizado"], ["inadimplente", "cancelada", "15 dias sem pagamento"], ["ativa", "cancelada", "Cliente cancela"]]],
  [/solicitacao/, ["aberta", "em_aprovacao", "aprovada", "recusada"], [["aberta", "em_aprovacao", "Colaborador envia para aprovação"], ["em_aprovacao", "aprovada", "Gestor aprova"], ["em_aprovacao", "recusada", "Gestor recusa com justificativa"], ["recusada", "aberta", "Colaborador ajusta e reabre"]]],
  [/oportunidade/, ["lead", "qualificacao", "proposta", "negociacao", "ganha", "perdida"], [["lead", "qualificacao", "Lead qualificado"], ["qualificacao", "proposta", "Proposta enviada"], ["proposta", "negociacao", "Cliente responde"], ["negociacao", "ganha", "Contrato assinado"], ["negociacao", "perdida", "Cliente desiste"]]],
  [/organizacao|escola|empresa/, ["ativa", "suspensa", "encerrada"], [["ativa", "suspensa", "Inadimplência ou violação de termos"], ["suspensa", "ativa", "Regularização"], ["ativa", "encerrada", "Encerramento solicitado"]]],
];

export function proposeDataModel(input: ProjectSpec, templateId: string): { spec: ProjectSpec; report: GenerationReport } {
  const spec = clone(input);
  const report: GenerationReport = { added: { entities: 0, relationships: 0, stateMachines: 0 }, notes: [] };
  const p = profile(spec, templateId);
  const ensure = (name: string, description: string, attrs: string[]): Entity => {
    const found = spec.dataModel.entities.find((e) => sameText(e.name, name));
    if (found) return found;
    const e: Entity = { id: nextCode("ENT", spec.dataModel.entities.map((x) => x.id), 2), name, description, attributes: attrs.map(parseAttribute), indexes: [], constraints: [], status: "suggested", source: "system" };
    spec.dataModel.entities.push(e);
    report.added.entities++;
    return e;
  };
  const rel = (from: Entity, to: Entity, cardinality: "1:1" | "1:N" | "N:1" | "N:N", description: string) => {
    if (spec.dataModel.relationships.some((r) => r.from === from.id && r.to === to.id)) return;
    spec.dataModel.relationships.push({ id: nextCode("REL", spec.dataModel.relationships.map((r) => r.id), 2), from: from.id, to: to.id, cardinality, description, onDelete: "restrict" });
    report.added.relationships++;
  };
  const user = ensure("Usuario", "Pessoa com acesso ao sistema.", ["id:uuid!*", "nome:string!", "email:string!*", "senha_hash:string!", "ativo:boolean!", "criado_em:datetime!"]);
  if (spec.roles.length > 1 && !user.attributes.some((a) => a.name === "perfil")) user.attributes.push(parseAttribute("perfil:enum!"));
  if (p.tenancy) {
    const orgLabel = buildContext(spec, templateId).signals.organizations[0] ?? "Organizacao";
    const org = ensure(orgLabel.normalize("NFD").replace(/[\u0300-\u036f]/g, ""), "Organização cliente (tenant). Todos os dados de domínio pertencem a uma organização.", ["id:uuid!*", "nome:string!", "slug:string!*", "status:enum!", "criado_em:datetime!"]);
    for (const e of spec.dataModel.entities) {
      if (e.id === org.id || e.id === user.id) continue;
      if (!e.attributes.some((a) => /organizacao_id|escola_id|empresa_id/.test(a.name))) {
        e.attributes.splice(1, 0, { ...parseAttribute(`${org.name.toLowerCase()}_id:uuid!`), description: "Isolamento multi-tenant." });
        e.indexes = [...new Set([...e.indexes, `${org.name.toLowerCase()}_id`])];
      }
    }
    rel(org, user, "1:N", "Usuários pertencem a uma organização.");
  }
  if (p.s.flags.files) rel(user, ensure("Arquivo", "Metadados de arquivos enviados; o conteúdo fica no armazenamento de objetos.", ["id:uuid!*", "nome_original:string!", "tipo_mime:string!", "tamanho_bytes:int!", "chave_armazenamento:string!*", "enviado_por:uuid!", "criado_em:datetime!"]), "1:N", "Arquivos enviados pelo usuário.");
  if (p.s.flags.notifications) rel(user, ensure("Notificacao", "Aviso destinado a um usuário.", ["id:uuid!*", "usuario_id:uuid!", "tipo:string!", "titulo:string!", "lida_em:datetime", "criada_em:datetime!"]), "1:N", "Notificações do usuário.");
  if (p.s.flags.payments) ensure("Pagamento", "Transação registrada pelo gateway.", ["id:uuid!*", "referencia_externa:string!*", "valor:decimal!", "status:enum!", "pago_em:datetime", "criado_em:datetime!"]);
  if (p.s.flags.b2b || p.s.flags.approvals) rel(user, ensure("RegistroAuditoria", "Trilha imutável de ações sensíveis.", ["id:uuid!*", "usuario_id:uuid!", "acao:string!", "entidade:string!", "entidade_id:string!", "dados:json", "criado_em:datetime!"]), "1:N", "Ações executadas pelo usuário.");
  if (p.s.flags.minors) ensure("Consentimento", "Consentimento do responsável para tratamento de dados do menor.", ["id:uuid!*", "aluno_id:uuid!", "responsavel_id:uuid!", "versao_termo:string!", "aceito_em:datetime!", "revogado_em:datetime"]);
  for (const e of spec.dataModel.entities) {
    for (const a of e.attributes) {
      if (a.unique && a.name !== "id") e.constraints = [...new Set([...e.constraints, `UNIQUE (${a.name})`])];
      if (/_id$/.test(a.name)) e.indexes = [...new Set([...e.indexes, a.name])];
    }
    const statusAttr = e.attributes.find((a) => a.type === "enum" && /status|etapa|decisao/.test(a.name));
    if (!statusAttr || spec.stateMachines.some((m) => m.entity === e.name)) continue;
    const hint = stateHints.find(([re]) => re.test(normalizeText(e.name)));
    const states = hint?.[1] ?? ["rascunho", "ativo", "inativo"];
    const transitions = (hint?.[2] ?? [["rascunho", "ativo", "Publicação"], ["ativo", "inativo", "Desativação"], ["inativo", "ativo", "Reativação"]]).map(([from, to, event]) => ({ from, to, event, guard: "" }));
    spec.stateMachines.push({ id: nextCode("SM", spec.stateMachines.map((m) => m.id), 2), entity: e.name, states, transitions });
    report.added.stateMachines++;
  }
  return { spec, report };
}

function moduleName(spec: ProjectSpec, f: Feature) {
  return spec.modules.find((m) => m.id === f.moduleId)?.name ?? "Geral";
}

export function proposeUx(input: ProjectSpec, templateId: string): { spec: ProjectSpec; report: GenerationReport } {
  const spec = clone(input);
  const report: GenerationReport = { added: { screens: 0 }, notes: [] };
  const p = profile(spec, templateId);
  const u = spec.ux;
  const setText = (key: keyof typeof u, value: string) => {
    if (typeof u[key] === "string" && !(u[key] as string).trim()) (u as Record<string, unknown>)[key] = value;
  };
  setText("navigation", p.mobile ? "Mobile: navegação inferior com até 5 abas (Início, áreas principais, Notificações, Perfil). Web administrativa: barra lateral recolhível agrupada por módulo, com cabeçalho contendo busca, notificações e menu do usuário." : `Barra lateral recolhível agrupada por módulo (${spec.modules.map((m) => m.name).join(", ") || "módulos do produto"}), cabeçalho com busca global, notificações e menu do usuário. Em telas menores, a barra lateral vira um menu deslizante.`);
  setText("visualHierarchy", "Um título por tela, ação primária destacada no canto superior direito, filtros acima das listas e conteúdo secundário em painéis laterais ou abas. No máximo uma ação primária visível por contexto.");
  setText("layouts", "Lista com filtros e tabela/cartões; detalhe com cabeçalho de resumo e abas; formulários em seções com validação em linha; painéis com indicadores no topo e listas de pendências abaixo.");
  setText("interactionPatterns", "Confirmação para ações destrutivas, desfazer quando possível, salvamento explícito em formulários longos, atalhos de teclado nas ações frequentes e feedback imediato de cada ação.");
  setText("microAnimations", "Transições de 150 a 250 ms com easing suave em hover, abertura de modais e troca de abas. Animações respeitam prefers-reduced-motion.");
  setText("accessibility", "WCAG 2.2 AA: contraste mínimo de 4,5:1 em textos, foco visível, navegação completa por teclado, rótulos em todos os campos, mensagens de erro associadas ao campo, textos alternativos e alvos de toque de pelo menos 44 px.");
  setText("responsiveness", p.mobile ? "App projetado para telas de 360 a 430 px. Painel web responsivo a partir de 768 px." : "Desktop como prioridade, layout fluido de 360 px a 1920 px, tabelas viram cartões abaixo de 768 px.");
  setText("loadingBehavior", "Skeletons que reproduzem o layout final em listas e detalhes; botões exibem estado de carregamento e ficam desabilitados durante o envio; carregamentos acima de 10 s exibem mensagem de progresso.");
  setText("emptyStates", "Todo estado vazio explica o que aparecerá ali e oferece a ação para criar o primeiro item, sem dados fictícios.");
  setText("errorHandling", "Erros de validação aparecem junto ao campo; erros de rede exibem aviso com opção de tentar novamente; erros de permissão explicam o motivo; nenhuma ação falha silenciosamente.");
  const add = (s: Omit<Screen, "id" | "status" | "loadingState" | "emptyState" | "errorState" | "responsive"> & Partial<Screen>) => {
    if (u.screens.some((x) => sameText(x.name, s.name))) return;
    u.screens.push({
      id: nextCode("TEL", u.screens.map((x) => x.id)),
      status: "suggested",
      loadingState: "Skeleton com a estrutura da tela.",
      emptyState: "Mensagem explicativa com ação para criar o primeiro item.",
      errorState: "Aviso com descrição do problema e botão tentar novamente.",
      responsive: "Layout em coluna única abaixo de 768 px.",
      ...s,
    });
    report.added.screens++;
  };
  if (!p.s.flags.noLogin) {
    add({ name: "Entrar", route: "/entrar", roleIds: [], purpose: "Autenticar o usuário.", layout: "Cartão central com logo, campos de e-mail e senha, link de recuperação.", components: ["Campo de e-mail", "Campo de senha com mostrar/ocultar", "Botão entrar", "Link esqueci minha senha"], featureIds: [], interactions: ["Enter envia o formulário", "Erro genérico para credenciais inválidas"] });
    add({ name: "Recuperar senha", route: "/recuperar-senha", roleIds: [], purpose: "Enviar link de redefinição de senha.", layout: "Cartão central com campo de e-mail.", components: ["Campo de e-mail", "Botão enviar"], featureIds: [], interactions: ["Mensagem neutra que não revela se o e-mail existe"] });
  }
  add({ name: "Início", route: "/", roleIds: spec.roles.map((r) => r.id), purpose: "Resumo do que exige atenção do usuário conforme o perfil.", layout: "Indicadores no topo, pendências e atividade recente abaixo.", components: ["Cartões de indicadores", "Lista de pendências", "Atividade recente"], featureIds: [], interactions: ["Cartões levam às listas filtradas"] });
  for (const f of spec.features.filter((x) => x.status !== "discarded")) {
    add({ name: f.name, route: `/${normalizeText(moduleName(spec, f)).replace(/[^a-z0-9]+/g, "-")}/${normalizeText(f.name).replace(/[^a-z0-9]+/g, "-")}`, roleIds: spec.roles.filter((r) => sameText(r.name, f.actor)).map((r) => r.id), purpose: f.goal || f.description, layout: "Lista com filtros e ação primária; detalhe ou formulário em painel ou página dedicada.", components: ["Cabeçalho com título e ação primária", "Filtros", "Lista ou tabela", "Formulário com validação em linha"], featureIds: [f.id], interactions: ["Confirmação em ações destrutivas", "Toast de sucesso após salvar"] });
  }
  if (p.s.flags.notifications) add({ name: "Notificações", route: "/notificacoes", roleIds: [], purpose: "Central de avisos com marcação de lidas e preferências.", layout: "Lista cronológica agrupada por dia.", components: ["Lista de notificações", "Filtro lidas/não lidas", "Preferências"], featureIds: [], interactions: ["Clicar leva ao item relacionado"] });
  if (spec.roles.length > 1) add({ name: "Usuários e permissões", route: "/administracao/usuarios", roleIds: spec.roles.filter((r) => /admin|propriet|gestor/i.test(r.name)).map((r) => r.id), purpose: "Gerenciar usuários, convites e perfis.", layout: "Tabela de usuários com filtro por perfil e ação de convite.", components: ["Tabela", "Modal de convite", "Seletor de perfil"], featureIds: [], interactions: ["Desativar exige confirmação"] });
  add({ name: "Perfil e preferências", route: "/perfil", roleIds: [], purpose: "Dados do usuário, senha e preferências.", layout: "Formulário em seções.", components: ["Dados pessoais", "Alterar senha", "Preferências de notificação"], featureIds: [], interactions: [] });
  if (!u.components.length) u.components = ["Botão (primário, secundário, perigo, fantasma)", "Campo de texto, área de texto, seleção, data", "Tabela com ordenação e paginação", "Cartão", "Modal e gaveta lateral", "Toast", "Badge de status", "Skeleton", "Estado vazio", "Abas", "Breadcrumb", "Menu de usuário"];
  return { spec, report };
}

export function proposeFlows(input: ProjectSpec): { spec: ProjectSpec; report: GenerationReport } {
  const spec = clone(input);
  const report: GenerationReport = { added: { flows: 0, businessRules: 0 }, notes: [] };
  for (const f of spec.features.filter((x) => x.status !== "discarded" && (x.priority === "P0" || x.priority === "P1"))) {
    if (spec.flows.some((fl) => fl.featureIds.includes(f.id))) continue;
    spec.flows.push({
      id: nextCode("FL", spec.flows.map((x) => x.id)),
      name: f.name,
      kind: "main",
      trigger: `${f.actor || "Usuário"} inicia a ação "${f.name}".`,
      actor: f.actor,
      preconditions: ["Usuário autenticado com permissão para a ação."],
      steps: [
        `${f.actor || "Usuário"} acessa a tela de ${f.name.toLowerCase()}.`,
        ...(f.inputs.length ? [`Informa: ${f.inputs.join(", ")}.`] : ["Informa os dados necessários."]),
        "Sistema valida os dados no servidor.",
        ...(f.processing.length ? f.processing.map((s) => `Sistema ${s.charAt(0).toLowerCase()}${s.slice(1)}`) : ["Sistema processa e persiste a operação."]),
        ...(f.outputs.length ? [`Sistema retorna: ${f.outputs.join(", ")}.`] : ["Sistema exibe confirmação e atualiza a lista."]),
      ],
      alternatives: ["Usuário cancela antes de concluir: nenhum dado é alterado."],
      exceptions: ["Dados inválidos: o sistema destaca os campos com erro e mantém o que foi preenchido.", "Sem permissão: o sistema retorna 403 e exibe mensagem explicativa.", "Falha de rede: o sistema informa e permite tentar novamente sem duplicar a operação."],
      validations: f.rules.length ? f.rules : ["Campos obrigatórios preenchidos.", "Regras de negócio da funcionalidade respeitadas."],
      postconditions: ["Operação registrada e visível para os perfis autorizados."],
      featureIds: [f.id],
      status: "suggested",
    });
    report.added.flows++;
  }
  for (const r of spec.requirements.filter((x) => x.type === "business_rule" && x.status !== "discarded")) {
    if (spec.businessRules.some((b) => sameText(b.title, r.title))) continue;
    spec.businessRules.push({ id: nextCode("RNG", spec.businessRules.map((b) => b.id)), title: r.title, description: r.description, condition: "", action: "", exceptions: "", featureIds: r.featureIds, status: r.status === "approved" ? "approved" : "suggested", source: "system" });
    report.added.businessRules++;
  }
  return { spec, report };
}

const prioRank = { P0: 0, P1: 1, P2: 2, P3: 3 } as const;
const relRank = { mvp: 0, next: 1, future: 2 } as const;

export function proposeRoadmap(input: ProjectSpec): { spec: ProjectSpec; report: GenerationReport } {
  const spec = clone(input);
  const report: GenerationReport = { added: { epics: 0, stories: 0, tasks: 0 }, notes: [] };
  const rm = spec.roadmap;
  const taskIds: string[] = [...rm.epics.flatMap((e) => e.stories.flatMap((s) => s.tasks.map((t) => t.id)))];
  const storyIds: string[] = [...rm.epics.flatMap((e) => e.stories.map((s) => s.id))];
  const newTask = (t: Omit<Task, "id" | "status">): Task => {
    const id = nextCode("T", taskIds);
    taskIds.push(id);
    report.added.tasks++;
    return { id, status: "todo", ...t };
  };
  const newStory = (s: Omit<Story, "id">): Story => {
    const id = nextCode("US", storyIds);
    storyIds.push(id);
    report.added.stories++;
    return { id, ...s };
  };
  const covered = new Set(rm.epics.flatMap((e) => e.stories.flatMap((s) => s.featureIds)));
  let foundation = rm.epics.find((e) => e.name === "Fundação");
  if (!foundation) {
    foundation = { id: nextCode("EP", rm.epics.map((e) => e.id), 2), name: "Fundação", goal: "Preparar repositório, arquitetura base, autenticação, design system e pipeline.", moduleId: "", order: 0, stories: [] };
    const setup = newTask({ title: "Configurar repositório e estrutura de diretórios", description: `Criar a estrutura definida em 04-architecture.md:\n${spec.architecture.directoryStructure || "(ver arquitetura)"}\nConfigurar lint, formatação, TypeScript estrito e scripts de desenvolvimento.`, type: "infra", dependencies: [], subtasks: ["Inicializar projeto", "Configurar lint e formatação", "Configurar variáveis de ambiente com .env.example"], doneCriteria: ["Projeto inicia localmente com um comando", "Lint e typecheck passam"], estimate: "S" });
    const db = newTask({ title: "Configurar banco de dados e migrações", description: "Configurar conexão, ferramenta de migração e a primeira migração com as entidades de 06-data-model.md.", type: "database", dependencies: [setup.id], subtasks: ["Conexão por variável de ambiente", "Migração inicial", "Seed apenas para desenvolvimento"], doneCriteria: ["Migrações aplicam do zero sem erro", "Rollback documentado"], estimate: "M" });
    const auth = newTask({ title: "Implementar autenticação e autorização", description: `${spec.architecture.authentication}\n${spec.architecture.authorization}`.trim(), type: "backend", dependencies: [db.id], subtasks: ["Cadastro/login/logout", "Recuperação de senha", "Middleware de autorização por perfil"], doneCriteria: ["Rotas privadas retornam 401 sem sessão", "Ações proibidas retornam 403", "Testes de integração cobrindo os perfis"], estimate: "M" });
    const ds = newTask({ title: "Implementar design system e layout base", description: "Aplicar design-tokens.json, componentes base e layout de navegação definidos em 07-ux-ui-specification.md.", type: "frontend", dependencies: [setup.id], subtasks: ["Tokens de cor, tipografia e raio", "Componentes base", "Layout com navegação"], doneCriteria: ["Componentes com estados hover, foco, desabilitado e carregamento", "Contraste AA verificado"], estimate: "M" });
    const ci = newTask({ title: "Configurar CI com testes", description: "Pipeline que executa lint, typecheck e testes a cada push.", type: "infra", dependencies: [setup.id], subtasks: [], doneCriteria: ["Pipeline falha quando um teste falha"], estimate: "S" });
    foundation.stories.push(newStory({ asA: "equipe de desenvolvimento", iWant: "uma base técnica configurada", soThat: "as funcionalidades sejam construídas sobre fundações seguras e consistentes", featureIds: [], acceptanceCriteria: ["Projeto roda localmente", "Autenticação funcional", "CI executando testes"], priority: "P0", tasks: [setup, db, auth, ds, ci] }));
    rm.epics.push(foundation);
    report.added.epics++;
  }
  const authTaskId = foundation.stories[0]?.tasks.find((t) => /autentica/i.test(t.title))?.id;
  const dsTaskId = foundation.stories[0]?.tasks.find((t) => /design system/i.test(t.title))?.id;
  const features = spec.features
    .filter((f) => f.status !== "discarded" && !covered.has(f.id))
    .sort((a, b) => relRank[a.release] - relRank[b.release] || prioRank[a.priority] - prioRank[b.priority]);
  const byModule = new Map<string, Feature[]>();
  for (const f of features) {
    const key = f.moduleId || "general";
    byModule.set(key, [...(byModule.get(key) ?? []), f]);
  }
  const featureTaskEnd = new Map<string, string>();
  const modulesOrdered = [...byModule.entries()].sort((a, b) => Math.min(...a[1].map((f) => prioRank[f.priority])) - Math.min(...b[1].map((f) => prioRank[f.priority])));
  for (const [moduleId, feats] of modulesOrdered) {
    const mod = spec.modules.find((m) => m.id === moduleId);
    let epic = rm.epics.find((e) => e.moduleId === moduleId && moduleId !== "");
    if (!epic) {
      epic = { id: nextCode("EP", rm.epics.map((e) => e.id), 2), name: mod?.name ?? "Funcionalidades gerais", goal: mod?.description ?? "Funcionalidades sem módulo definido.", moduleId: moduleId === "general" ? "" : moduleId, order: rm.epics.length, stories: [] };
      rm.epics.push(epic);
      report.added.epics++;
    }
    for (const f of feats) {
      const deps = f.dependencies
        .map((d) => spec.features.find((x) => x.id === d || sameText(x.name, d))?.id)
        .map((id) => (id ? featureTaskEnd.get(id) : undefined))
        .filter((x): x is string => !!x);
      const reqs = f.requirementIds.length ? ` Requisitos: ${f.requirementIds.join(", ")}.` : "";
      const data = newTask({ title: `[${f.id}] Modelagem e migração`, description: `Criar ou ajustar as entidades necessárias para "${f.name}" conforme 06-data-model.md.${reqs}`, type: "database", dependencies: authTaskId ? [authTaskId, ...deps] : deps, subtasks: ["Migração", "Índices e restrições"], doneCriteria: ["Migração aplica e reverte sem erro"], estimate: "S" });
      const api = newTask({ title: `[${f.id}] API e regras de negócio`, description: `Implementar endpoints e serviço de "${f.name}". Objetivo: ${f.goal || f.description}. Regras: ${f.rules.join("; ") || "ver 08-business-rules-and-flows.md"}. Validar entrada no servidor e autorizar por perfil (${f.actor || "definir"}).`, type: "backend", dependencies: [data.id], subtasks: ["Esquema de validação", "Serviço com regras", "Endpoint com autorização", "Testes de integração"], doneCriteria: ["Todos os critérios de aceitação cobertos por testes de integração", "Erros padronizados"], estimate: f.complexity === "L" || f.complexity === "XL" ? "L" : "M" });
      const ui = newTask({ title: `[${f.id}] Interface`, description: `Construir a tela de "${f.name}" conforme 07-ux-ui-specification.md, com estados de carregamento, vazio e erro.`, type: "frontend", dependencies: dsTaskId ? [api.id, dsTaskId] : [api.id], subtasks: ["Tela e componentes", "Estados de carregamento, vazio e erro", "Responsividade"], doneCriteria: ["Nenhum botão sem ação", "Acessível por teclado"], estimate: "M" });
      const test = newTask({ title: `[${f.id}] Testes de aceitação`, description: `Automatizar os critérios de aceitação:\n${f.acceptanceCriteria.map((c) => `- ${c}`).join("\n") || "- Definir critérios antes de implementar"}`, type: "test", dependencies: [ui.id], subtasks: [], doneCriteria: ["Testes ponta a ponta passando"], estimate: "S" });
      featureTaskEnd.set(f.id, test.id);
      epic.stories.push(newStory({ asA: f.actor || "usuário", iWant: f.name.charAt(0).toLowerCase() + f.name.slice(1), soThat: f.goal ? f.goal.charAt(0).toLowerCase() + f.goal.slice(1).replace(/\.$/, "") : "o objetivo do produto seja atendido", featureIds: [f.id], acceptanceCriteria: f.acceptanceCriteria, priority: f.priority, tasks: [data, api, ui, test] }));
    }
  }
  if (!rm.epics.some((e) => e.name === "Qualidade e lançamento")) {
    const last = taskIds[taskIds.length - 1];
    const sec = newTask({ title: "Revisão de segurança", description: "Revisar autenticação, autorização, validação de entrada, segredos, cabeçalhos e dependências.", type: "test", dependencies: last ? [last] : [], subtasks: [], doneCriteria: ["Nenhuma vulnerabilidade crítica aberta"], estimate: "S" });
    const a11y = newTask({ title: "Auditoria de acessibilidade e desempenho", description: "Verificar WCAG 2.2 AA e metas de desempenho nos fluxos principais.", type: "test", dependencies: [sec.id], subtasks: [], doneCriteria: ["Fluxos principais navegáveis por teclado", "Metas de desempenho atingidas"], estimate: "S" });
    const deploy = newTask({ title: "Deploy de produção", description: spec.architecture.deployment || "Publicar conforme a estratégia de implantação.", type: "infra", dependencies: [a11y.id], subtasks: ["Variáveis de ambiente", "Backups", "Monitoramento"], doneCriteria: ["Aplicação acessível em produção com HTTPS", "Monitoramento ativo"], estimate: "S" });
    rm.epics.push({ id: nextCode("EP", rm.epics.map((e) => e.id), 2), name: "Qualidade e lançamento", goal: "Garantir segurança, acessibilidade e publicação.", moduleId: "", order: 999, stories: [newStory({ asA: "responsável pelo produto", iWant: "publicar com segurança", soThat: "os usuários recebam um produto confiável", featureIds: [], acceptanceCriteria: ["Checklist de lançamento concluído"], priority: "P0", tasks: [sec, a11y, deploy] })] });
    report.added.epics++;
  }
  rm.epics.sort((a, b) => a.order - b.order);
  rm.epics.forEach((e, i) => (e.order = e.name === "Qualidade e lançamento" ? 999 : i));
  rm.implementationOrder = topoOrder(rm.epics);
  if (!rm.strategy && spec.profile.kind === "academic") rm.strategy = `Entregas alinhadas ao calendário do TCC${spec.profile.deadline.trim() ? ` (${spec.profile.deadline.trim()})` : ""}: primeiro a fundação e um fluxo completo que já possa ser mostrado ao orientador, depois as funcionalidades P0 do MVP, cada uma de ponta a ponta, e por fim dados de demonstração, ajustes visuais e o roteiro da apresentação à banca. O que não couber no prazo vira trabalhos futuros na monografia.${spec.profile.solo ? " Como uma pessoa desenvolve tudo, o trabalho segue uma tarefa por vez, sem paralelismo." : ""}`;
  if (!rm.strategy) rm.strategy = "Desenvolvimento incremental orientado à especificação: primeiro a fundação, depois as funcionalidades do MVP por ordem de prioridade (P0, P1), cada uma entregue de ponta a ponta (dados, API, interface, testes) antes de iniciar a próxima. Funcionalidades de versões posteriores só começam após a validação do MVP.";
  if (!rm.testStrategy) rm.testStrategy = "Pirâmide de testes: unitários para regras de negócio e validações; integração para cada endpoint (incluindo autorização e isolamento de dados); ponta a ponta com Playwright para os fluxos críticos e critérios de aceitação. Nenhuma tarefa é concluída sem testes passando.";
  if (!rm.definitionOfDone.length) rm.definitionOfDone = ["Critérios de aceitação atendidos e cobertos por testes", "Lint, typecheck e testes passando no CI", "Estados de carregamento, vazio e erro implementados", "Sem botões ou links sem ação", "Documentação atualizada quando houver mudança de comportamento", "Revisão de código aprovada"];
  return { spec, report };
}

export function topoOrder(epics: Epic[]): string[] {
  const tasks = epics.flatMap((e) => e.stories.flatMap((s) => s.tasks));
  const byId = new Map(tasks.map((t) => [t.id, t]));
  const visited = new Set<string>();
  const out: string[] = [];
  const visit = (id: string, stack: Set<string>) => {
    if (visited.has(id) || stack.has(id)) return;
    stack.add(id);
    for (const d of byId.get(id)?.dependencies ?? []) if (byId.has(d)) visit(d, stack);
    stack.delete(id);
    visited.add(id);
    out.push(id);
  };
  for (const t of tasks) visit(t.id, new Set());
  return out;
}

export function findDependencyCycles(epics: Epic[]): string[][] {
  const tasks = epics.flatMap((e) => e.stories.flatMap((s) => s.tasks));
  const byId = new Map(tasks.map((t) => [t.id, t]));
  const cycles: string[][] = [];
  const state = new Map<string, 1 | 2>();
  const path: string[] = [];
  const dfs = (id: string) => {
    state.set(id, 1);
    path.push(id);
    for (const d of byId.get(id)?.dependencies ?? []) {
      if (!byId.has(d)) continue;
      if (state.get(d) === 1) cycles.push([...path.slice(path.indexOf(d)), d]);
      else if (!state.has(d)) dfs(d);
    }
    path.pop();
    state.set(id, 2);
  };
  for (const t of tasks) if (!state.has(t.id)) dfs(t.id);
  return cycles;
}

export { capitalize };
