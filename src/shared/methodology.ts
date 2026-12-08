import type { ProjectPhase } from "./schema";

export interface PhaseDefinition {
  id: ProjectPhase;
  number: number;
  title: string;
  goal: string;
  deliverables: string[];
  section: string;
  agent: AgentRole;
}

export type AgentRole =
  | "product_analyst"
  | "software_architect"
  | "ux_specialist"
  | "brand_designer"
  | "qa_analyst"
  | "technical_writer";

export const FRAMEWORK_NAME = "CK Product Engineering Framework";

export const phases: PhaseDefinition[] = [
  { id: "conception", number: 1, title: "Concepção", goal: "Entender a ideia original, o problema e o resultado esperado.", deliverables: ["01-project-vision.md"], section: "overview", agent: "product_analyst" },
  { id: "discovery", number: 2, title: "Descoberta e requisitos", goal: "Transformar a ideia em requisitos claros, rastreáveis e validados.", deliverables: ["02-requirements.md"], section: "requirements", agent: "product_analyst" },
  { id: "scope", number: 3, title: "Escopo e funcionalidades", goal: "Organizar o produto em módulos e funcionalidades priorizadas.", deliverables: ["03-product-scope.md"], section: "features", agent: "product_analyst" },
  { id: "architecture", number: 4, title: "Arquitetura", goal: "Propor uma solução técnica coerente com as necessidades reais.", deliverables: ["04-architecture.md", "05-technology-stack.md"], section: "architecture", agent: "software_architect" },
  { id: "modeling", number: 5, title: "Modelagem", goal: "Definir entidades, relacionamentos e regras de integridade.", deliverables: ["06-data-model.md"], section: "data-model", agent: "software_architect" },
  { id: "ux", number: 6, title: "Experiência e interface", goal: "Especificar navegação, telas, estados e comportamentos.", deliverables: ["07-ux-ui-specification.md"], section: "ux", agent: "ux_specialist" },
  { id: "rules", number: 7, title: "Regras e fluxos", goal: "Documentar fluxos, exceções, validações e transições de estado.", deliverables: ["08-business-rules-and-flows.md"], section: "flows", agent: "product_analyst" },
  { id: "planning", number: 8, title: "Planejamento de desenvolvimento", goal: "Transformar a especificação em tarefas executáveis por agentes.", deliverables: ["09-development-roadmap.md"], section: "roadmap", agent: "technical_writer" },
  { id: "validation", number: 9, title: "Validação", goal: "Auditar a especificação e eliminar pendências críticas.", deliverables: ["10-validation-report.md"], section: "validation", agent: "qa_analyst" },
  { id: "delivery", number: 10, title: "Pacote final para IA", goal: "Consolidar a documentação em um pacote pronto para agentes.", deliverables: ["CLAUDE.md", "AGENTS.md", "IMPLEMENTATION_GUIDE.md", "TASKS.md"], section: "delivery", agent: "technical_writer" },
];

export const agentRoles: Record<AgentRole, { title: string; focus: string[] }> = {
  product_analyst: { title: "Product Analyst", focus: ["Descoberta", "Requisitos", "Lacunas", "Escopo"] },
  software_architect: { title: "Software Architect", focus: ["Arquitetura", "Tecnologias", "Banco de dados", "Integrações"] },
  ux_specialist: { title: "UX/UI Specialist", focus: ["Experiência", "Telas", "Componentes", "Interações"] },
  brand_designer: { title: "Brand Designer", focus: ["Identidade visual", "Personagens", "Direção artística", "Briefings"] },
  qa_analyst: { title: "QA Analyst", focus: ["Validação", "Contradições", "Critérios de aceitação", "Testes"] },
  technical_writer: { title: "Technical Writer", focus: ["Documentação", "Consolidação", "Prompts", "Pacotes finais"] },
};

export interface DocumentDefinition {
  key: string;
  path: string;
  title: string;
  group: "project" | "identity" | "ai-agents" | "root";
  phase?: ProjectPhase;
  description: string;
}

