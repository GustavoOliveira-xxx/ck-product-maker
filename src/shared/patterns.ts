import type { ProjectSpec, RequirementType } from "./schema";
import { nextCode, normalizeText } from "./ids";
import { requirementPrefixes } from "./methodology";
import { parseAttribute } from "./templates";

export interface SpecPattern {
  id: string;
  name: string;
  category: "segurança" | "dados" | "operação" | "comunicação" | "negócio" | "qualidade";
  description: string;
  module: string;
  requirements: Array<{ type: RequirementType; title: string }>;
  features: Array<{ name: string; goal: string; actor: string; criteria: string[] }>;
  entities: Array<{ name: string; attributes: string[] }>;
  rules: Array<{ title: string; condition: string; action: string }>;
}

export const patterns: SpecPattern[] = [
  {
    id: "auth-rbac",
    name: "Autenticação e perfis de acesso",
    category: "segurança",
    description: "Login, recuperação de senha, sessões e controle de acesso por perfil.",
    module: "Acesso",
    requirements: [
      { type: "security", title: "O sistema deverá armazenar senhas com hash forte e sal individual (scrypt, bcrypt ou argon2)." },
      { type: "security", title: "O sistema deverá verificar a permissão do perfil no servidor em toda operação protegida." },
      { type: "functional", title: "O sistema deverá permitir recuperação de senha por link de uso único com expiração." },
      { type: "security", title: "O sistema deverá limitar tentativas de login para mitigar força bruta." },
    ],
    features: [
      { name: "Login e sessão", goal: "Permitir acesso seguro ao sistema.", actor: "Usuário", criteria: ["Dado credenciais válidas, quando o usuário entra, então uma sessão segura é criada.", "Dado credenciais inválidas, quando o usuário tenta entrar, então recebe mensagem genérica sem revelar qual campo falhou."] },
      { name: "Recuperação de senha", goal: "Permitir redefinição de senha sem suporte manual.", actor: "Usuário", criteria: ["Dado um e-mail cadastrado, quando solicita recuperação, então recebe link válido por tempo limitado.", "Dado um link já usado, quando acessado, então é recusado."] },
      { name: "Gestão de perfis e permissões", goal: "Controlar o que cada perfil pode fazer.", actor: "Administrador", criteria: ["Dado um usuário sem permissão, quando tenta acessar uma ação restrita, então recebe acesso negado."] },
    ],
    entities: [{ name: "Sessao", attributes: ["id:uuid!*", "usuario_id:uuid!", "expira_em:datetime!", "ip:string", "criado_em:datetime!"] }],
    rules: [{ title: "Bloqueio por tentativas", condition: "5 tentativas de login falhas em 15 minutos", action: "Bloquear novas tentativas daquele usuário/IP por 15 minutos" }],
  },
  {
    id: "multi-tenant",
    name: "Multiempresa (multi-tenant)",
    category: "dados",
    description: "Isolamento de dados por organização, convites e troca de organização.",
    module: "Organizações",
    requirements: [
      { type: "security", title: "O sistema deverá isolar os dados de cada organização, filtrando toda consulta pela organização do usuário autenticado." },
      { type: "functional", title: "O sistema deverá permitir convidar membros para uma organização com um perfil definido." },
      { type: "non_functional", title: "O sistema deverá impedir, por teste automatizado, o acesso a registros de outra organização." },
    ],
    features: [
      { name: "Cadastro de organização", goal: "Criar o espaço isolado de cada cliente.", actor: "Administrador da organização", criteria: ["Dado um novo cliente, quando cria a organização, então se torna administrador dela."] },
      { name: "Convite de membros", goal: "Adicionar pessoas à organização.", actor: "Administrador da organização", criteria: ["Dado um convite enviado, quando aceito, então o membro acessa apenas os dados daquela organização."] },
    ],
    entities: [
      { name: "Organizacao", attributes: ["id:uuid!*", "nome:string!", "documento:string*", "plano:string", "criado_em:datetime!"] },
      { name: "Convite", attributes: ["id:uuid!*", "organizacao_id:uuid!", "email:string!", "perfil:string!", "token_hash:string!*", "expira_em:datetime!", "aceito_em:datetime"] },
    ],
    rules: [{ title: "Isolamento por organização", condition: "Qualquer leitura ou escrita de dados de domínio", action: "Aplicar filtro obrigatório pela organização do usuário" }],
  },
  {
    id: "audit-log",
    name: "Trilha de auditoria",
    category: "qualidade",
    description: "Registro imutável de ações sensíveis: quem, o quê, quando e de onde.",
    module: "Auditoria",
    requirements: [
      { type: "security", title: "O sistema deverá registrar ações sensíveis com autor, data, ação, entidade afetada e origem." },
      { type: "non_functional", title: "O sistema deverá manter os registros de auditoria imutáveis pela aplicação." },
    ],
    features: [{ name: "Consulta de auditoria", goal: "Permitir investigar alterações.", actor: "Administrador", criteria: ["Dado um período e um usuário, quando filtra a auditoria, então vê as ações em ordem cronológica."] }],
    entities: [{ name: "RegistroAuditoria", attributes: ["id:uuid!*", "usuario_id:uuid", "acao:string!", "entidade:string!", "entidade_id:string", "dados:json", "ip:string", "criado_em:datetime!"] }],
    rules: [],
  },
  {
    id: "file-upload",
    name: "Upload e gestão de arquivos",
    category: "dados",
    description: "Envio seguro de arquivos com validação de tipo e tamanho e acesso controlado.",
    module: "Arquivos",
    requirements: [
      { type: "security", title: "O sistema deverá validar tipo real (assinatura) e tamanho máximo dos arquivos enviados." },
      { type: "security", title: "O sistema deverá servir arquivos privados somente a usuários autorizados." },
    ],
    features: [{ name: "Envio de arquivos", goal: "Anexar documentos e imagens aos registros.", actor: "Usuário", criteria: ["Dado um arquivo acima do limite, quando enviado, então é recusado com mensagem clara.", "Dado um arquivo válido, quando enviado, então fica disponível apenas para quem tem acesso ao registro."] }],
    entities: [{ name: "Arquivo", attributes: ["id:uuid!*", "nome:string!", "tipo_mime:string!", "tamanho:int!", "hash:string!", "caminho:string!", "enviado_por:uuid!", "criado_em:datetime!"] }],
    rules: [],
  },
  {
    id: "notifications",
    name: "Central de notificações",
    category: "comunicação",
    description: "Notificações no app e por e-mail com preferências por usuário.",
    module: "Notificações",
    requirements: [
      { type: "functional", title: "O sistema deverá enviar notificações no aplicativo e por e-mail conforme as preferências do usuário." },
      { type: "non_functional", title: "O sistema deverá enviar notificações de forma assíncrona, com nova tentativa em caso de falha." },
    ],
    features: [
      { name: "Notificações no app", goal: "Avisar o usuário sobre eventos relevantes.", actor: "Usuário", criteria: ["Dado um evento relevante, quando ocorre, então o usuário vê a notificação e pode marcá-la como lida."] },
      { name: "Preferências de notificação", goal: "Permitir escolher canais e tipos.", actor: "Usuário", criteria: ["Dado um tipo desativado, quando o evento ocorre, então nenhuma notificação daquele tipo é enviada."] },
    ],
    entities: [{ name: "Notificacao", attributes: ["id:uuid!*", "usuario_id:uuid!", "tipo:string!", "titulo:string!", "conteudo:text", "lida_em:datetime", "criado_em:datetime!"] }],
    rules: [],
  },
  {
    id: "billing",
    name: "Assinaturas e cobrança",
    category: "negócio",
    description: "Planos, assinatura recorrente, webhooks do gateway e inadimplência.",
    module: "Cobrança",
    requirements: [
      { type: "integration", title: "O sistema deverá integrar com um gateway de pagamento por API e webhooks assinados." },
      { type: "security", title: "O sistema não deverá armazenar dados completos de cartão (usar tokenização do gateway)." },
      { type: "business_rule", title: "O sistema deverá restringir recursos de organizações inadimplentes após o período de carência." },
    ],
    features: [
      { name: "Gestão de planos", goal: "Definir planos, limites e preços.", actor: "Administrador", criteria: ["Dado um plano com limite, quando o cliente atinge o limite, então é avisado e convidado a mudar de plano."] },
      { name: "Assinatura e pagamento", goal: "Cobrar de forma recorrente.", actor: "Cliente", criteria: ["Dado um pagamento confirmado pelo webhook, quando processado, então a assinatura fica ativa.", "Dado um webhook repetido, quando processado, então não gera efeito duplicado."] },
    ],
    entities: [
      { name: "Plano", attributes: ["id:uuid!*", "nome:string!", "preco:decimal!", "periodicidade:enum!", "limites:json"] },
      { name: "Assinatura", attributes: ["id:uuid!*", "organizacao_id:uuid!", "plano_id:uuid!", "status:enum!", "inicio:datetime!", "proxima_cobranca:datetime", "gateway_id:string*"] },
    ],
    rules: [{ title: "Carência por inadimplência", condition: "Pagamento não confirmado após o vencimento", action: "Manter acesso por 7 dias e então restringir a recursos somente leitura" }],
  },
  {
    id: "approvals",
    name: "Fluxo de aprovação",
    category: "operação",
    description: "Solicitação, análise, aprovação ou reprovação com histórico e alçadas.",
    module: "Aprovações",
    requirements: [
      { type: "business_rule", title: "O sistema deverá exigir justificativa ao reprovar uma solicitação." },
      { type: "functional", title: "O sistema deverá manter o histórico de cada etapa da aprovação com autor e data." },
    ],
    features: [{ name: "Aprovação de solicitações", goal: "Formalizar decisões com rastreabilidade.", actor: "Aprovador", criteria: ["Dado uma solicitação pendente, quando aprovada, então o solicitante é notificado.", "Dado uma reprovação sem justificativa, quando enviada, então é bloqueada."] }],
    entities: [{ name: "Solicitacao", attributes: ["id:uuid!*", "tipo:string!", "status:enum!", "solicitante_id:uuid!", "aprovador_id:uuid", "justificativa:text", "decidido_em:datetime", "criado_em:datetime!"] }],
    rules: [{ title: "Alçada de aprovação", condition: "Valor da solicitação acima do limite do aprovador", action: "Encaminhar para o nível superior" }],
  },
  {
    id: "reports",
    name: "Relatórios e indicadores",
    category: "operação",
    description: "Painel de indicadores, filtros por período e exportação.",
    module: "Relatórios",
    requirements: [
      { type: "functional", title: "O sistema deverá exibir indicadores com filtros por período e exportação em CSV." },
      { type: "non_functional", title: "O sistema deverá gerar relatórios de até 12 meses em menos de 5 segundos." },
    ],
    features: [{ name: "Painel de indicadores", goal: "Acompanhar a operação.", actor: "Gestor", criteria: ["Dado um período selecionado, quando aplica o filtro, então os indicadores são recalculados.", "Dado nenhum dado no período, quando abre o painel, então vê um estado vazio explicativo."] }],
    entities: [],
    rules: [],
  },
  {
    id: "lgpd",
    name: "Privacidade e LGPD",
    category: "segurança",
    description: "Consentimento, direitos do titular, retenção e anonimização.",
    module: "Privacidade",
    requirements: [
      { type: "security", title: "O sistema deverá registrar o consentimento do titular com data, versão do termo e finalidade." },
      { type: "functional", title: "O sistema deverá permitir ao titular exportar e solicitar a exclusão dos seus dados." },
      { type: "constraint", title: "O sistema deverá definir política de retenção e anonimização de dados pessoais." },
    ],
    features: [{ name: "Portal do titular", goal: "Atender direitos previstos na LGPD.", actor: "Titular dos dados", criteria: ["Dado um pedido de exportação, quando processado, então o titular recebe seus dados em formato legível."] }],
    entities: [{ name: "Consentimento", attributes: ["id:uuid!*", "usuario_id:uuid!", "finalidade:string!", "versao_termo:string!", "aceito_em:datetime!", "revogado_em:datetime"] }],
    rules: [],
  },
  {
    id: "public-api",
    name: "API pública com chaves",
    category: "comunicação",
    description: "API versionada com chaves por cliente, limites e documentação OpenAPI.",
    module: "API",
    requirements: [
      { type: "integration", title: "O sistema deverá expor API versionada documentada em OpenAPI." },
      { type: "security", title: "O sistema deverá autenticar a API com chaves revogáveis armazenadas apenas como hash." },
      { type: "non_functional", title: "O sistema deverá aplicar limite de requisições por chave." },
    ],
    features: [{ name: "Gestão de chaves de API", goal: "Permitir integrações de clientes.", actor: "Administrador", criteria: ["Dado uma chave revogada, quando usada, então a requisição é recusada com 401."] }],
    entities: [{ name: "ChaveApi", attributes: ["id:uuid!*", "organizacao_id:uuid!", "nome:string!", "hash:string!*", "ultimo_uso:datetime", "revogada_em:datetime", "criado_em:datetime!"] }],
    rules: [],
  },
];

