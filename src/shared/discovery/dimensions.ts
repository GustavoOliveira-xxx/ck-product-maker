import type { ProjectSpec, Vision } from "../schema";
import type { Signals } from "./lexicon";

export interface DimensionContext {
  spec: ProjectSpec;
  signals: Signals;
  templateId: string;
  answers: Record<string, string[]>;
}

export interface QuestionOut {
  text: string;
  context: string;
  options: string[];
}

export interface Dimension {
  id: string;
  label: string;
  group: "conception" | "users" | "scope" | "platform" | "data" | "business" | "quality" | "identity";
  weight: number;
  required: boolean;
  visionField?: keyof Vision;
  applies?: (ctx: DimensionContext) => boolean;
  ask: (ctx: DimensionContext) => QuestionOut;
}

const list = (items: string[]) => {
  if (items.length <= 1) return items.join("");
  return `${items.slice(0, -1).join(", ")} e ${items[items.length - 1]}`;
};

const plurals: Record<string, string> = { Escola: "escolas", Empresa: "empresas", "Clínica": "clínicas", Loja: "lojas", Academia: "academias", "Condomínio": "condomínios", "Organização": "organizações", Restaurante: "restaurantes", "Escritório": "escritórios" };

const orgName = (ctx: DimensionContext) => (ctx.signals.organizations[0] ?? "organização").toLowerCase();

const orgPlural = (name: string) => plurals[name] ?? `${name.toLowerCase()}s`;

const hasTemplate = (ctx: DimensionContext, ...ids: string[]) => ids.includes(ctx.templateId);