export const documents: DocumentDefinition[] = [
  { key: "vision", path: "project/01-project-vision.md", title: "Visão do projeto", group: "project", phase: "conception", description: "Problema, solução, público, objetivos e modelo de negócio." },
  { key: "requirements", path: "project/02-requirements.md", title: "Requisitos", group: "project", phase: "discovery", description: "Requisitos funcionais, não funcionais, regras, perfis e jornadas." },
  { key: "scope", path: "project/03-product-scope.md", title: "Escopo do produto", group: "project", phase: "scope", description: "Módulos, funcionalidades, prioridades e recortes de entrega." },
  { key: "architecture", path: "project/04-architecture.md", title: "Arquitetura", group: "project", phase: "architecture", description: "Arquitetura recomendada e decisões técnicas." },
  { key: "stack", path: "project/05-technology-stack.md", title: "Stack tecnológica", group: "project", phase: "architecture", description: "Tecnologias por camada com justificativas." },
  { key: "data-model", path: "project/06-data-model.md", title: "Modelo de dados", group: "project", phase: "modeling", description: "Entidades, atributos, relacionamentos e diagrama ER." },
  { key: "ux", path: "project/07-ux-ui-specification.md", title: "Especificação UX/UI", group: "project", phase: "ux", description: "Navegação, telas, estados, interações e acessibilidade." },
  { key: "flows", path: "project/08-business-rules-and-flows.md", title: "Regras e fluxos", group: "project", phase: "rules", description: "Regras de negócio, fluxos, exceções e máquinas de estado." },
  { key: "roadmap", path: "project/09-development-roadmap.md", title: "Roadmap de desenvolvimento", group: "project", phase: "planning", description: "Épicos, histórias, tarefas e ordem de implementação." },
  { key: "validation", path: "project/10-validation-report.md", title: "Relatório de validação", group: "project", phase: "validation", description: "Auditoria de qualidade e pendências." },
  { key: "identity-brief", path: "identity/VISUAL_IDENTITY_BRIEF.md", title: "Briefing de identidade visual", group: "identity", description: "Briefing completo para IA de design." },
  { key: "identity-prompt", path: "identity/VISUAL_DESIGN_AI_PROMPT.md", title: "Prompt para IA de design", group: "identity", description: "Prompt pronto para ferramentas de design e geração de imagens." },
  { key: "design-tokens", path: "identity/design-tokens.json", title: "Design tokens", group: "identity", description: "Tokens de cor, tipografia, raio e sombra." },
  { key: "claude", path: "ai-agents/CLAUDE.md", title: "CLAUDE.md", group: "ai-agents", description: "Instruções objetivas para o Claude Code." },
  { key: "agents", path: "ai-agents/AGENTS.md", title: "AGENTS.md", group: "ai-agents", description: "Instruções para Codex e agentes genéricos." },
  { key: "implementation", path: "ai-agents/IMPLEMENTATION_GUIDE.md", title: "Guia de implementação", group: "ai-agents", description: "Sequência de implementação e convenções." },
  { key: "tasks", path: "ai-agents/TASKS.md", title: "TASKS.md", group: "ai-agents", description: "Lista de tarefas executáveis com dependências." },
  { key: "dev-prompt", path: "ai-agents/DEVELOPMENT_PROMPT.md", title: "Prompt de desenvolvimento", group: "ai-agents", description: "Prompt completo para iniciar a implementação com um agente." },
  { key: "readme", path: "README.md", title: "README", group: "root", description: "Mapa do pacote e ordem de leitura." },
];

export const statusLabels = {
  knowledge: { confirmed: "Confirmado", suggested: "Sugerido pela IA", pending: "Pendente", discarded: "Descartado", needs_validation: "Exige validação" },
  item: { draft: "Rascunho", suggested: "Sugerido", needs_validation: "Exige validação", approved: "Aprovado", discarded: "Descartado" },
  decision: { proposed: "Proposta", approved: "Aprovada", rejected: "Rejeitada", superseded: "Substituída" },
  project: { discovery: "Em descoberta", specifying: "Em especificação", awaiting_validation: "Aguardando validação", completed: "Concluído", archived: "Arquivado" },
  priority: { P0: "P0 Indispensável", P1: "P1 Importante", P2: "P2 Complementar", P3: "P3 Futuro" },
  release: { mvp: "MVP", next: "Versão posterior", future: "Futuro" },
  requirementType: { functional: "Funcional", non_functional: "Não funcional", business_rule: "Regra de negócio", security: "Segurança", accessibility: "Acessibilidade", integration: "Integração", constraint: "Restrição" },
  severity: { critical: "Crítica", high: "Alta", medium: "Média", low: "Baixa" },
  source: { user: "Usuário", ai: "IA", template: "Template", system: "Sistema" },
} as const;

export const requirementPrefixes: Record<string, string> = {
  functional: "RF",
  non_functional: "RNF",
  business_rule: "RN",
  security: "RS",
  accessibility: "RA",
  integration: "RI",
  constraint: "RC",
};