export const patternById = new Map(patterns.map((p) => [p.id, p]));

const same = (a: string, b: string) => normalizeText(a).replace(/[^a-z0-9]/g, "") === normalizeText(b).replace(/[^a-z0-9]/g, "");

export function applyPattern(input: ProjectSpec, patternId: string): { spec: ProjectSpec; added: Record<string, number> } {
  const p = patternById.get(patternId);
  if (!p) throw new Error("pattern_not_found");
  const spec: ProjectSpec = JSON.parse(JSON.stringify(input));
  const added = { requirements: 0, features: 0, entities: 0, rules: 0 };
  let mod = spec.modules.find((m) => same(m.name, p.module));
  if (!mod) {
    mod = { id: nextCode("MOD", spec.modules.map((m) => m.id), 2), name: p.module, description: p.description };
    spec.modules.push(mod);
  }
  const reqIds: string[] = [];
  for (const r of p.requirements) {
    const ex = spec.requirements.find((x) => same(x.title, r.title));
    if (ex) {
      reqIds.push(ex.id);
      continue;
    }
    const id = nextCode(requirementPrefixes[r.type], spec.requirements.map((x) => x.id));
    spec.requirements.push({ id, type: r.type, title: r.title, description: r.title, rationale: `Padrão: ${p.name}`, priority: "P1", status: "suggested", source: "system", roleIds: [], featureIds: [], acceptanceCriteria: [] });
    reqIds.push(id);
    added.requirements++;
  }
  for (const f of p.features) {
    if (spec.features.some((x) => same(x.name, f.name))) continue;
    const id = nextCode("FT", spec.features.map((x) => x.id));
    spec.features.push({ id, moduleId: mod.id, name: f.name, goal: f.goal, description: "", actor: f.actor, rules: [], inputs: [], processing: [], outputs: [], dependencies: [], acceptanceCriteria: f.criteria, priority: "P1", complexity: "M", release: "mvp", requirementIds: reqIds.filter((r) => r.startsWith("RF")), status: "suggested", source: "system" });
    added.features++;
  }
  for (const e of p.entities) {
    if (spec.dataModel.entities.some((x) => same(x.name, e.name))) continue;
    spec.dataModel.entities.push({ id: nextCode("ENT", spec.dataModel.entities.map((x) => x.id), 2), name: e.name, description: `Padrão: ${p.name}`, attributes: e.attributes.map(parseAttribute), indexes: [], constraints: [], status: "suggested", source: "system" });
    added.entities++;
  }
  for (const r of p.rules) {
    if (spec.businessRules.some((x) => same(x.title, r.title))) continue;
    spec.businessRules.push({ id: nextCode("RNG", spec.businessRules.map((x) => x.id)), title: r.title, description: r.title, condition: r.condition, action: r.action, exceptions: "", featureIds: [], status: "suggested", source: "system" });
    added.rules++;
  }
  return { spec, added };
}