export const dimensions: Dimension[] = [
  {
    id: "idea",
    label: "Ideia original",
    group: "conception",
    weight: 3,
    required: true,
    visionField: "solution",
    ask: () => ({
      text: "Descreva a ideia do produto com suas palavras. Pode ser incompleta: o que você imagina que ele faz?",
      context: "A ideia original é o ponto de partida. Todas as perguntas seguintes serão derivadas do que você escrever aqui.",
      options: [],
    }),
  },
  {
    id: "problem",
    label: "Problema",
    group: "conception",
    weight: 3,
    required: true,
    visionField: "problem",
    ask: (ctx) => ({
      text: ctx.signals.organizations.length
        ? `Qual problema concreto ${list(ctx.signals.organizations.map(orgPlural))} enfrentam hoje que este produto vai resolver? Como isso é feito atualmente?`
        : "Qual problema concreto este produto resolve? Como as pessoas lidam com esse problema hoje?",
      context: "Entender a situação atual evita construir funcionalidades que não atacam a dor real e ajuda a definir indicadores de sucesso.",
      options: [],
    }),
  },
  {
    id: "audience",
    label: "Público-alvo",
    group: "users",
    weight: 3,
    required: true,
    visionField: "audience",
    ask: (ctx) => {
      if (ctx.signals.organizations.length) {
        return {
          text: `Você mencionou ${list(ctx.signals.organizations.map(orgPlural))}. O produto será oferecido para instituições (que contratam e administram) ou diretamente para pessoas? Qual o porte típico desse público?`,
          context: "Saber quem contrata e quem usa define cadastro, cobrança, isolamento de dados e suporte.",
          options: ["Instituições contratam e seus membros usam", "Pessoas usam diretamente", "Os dois públicos"],
        };
      }
      return {
        text: "Quem é o público principal? Você pretende atender pessoas físicas, empresas ou os dois públicos?",
        context: "O público define linguagem, modelo de cadastro, cobrança e prioridades de experiência.",
        options: ["Pessoas físicas", "Pequenas empresas", "Médias e grandes empresas", "Os dois públicos"],
      };
    },
  },
  {
    id: "tenancy",
    label: "Isolamento entre organizações",
    group: "data",
    weight: 3,
    required: true,
    applies: (ctx) => ctx.signals.flags.b2b || ctx.signals.flags.multiTenant || ctx.signals.organizations.length > 0 || hasTemplate(ctx, "saas", "erp", "crm"),
    ask: (ctx) => ({
      text: `Nesse caso, precisamos definir como será a separação dos dados. Cada ${orgName(ctx)} terá seu próprio ambiente, com seus próprios usuários e dados isolados das demais?`,
      context: "Essa decisão impacta toda a modelagem (multi-tenant), as regras de acesso, o onboarding e os custos de infraestrutura.",
      options: [`Sim, cada ${orgName(ctx)} com ambiente isolado`, "Não, é um ambiente único compartilhado", "Ainda não sei"],
    }),
  },
  {
    id: "multi_unit",
    label: "Unidades e filiais",
    group: "data",
    weight: 1,
    required: false,
    applies: (ctx) => ctx.signals.flags.multiUnit || (ctx.signals.organizations.length > 0 && (ctx.answers.tenancy ?? []).length > 0),
    ask: (ctx) => ({
      text: `Uma mesma ${orgName(ctx)} pode ter várias unidades ou filiais? Os dados e usuários são compartilhados entre unidades ou separados por unidade?`,
      context: "Unidades criam um segundo nível de hierarquia e afetam permissões, relatórios e filtros.",
      options: ["Não, apenas uma unidade", "Sim, com dados compartilhados", "Sim, com dados separados por unidade"],
    }),
  },
  {
    id: "roles",
    label: "Perfis de usuário",
    group: "users",
    weight: 3,
    required: true,
    ask: (ctx) => {
      const roles = ctx.signals.roles;
      if (roles.length) {
        return {
          text: `Identifiquei os perfis ${list(roles)}. Existem outros perfis? O que cada um pode fazer e o que não pode?`,
          context: "Perfis e permissões serão transformados em regras de autorização e em requisitos rastreáveis.",
          options: ["Esses perfis estão corretos", "Há um administrador geral da plataforma", "Há perfis adicionais"],
        };
      }
      return {
        text: "Quais tipos de usuário vão utilizar o sistema? Por exemplo: administrador, gestor, operador, cliente final.",
        context: "Cada perfil terá permissões, jornadas e telas próprias.",
        options: [],
      };
    },
  },
  {
    id: "guardians",
    label: "Responsáveis e consentimento",
    group: "users",
    weight: 2,
    required: true,
    applies: (ctx) => ctx.signals.flags.minors || hasTemplate(ctx, "education"),
    ask: (ctx) => ({
      text: ctx.signals.flags.minors
        ? "Como o produto envolve menores de idade, os responsáveis também terão acesso? Eles acompanham, autorizam ou apenas recebem avisos?"
        : "Qual a faixa etária dos alunos? Os responsáveis também terão acesso ao acompanhamento?",
      context: "Dados de crianças e adolescentes exigem consentimento específico de um responsável (LGPD, art. 14) e cuidados extras de privacidade.",
      options: ["Responsáveis acompanham tudo", "Responsáveis apenas recebem avisos", "Não haverá acesso de responsáveis", "Os usuários são adultos"],
    }),
  },
  {
    id: "education_flow",
    label: "Fluxo pedagógico",
    group: "scope",
    weight: 2,
    required: true,
    applies: (ctx) => hasTemplate(ctx, "education") || ctx.signals.organizations.includes("Escola"),
    ask: () => ({
      text: "Como funciona a entrega das atividades? O aluno envia arquivos, responde questionários ou apenas marca como concluída? Existe correção e nota?",
      context: "O fluxo de entrega e avaliação define entidades (atividade, entrega, avaliação), estados e notificações.",
      options: ["Envio de arquivos com correção", "Questionários com correção automática", "Apenas marcar como concluída", "Combinação dos formatos"],
    }),
  },
  {
    id: "core_features",
    label: "Funcionalidades essenciais",
    group: "scope",
    weight: 3,
    required: true,
    ask: (ctx) => {
      const roles = ctx.signals.roles;
      return {
        text: roles.length
          ? `Quais são as ações mais importantes que ${list(roles)} precisam realizar no produto? Liste de 3 a 7 ações por perfil, se possível.`
          : "Quais são as 3 a 7 ações mais importantes que o usuário precisa realizar no produto?",
        context: "Essas ações serão convertidas em requisitos funcionais (RF) e funcionalidades priorizadas.",
        options: [],
      };
    },
  },
  {
    id: "goal",
    label: "Objetivo e sucesso",
    group: "conception",
    weight: 2,
    required: true,
    visionField: "mainGoal",
    ask: () => ({
      text: "Qual é o principal objetivo do produto e como você vai saber que ele deu certo? Pense em um indicador mensurável.",
      context: "Objetivos mensuráveis orientam a priorização do MVP e os critérios de validação.",
      options: [],
    }),
  },
  {
    id: "platform",
    label: "Plataformas",
    group: "platform",
    weight: 3,
    required: true,
    ask: (ctx) => {
      const p = ctx.signals.platforms;
      if (p.includes("Mobile")) {
        return {
          text: "Você mencionou um aplicativo. Ele precisa ser publicado nas lojas (Android e iOS) ou pode ser um app web instalável (PWA)? Haverá também um painel web para administração?",
          context: "A escolha muda a stack, o custo de publicação, o acesso a recursos do aparelho e o prazo.",
          options: ["App nativo nas lojas + painel web", "PWA instalável + painel web", "Somente app", "Ainda não sei"],
        };
      }
      if (p.length) {
        return {
          text: `Você mencionou ${list(p)}. Confirma essas plataformas? Precisa funcionar bem em celulares também?`,
          context: "As plataformas definem a arquitetura de frontend e os requisitos de responsividade.",
          options: ["Confirmo", "Web responsiva para todos os dispositivos", "Também precisa de app mobile"],
        };
      }
      return {
        text: "Em quais plataformas o produto será utilizado: web, aplicativo mobile, desktop ou uma API?",
        context: "As plataformas definem a arquitetura de frontend e os requisitos de responsividade.",
        options: ["Web responsiva", "App mobile", "Web + app mobile", "API para integrações"],
      };
    },
  },
  {
    id: "offline",
    label: "Uso sem conexão",
    group: "platform",
    weight: 1,
    required: false,
    applies: (ctx) => ctx.signals.platforms.includes("Mobile") || ctx.signals.flags.offline || hasTemplate(ctx, "mobile"),
    ask: () => ({
      text: "O aplicativo precisa funcionar sem internet em algum momento? Se sim, quais ações devem ficar disponíveis offline?",
      context: "Uso offline exige armazenamento local, sincronização e resolução de conflitos, o que aumenta bastante a complexidade.",
      options: ["Não, sempre conectado", "Somente consulta offline", "Cadastro offline com sincronização"],
    }),
  },
  {
    id: "auth",
    label: "Acesso e autenticação",
    group: "quality",
    weight: 2,
    required: true,
    ask: (ctx) => ({
      text: ctx.signals.flags.b2b
        ? "Como os usuários entram no sistema? Eles se cadastram sozinhos ou são convidados por um administrador da organização? Precisa de login social ou SSO corporativo?"
        : "Como os usuários vão acessar o produto? Cadastro com e-mail e senha, login social, link mágico ou acesso sem login?",
      context: "O modelo de acesso define fluxos de convite, recuperação de senha, segurança e onboarding.",
      options: ctx.signals.flags.b2b
        ? ["Convite pelo administrador", "Cadastro livre com aprovação", "SSO corporativo", "E-mail e senha"]
        : ["E-mail e senha", "Login social (Google/Apple)", "Link mágico por e-mail", "Sem login"],
    }),
  },
  {
    id: "business_model",
    label: "Modelo de negócio",
    group: "business",
    weight: 2,
    required: false,
    visionField: "businessModel",
    applies: (ctx) => !ctx.signals.flags.academic,
    ask: (ctx) => ({
      text: ctx.signals.flags.subscription
        ? "Você mencionou assinatura ou licenciamento. Como será a cobrança: por organização, por usuário ou por plano com limites? Haverá período de teste?"
        : "Como o produto vai gerar valor financeiro? Será vendido por assinatura, licenciamento, venda única, comissão, ou é de uso interno/gratuito?",
      context: "O modelo de negócio pode exigir planos, limites de uso, cobrança recorrente e controle de inadimplência.",
      options: ctx.signals.flags.subscription
        ? ["Por organização", "Por usuário ativo", "Planos com limites", "Ainda não definido"]
        : ["Assinatura mensal", "Licenciamento por instituição", "Uso interno", "Gratuito"],
    }),
  },
  {
    id: "payments",
    label: "Pagamentos",
    group: "business",
    weight: 2,
    required: true,
    applies: (ctx) => ctx.signals.flags.payments || hasTemplate(ctx, "finance", "services"),
    ask: (ctx) => ctx.signals.flags.academic ? ({
      text: "Num TCC o pagamento costuma ser só demonstrado. Prefere simular o pagamento, usar o modo de teste (sandbox) de um gateway ou deixar pagamentos fora do escopo?",
      context: "No modo de teste nenhuma cobrança é real e não há custo. Simular é o caminho mais simples para a apresentação à banca.",
      options: ["Simular o pagamento", "Modo de teste (sandbox) de um gateway", "Fora do escopo"],
    }) : ({
      text: "Haverá pagamentos dentro do produto? Quais meios (Pix, cartão, boleto) e quem processa: um gateway de pagamento ou o próprio negócio?",
      context: "Pagamentos exigem integração com gateway, conciliação, estornos e cuidados de segurança. Nunca armazenamos dados de cartão diretamente.",
      options: ["Pix e cartão via gateway", "Somente registro manual de pagamentos", "Não haverá pagamentos"],
    }),
  },
  {
    id: "finance_rules",
    label: "Regras financeiras",
    group: "data",
    weight: 2,
    required: true,
    applies: (ctx) => hasTemplate(ctx, "finance"),
    ask: () => ({
      text: "Quais operações financeiras o sistema controla (contas a pagar e receber, fluxo de caixa, conciliação, categorias)? Precisa de múltiplas moedas ou contas bancárias?",
      context: "Regras financeiras exigem precisão decimal, trilha de auditoria e definição clara de fechamento de períodos.",
      options: ["Contas a pagar e receber", "Fluxo de caixa e categorias", "Conciliação bancária", "Todas as anteriores"],
    }),
  },
  {
    id: "crm_pipeline",
    label: "Funil comercial",
    group: "scope",
    weight: 2,
    required: true,
    applies: (ctx) => hasTemplate(ctx, "crm"),
    ask: () => ({
      text: "Como é o funil de vendas? Quais são as etapas de uma oportunidade e o que faz um negócio avançar de etapa?",
      context: "As etapas do funil viram uma máquina de estados com regras de transição e indicadores de conversão.",
      options: ["Lead, qualificação, proposta, negociação, fechamento", "Funil configurável por empresa", "Ainda não definido"],
    }),
  },
  {
    id: "erp_modules",
    label: "Módulos de gestão",
    group: "scope",
    weight: 2,
    required: true,
    applies: (ctx) => hasTemplate(ctx, "erp"),
    ask: () => ({
      text: "Quais áreas do negócio o ERP precisa cobrir na primeira versão: compras, estoque, vendas, financeiro, fiscal, RH?",
      context: "ERPs crescem rápido. Delimitar os módulos iniciais é a decisão mais importante para o MVP.",
      options: ["Vendas e estoque", "Financeiro", "Compras", "Fiscal", "RH"],
    }),
  },
  {
    id: "scheduling",
    label: "Agenda e reservas",
    group: "scope",
    weight: 2,
    required: true,
    applies: (ctx) => ctx.signals.flags.scheduling || hasTemplate(ctx, "services"),
    ask: () => ({
      text: "Como funcionam os agendamentos? O cliente escolhe horário sozinho ou alguém confirma? Há regras de cancelamento, remarcação e encaixe?",
      context: "Agendamento envolve disponibilidade, conflitos de horário, fusos e políticas de cancelamento.",
      options: ["Cliente agenda sozinho", "Agendamento com confirmação", "Somente agenda interna"],
    }),
  },
  {
    id: "api_consumers",
    label: "Consumidores da API",
    group: "platform",
    weight: 2,
    required: true,
    applies: (ctx) => ctx.signals.platforms.includes("API") || ctx.signals.flags.publicApi || hasTemplate(ctx, "api"),
    ask: () => ({
      text: "Quem vai consumir a API: aplicações próprias, parceiros ou desenvolvedores externos? Como eles se autenticam e quais limites de uso são necessários?",
      context: "APIs públicas exigem versionamento, documentação, chaves de acesso, limites de requisição e política de compatibilidade.",
      options: ["Somente aplicações próprias", "Parceiros com chave de API", "API pública para desenvolvedores"],
    }),
  },
  {
    id: "integrations",
    label: "Integrações",
    group: "platform",
    weight: 2,
    required: true,
    ask: (ctx) => ({
      text: ctx.signals.integrations.length
        ? `Você mencionou ${list(ctx.signals.integrations)}. Existem outras integrações necessárias? Alguma delas é obrigatória para o MVP?`
        : "O produto precisa se integrar com outros sistemas ou serviços? Por exemplo: pagamentos, e-mail, WhatsApp, ERP, calendários.",
      context: "Integrações têm custos, limites e dependências externas que precisam estar no planejamento.",
      options: ctx.signals.integrations.length ? ["Apenas essas", "Há outras integrações"] : ["Nenhuma integração no MVP", "E-mail transacional", "WhatsApp", "Pagamentos"],
    }),
  },
  {
    id: "notifications",
    label: "Notificações",
    group: "scope",
    weight: 1,
    required: false,
    applies: (ctx) => ctx.signals.flags.notifications || ctx.signals.roles.length > 1,
    ask: (ctx) => ({
      text: `Quem precisa ser avisado e quando? Por exemplo: ${ctx.signals.roles.slice(0, 2).join(" e ") || "usuários"} recebendo avisos de novos itens, prazos ou mudanças de status. Por qual canal: no app, e-mail, push ou WhatsApp?`,
      context: "Notificações definem eventos do sistema, preferências do usuário e integrações de envio.",
      options: ["Somente dentro do app", "E-mail", "Push no celular", "WhatsApp"],
    }),
  },
  {
    id: "files",
    label: "Arquivos e mídia",
    group: "data",
    weight: 1,
    required: false,
    applies: (ctx) => ctx.signals.flags.files,
    ask: () => ({
      text: "Quais tipos de arquivo os usuários vão enviar (imagens, PDFs, vídeos)? Há limite de tamanho e por quanto tempo os arquivos devem ser mantidos?",
      context: "Arquivos exigem armazenamento dedicado, validação de tipo, limites de tamanho e política de retenção.",
      options: ["Imagens e PDFs até 10 MB", "Inclui vídeos", "Retenção indefinida", "Excluir após um período"],
    }),
  },
  {
    id: "approvals",
    label: "Aprovações",
    group: "scope",
    weight: 1,
    required: false,
    applies: (ctx) => ctx.signals.flags.approvals,
    ask: () => ({
      text: "Você mencionou aprovação. O que precisa ser aprovado, por quem, e o que acontece quando algo é recusado?",
      context: "Fluxos de aprovação viram estados, permissões e histórico auditável.",
      options: [],
    }),
  },
  {
    id: "realtime",
    label: "Tempo real",
    group: "platform",
    weight: 1,
    required: false,
    applies: (ctx) => ctx.signals.flags.realtime || ctx.signals.flags.chat,
    ask: () => ({
      text: "Quais informações precisam aparecer em tempo real (sem recarregar)? Haverá chat entre usuários? Precisa guardar o histórico das mensagens?",
      context: "Tempo real exige conexões persistentes (WebSocket ou SSE) e influencia hospedagem e custos.",
      options: ["Chat com histórico", "Somente atualizações de status", "Não é necessário tempo real"],
    }),
  },
  {
    id: "ai_features",
    label: "Recursos de IA",
    group: "scope",
    weight: 1,
    required: false,
    applies: (ctx) => ctx.signals.flags.ai,
    ask: () => ({
      text: "Quais tarefas a inteligência artificial deve executar no produto? O que acontece quando a IA erra ou está indisponível? Existe limite de custo por uso?",
      context: "Recursos de IA precisam de fallback, revisão humana quando o impacto é alto, controle de custos e proteção de dados enviados ao provedor.",
      options: [],
    }),
  },
  {
    id: "reports",
    label: "Relatórios e indicadores",
    group: "scope",
    weight: 1,
    required: false,
    applies: (ctx) => ctx.signals.flags.reports || ctx.signals.roles.some((r) => ["Gestor", "Diretor", "Coordenador", "Administrador"].includes(r)),
    ask: () => ({
      text: "Quais indicadores ou relatórios os gestores precisam acompanhar? Precisam exportar dados (PDF, planilha)?",
      context: "Relatórios definem agregações, filtros, permissões de visualização e desempenho de consultas.",
      options: ["Painel com indicadores principais", "Relatórios exportáveis", "Acompanhamento de desempenho individual"],
    }),
  },
  {
    id: "data_privacy",
    label: "Dados e privacidade",
    group: "quality",
    weight: 2,
    required: true,
    ask: (ctx) => ({
      text: ctx.signals.flags.health
        ? "O produto vai armazenar dados de saúde, que são dados sensíveis pela LGPD. Quem pode ver essas informações e por quanto tempo devem ser mantidas?"
        : ctx.signals.flags.minors
          ? "Quais dados pessoais dos menores serão armazenados? Quem pode visualizá-los?"
          : "Quais dados pessoais o produto vai armazenar (nome, e-mail, CPF, endereço)? Algum dado é sensível ou sigiloso?",
      context: "Dados pessoais exigem base legal, consentimento quando necessário, controle de acesso e direito de exclusão (LGPD).",
      options: ["Apenas nome e e-mail", "Inclui CPF e endereço", "Inclui dados sensíveis", "Não armazena dados pessoais"],
    }),
  },
  {
    id: "differentiators",
    label: "Diferenciais",
    group: "business",
    weight: 1,
    required: false,
    visionField: "differentiators",
    ask: () => ({
      text: "O que torna este produto diferente das alternativas existentes? Existe algum concorrente ou referência que você conhece?",
      context: "Os diferenciais orientam o que merece mais investimento de experiência e engenharia.",
      options: [],
    }),
  },
  {
    id: "scale",
    label: "Escala esperada",
    group: "quality",
    weight: 1,
    required: true,
    ask: (ctx) => ctx.signals.flags.academic ? ({
      text: "Quantas pessoas vão usar o sistema nos testes e na apresentação? Haverá uso real depois da banca, por exemplo numa instituição parceira?",
      context: "Num TCC a escala é de demonstração. Isso mantém tudo dentro dos planos gratuitos e evita cache, filas e réplicas desnecessários.",
      options: ["Só a banca e colegas (até 30)", "Uma turma ou setor (até 200)", "Uso real numa instituição parceira", "Ainda não sei"],
    }) : ({
      text: ctx.signals.flags.b2b
        ? `Quantas ${orgPlural(ctx.signals.organizations[0] ?? "Organização")} e quantos usuários você espera no primeiro ano? Qual o pico de uso simultâneo?`
        : "Quantos usuários você espera no primeiro ano e qual o pico de uso simultâneo?",
      context: "A escala esperada evita superdimensionar a arquitetura no início e define metas de desempenho.",
      options: ["Até 100 usuários", "Até 5 mil usuários", "Dezenas de milhares", "Ainda não sei"],
    }),
  },
  {
    id: "accessibility",
    label: "Acessibilidade",
    group: "quality",
    weight: 1,
    required: true,
    ask: (ctx) => ({
      text: ctx.signals.flags.minors
        ? "Há necessidades de acessibilidade específicas para o público (leitura simplificada, leitores de tela, alto contraste)?"
        : "Qual nível de acessibilidade é esperado? Recomendamos WCAG 2.2 nível AA como base. Há necessidades específicas do público?",
      context: "Acessibilidade influencia componentes, contraste de cores, navegação por teclado e textos alternativos.",
      options: ["WCAG 2.2 AA", "Necessidades específicas", "Sem requisito formal"],
    }),
  },
  {
    id: "constraints",
    label: "Prazos e restrições",
    group: "business",
    weight: 1,
    required: true,
    ask: (ctx) => ctx.signals.flags.academic ? ({
      text: "Qual o prazo de entrega e a data da banca? Você faz sozinho ou em grupo? O orientador ou o curso exigem alguma tecnologia, metodologia ou artefato (diagramas UML, casos de uso, artigo)?",
      context: "Prazo, equipe e exigências do curso delimitam o MVP e os documentos que precisam sair junto com o sistema.",
      options: ["Entrega em um semestre", "Faço sozinho", "Em grupo", "Orientador exige diagramas UML"],
    }) : ({
      text: "Existem restrições de prazo, orçamento ou equipe? Há alguma regra legal, contratual ou técnica que o produto precisa respeitar?",
      context: "Restrições delimitam o MVP e algumas decisões de arquitetura.",
      options: ["Prazo curto para o MVP", "Orçamento de infraestrutura limitado", "Sem restrições relevantes"],
    }),
  },
  {
    id: "tech_preferences",
    label: "Preferências técnicas",
    group: "platform",
    weight: 1,
    required: false,
    ask: (ctx) => ctx.signals.flags.lowBudget ? ({
      text: "Existem tecnologias obrigatórias ou que você já domina (aprendidas no curso, por exemplo)? A recomendação usa só ferramentas e hospedagens gratuitas, sem cartão de crédito.",
      context: "Tecnologias obrigatórias são respeitadas. As demais são escolhidas entre opções gratuitas e de código aberto.",
      options: ["Sem preferência, só ferramentas gratuitas", "Tecnologias que aprendi no curso", "PostgreSQL", "Hospedagem gratuita"],
    }) : ({
      text: "Existem tecnologias obrigatórias ou preferidas (linguagem, framework, banco de dados, hospedagem)? Se não houver, o Product Maker recomendará uma stack de acordo com as necessidades.",
      context: "Tecnologias obrigatórias são respeitadas na arquitetura. As demais serão recomendadas com justificativa.",
      options: ["Sem preferência, recomende", "TypeScript em todo o projeto", "PostgreSQL", "Hospedagem com plano gratuito"],
    }),
  },
  {
    id: "mvp_scope",
    label: "Recorte do MVP",
    group: "scope",
    weight: 2,
    required: true,
    ask: () => ({
      text: "Pensando na primeira versão: o que é indispensável para o produto já ser útil e o que pode ficar para depois?",
      context: "Separar MVP, versão posterior e futuro evita que a primeira entrega cresça sem controle.",
      options: [],
    }),
  },
  {
    id: "identity_direction",
    label: "Direção visual",
    group: "identity",
    weight: 1,
    required: false,
    ask: () => ({
      text: "O produto já possui identidade visual (logo, cores, personagens)? Se não, qual sensação a marca deve transmitir?",
      context: "A identidade será definida no Visual Identity Studio. Esta resposta orienta a proposta inicial.",
      options: ["Já tenho identidade própria", "Usar a identidade CK como base", "Quero que o sistema proponha uma identidade"],
    }),
  },
];

export const dimensionById = new Map(dimensions.map((d) => [d.id, d]));

export function applicableDimensions(ctx: DimensionContext): Dimension[] {
  return dimensions.filter((d) => !d.applies || d.applies(ctx));
}
