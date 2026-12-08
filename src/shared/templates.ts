import type { Attribute, Complexity, Priority, ProjectSpec, Release, RequirementType } from "./schema";
import { emptySpec } from "./schema";
import { nextCode } from "./ids";
import { requirementPrefixes } from "./methodology";

interface TemplateFeature {
  module: string;
  name: string;
  goal: string;
  actor: string;
  priority: Priority;
  release?: Release;
  complexity?: Complexity;
  acceptance?: string[];
}

export interface ProjectTemplate {
  id: string;
  name: string;
  tagline: string;
  description: string;
  productType: string;
  icon: string;
  modules: Array<[string, string]>;
  roles: Array<[string, string, string[]]>;
  features: TemplateFeature[];
  requirements: Array<[RequirementType, string, Priority]>;
  entities: Array<[string, string, string[]]>;
  relationships: Array<[string, string, "1:1" | "1:N" | "N:1" | "N:N", string]>;
}

const f = (module: string, name: string, goal: string, actor: string, priority: Priority, release: Release = "mvp", complexity: Complexity = "M", acceptance: string[] = []): TemplateFeature => ({ module, name, goal, actor, priority, release, complexity, acceptance });

const common = {
  entities: [
    ["Usuario", "Pessoa com acesso ao sistema.", ["id:uuid!*", "nome:string!", "email:string!*", "senha_hash:string!", "ativo:boolean!", "criado_em:datetime!"]],
  ] as Array<[string, string, string[]]>,
};

export const templates: ProjectTemplate[] = [
  {
    id: "blank",
    name: "Projeto em branco",
    tagline: "Comece apenas com a ideia",
    description: "Nenhuma estrutura pré-definida. O motor de descoberta conduz todas as decisões a partir da sua ideia.",
    productType: "",
    icon: "Sparkles",
    modules: [],
    roles: [],
    features: [],
    requirements: [],
    entities: [],
    relationships: [],
  },
  {
    id: "saas",
    name: "SaaS",
    tagline: "Software como serviço multi-organização",
    description: "Produto web vendido por assinatura, com organizações isoladas, planos e gestão de usuários.",
    productType: "SaaS web multi-tenant",
    icon: "Cloud",
    modules: [["Conta e organização", "Cadastro, onboarding, organização e membros."], ["Planos e cobrança", "Planos, limites e assinatura."], ["Núcleo do produto", "Funcionalidades centrais que geram valor."], ["Administração da plataforma", "Visão interna para a equipe do SaaS."]],
    roles: [["Proprietário da organização", "Contrata o plano e administra a organização.", ["Gerenciar membros", "Gerenciar assinatura", "Configurar organização"]], ["Membro", "Usa as funcionalidades centrais.", ["Usar funcionalidades do plano"]], ["Administrador da plataforma", "Equipe interna que opera o SaaS.", ["Ver organizações", "Suspender contas", "Ver métricas globais"]]],
    features: [
      f("Conta e organização", "Cadastro com criação de organização", "Permitir que um novo cliente crie sua conta e organização em poucos passos.", "Proprietário da organização", "P0", "mvp", "M", ["Dado um e-mail não cadastrado, quando o formulário é enviado, então a conta e a organização são criadas e o usuário entra autenticado.", "E-mails duplicados são recusados com mensagem clara."]),
      f("Conta e organização", "Convite de membros", "Adicionar pessoas à organização com perfil definido.", "Proprietário da organização", "P0", "mvp", "M", ["Convites expiram em 7 dias.", "O convidado só acessa a organização que o convidou."]),
      f("Planos e cobrança", "Assinatura de plano", "Cobrar de forma recorrente conforme o plano escolhido.", "Proprietário da organização", "P1", "mvp", "L"),
      f("Planos e cobrança", "Limites por plano", "Bloquear recursos acima do limite contratado com aviso de upgrade.", "Sistema", "P1", "next", "M"),
      f("Administração da plataforma", "Painel de organizações", "Visualizar organizações, planos e status.", "Administrador da plataforma", "P2", "next", "M"),
      f("Conta e organização", "Auditoria de ações", "Registrar ações administrativas por organização.", "Proprietário da organização", "P2", "future", "S"),
    ],
    requirements: [["non_functional", "Isolamento total de dados entre organizações em todas as consultas e arquivos.", "P0"], ["security", "Senhas armazenadas com hash forte (Argon2id ou scrypt) e sessões com expiração.", "P0"], ["non_functional", "Tempo de resposta p95 abaixo de 500 ms nas telas principais.", "P1"], ["business_rule", "Uma organização inadimplente por mais de 15 dias entra em modo somente leitura.", "P1"]],
    entities: [...common.entities, ["Organizacao", "Cliente do SaaS (tenant).", ["id:uuid!*", "nome:string!", "slug:string!*", "plano_id:uuid", "status:enum!", "criado_em:datetime!"]], ["Membro", "Vínculo entre usuário e organização.", ["id:uuid!*", "organizacao_id:uuid!", "usuario_id:uuid!", "papel:enum!"]], ["Plano", "Plano comercial com limites.", ["id:uuid!*", "nome:string!", "preco_mensal:decimal!", "limite_usuarios:int"]], ["Assinatura", "Assinatura ativa de uma organização.", ["id:uuid!*", "organizacao_id:uuid!", "plano_id:uuid!", "status:enum!", "renova_em:date"]]],
    relationships: [["Organizacao", "Membro", "1:N", "Uma organização possui vários membros."], ["Usuario", "Membro", "1:N", "Um usuário pode participar de várias organizações."], ["Plano", "Assinatura", "1:N", "Um plano é usado por várias assinaturas."], ["Organizacao", "Assinatura", "1:N", "Histórico de assinaturas da organização."]],
  },
  {
    id: "erp",
    name: "ERP",
    tagline: "Gestão integrada de operações",
    description: "Sistema de gestão com módulos de vendas, estoque, compras e financeiro integrados.",
    productType: "ERP web",
    icon: "Boxes",
    modules: [["Cadastros", "Produtos, clientes, fornecedores."], ["Vendas", "Pedidos e faturamento."], ["Estoque", "Movimentações e saldos."], ["Compras", "Pedidos de compra e recebimento."], ["Financeiro", "Contas a pagar e receber."]],
    roles: [["Administrador", "Configura a empresa e os acessos.", ["Gerenciar usuários", "Configurar parâmetros"]], ["Vendedor", "Registra pedidos de venda.", ["Criar pedidos", "Consultar estoque"]], ["Estoquista", "Movimenta estoque.", ["Registrar entradas e saídas"]], ["Financeiro", "Controla contas.", ["Baixar títulos", "Ver fluxo de caixa"]]],
    features: [
      f("Cadastros", "Cadastro de produtos", "Manter catálogo com SKU, preço e unidade.", "Administrador", "P0", "mvp", "S", ["SKU é único por empresa.", "Produtos inativos não aparecem em novos pedidos."]),
      f("Vendas", "Pedido de venda", "Registrar pedidos com itens, descontos e condições de pagamento.", "Vendedor", "P0", "mvp", "L"),
      f("Estoque", "Movimentação de estoque", "Registrar entradas, saídas e ajustes com motivo.", "Estoquista", "P0", "mvp", "M", ["Saídas não podem deixar saldo negativo, salvo permissão explícita."]),
      f("Financeiro", "Contas a receber", "Gerar títulos a partir de pedidos faturados.", "Financeiro", "P1", "mvp", "M"),
      f("Compras", "Pedido de compra", "Solicitar e receber mercadorias de fornecedores.", "Estoquista", "P1", "next", "M"),
      f("Financeiro", "Fluxo de caixa", "Projetar entradas e saídas por período.", "Financeiro", "P2", "next", "M"),
    ],
    requirements: [["business_rule", "Toda movimentação de estoque registra usuário, data, quantidade e motivo e não pode ser apagada, apenas estornada.", "P0"], ["non_functional", "Valores monetários armazenados em decimal com 2 casas, nunca em ponto flutuante.", "P0"], ["security", "Permissões por módulo e ação.", "P0"]],
    entities: [...common.entities, ["Produto", "Item comercializado.", ["id:uuid!*", "sku:string!*", "nome:string!", "preco:decimal!", "unidade:string!", "ativo:boolean!"]], ["Cliente", "Comprador.", ["id:uuid!*", "nome:string!", "documento:string*", "email:string"]], ["Pedido", "Pedido de venda.", ["id:uuid!*", "cliente_id:uuid!", "status:enum!", "total:decimal!", "criado_em:datetime!"]], ["ItemPedido", "Item de um pedido.", ["id:uuid!*", "pedido_id:uuid!", "produto_id:uuid!", "quantidade:decimal!", "preco_unitario:decimal!"]], ["MovimentoEstoque", "Entrada ou saída.", ["id:uuid!*", "produto_id:uuid!", "tipo:enum!", "quantidade:decimal!", "motivo:string!", "usuario_id:uuid!", "criado_em:datetime!"]]],
    relationships: [["Cliente", "Pedido", "1:N", "Um cliente possui vários pedidos."], ["Pedido", "ItemPedido", "1:N", "Itens do pedido."], ["Produto", "ItemPedido", "1:N", "Produto vendido em vários itens."], ["Produto", "MovimentoEstoque", "1:N", "Histórico de estoque do produto."]],
  },
  {
    id: "crm",
    name: "CRM",
    tagline: "Relacionamento e funil comercial",
    description: "Gestão de contatos, oportunidades e funil de vendas com atividades e indicadores.",
    productType: "CRM web",
    icon: "Handshake",
    modules: [["Contatos", "Pessoas e empresas."], ["Funil", "Oportunidades e etapas."], ["Atividades", "Tarefas, ligações e reuniões."], ["Indicadores", "Conversão e previsão."]],
    roles: [["Gestor comercial", "Acompanha a equipe e o funil.", ["Ver todo o funil", "Configurar etapas", "Ver relatórios"]], ["Vendedor", "Trabalha suas oportunidades.", ["Gerenciar suas oportunidades", "Registrar atividades"]]],
    features: [
      f("Contatos", "Cadastro de contatos e empresas", "Centralizar informações de clientes e leads.", "Vendedor", "P0", "mvp", "S"),
      f("Funil", "Quadro do funil", "Visualizar e mover oportunidades entre etapas.", "Vendedor", "P0", "mvp", "M", ["Mover uma oportunidade registra a mudança de etapa com data e autor."]),
      f("Atividades", "Agenda de atividades", "Registrar e lembrar próximos contatos.", "Vendedor", "P1", "mvp", "M"),
      f("Indicadores", "Painel de conversão", "Mostrar taxa de conversão por etapa e vendedor.", "Gestor comercial", "P1", "next", "M"),
      f("Contatos", "Importação de planilha", "Importar contatos de CSV com validação.", "Gestor comercial", "P2", "next", "M"),
    ],
    requirements: [["business_rule", "Vendedores visualizam apenas as próprias oportunidades, exceto gestores.", "P0"], ["non_functional", "Busca de contatos retorna em menos de 300 ms para até 100 mil registros.", "P1"]],
    entities: [...common.entities, ["Contato", "Pessoa de interesse comercial.", ["id:uuid!*", "nome:string!", "email:string", "telefone:string", "empresa_id:uuid"]], ["Empresa", "Conta cliente.", ["id:uuid!*", "nome:string!", "segmento:string"]], ["Oportunidade", "Negócio em andamento.", ["id:uuid!*", "titulo:string!", "valor:decimal", "etapa:enum!", "responsavel_id:uuid!", "contato_id:uuid"]], ["Atividade", "Interação registrada.", ["id:uuid!*", "tipo:enum!", "data:datetime!", "oportunidade_id:uuid", "concluida:boolean!"]]],
    relationships: [["Empresa", "Contato", "1:N", "Contatos de uma empresa."], ["Contato", "Oportunidade", "1:N", "Oportunidades do contato."], ["Oportunidade", "Atividade", "1:N", "Atividades da oportunidade."], ["Usuario", "Oportunidade", "1:N", "Responsável pela oportunidade."]],
  },
  {
    id: "education",
    name: "Aplicativo educacional",
    tagline: "Escolas, professores, alunos e famílias",
    description: "Plataforma para publicação de atividades, entregas, acompanhamento e comunicação escolar.",
    productType: "Plataforma educacional web e mobile",
    icon: "GraduationCap",
    modules: [["Escola e turmas", "Estrutura da escola, turmas e matrículas."], ["Atividades", "Publicação, entrega e correção."], ["Acompanhamento", "Desempenho e frequência."], ["Comunicação", "Avisos e notificações."]],
    roles: [["Administrador da escola", "Configura escola, turmas e usuários.", ["Gerenciar turmas", "Gerenciar usuários"]], ["Professor", "Publica e corrige atividades.", ["Publicar atividades", "Corrigir entregas"]], ["Aluno", "Realiza e entrega atividades.", ["Ver atividades", "Enviar entregas"]], ["Responsável", "Acompanha o aluno.", ["Ver atividades e notas do aluno vinculado"]]],
    features: [
      f("Escola e turmas", "Gestão de turmas", "Organizar alunos e professores em turmas.", "Administrador da escola", "P0", "mvp", "M"),
      f("Atividades", "Publicação de atividade", "Publicar atividade com descrição, anexos e prazo para uma ou mais turmas.", "Professor", "P0", "mvp", "M", ["Apenas alunos das turmas selecionadas visualizam a atividade.", "Atividades com prazo vencido aparecem como atrasadas."]),
      f("Atividades", "Entrega de atividade", "Permitir que o aluno envie a resposta dentro do prazo.", "Aluno", "P0", "mvp", "M"),
      f("Atividades", "Correção e devolutiva", "Registrar nota e comentário na entrega.", "Professor", "P1", "mvp", "M"),
      f("Comunicação", "Avisos aos responsáveis", "Notificar responsáveis sobre novas atividades e prazos.", "Sistema", "P1", "next", "M"),
      f("Acompanhamento", "Painel de desempenho", "Visualizar entregas e notas por aluno e turma.", "Professor", "P2", "next", "M"),
    ],
    requirements: [["security", "Dados de menores tratados com consentimento do responsável e acesso restrito (LGPD art. 14).", "P0"], ["non_functional", "Isolamento de dados entre escolas.", "P0"], ["accessibility", "Interface com contraste AA, fonte legível e navegação por teclado.", "P1"]],
    entities: [...common.entities, ["Escola", "Instituição cliente.", ["id:uuid!*", "nome:string!", "status:enum!"]], ["Turma", "Grupo de alunos.", ["id:uuid!*", "escola_id:uuid!", "nome:string!", "ano_letivo:int!"]], ["Atividade", "Tarefa publicada.", ["id:uuid!*", "turma_id:uuid!", "professor_id:uuid!", "titulo:string!", "descricao:text", "prazo:datetime"]], ["Entrega", "Resposta do aluno.", ["id:uuid!*", "atividade_id:uuid!", "aluno_id:uuid!", "enviada_em:datetime", "nota:decimal", "status:enum!"]]],
    relationships: [["Escola", "Turma", "1:N", "Turmas da escola."], ["Turma", "Atividade", "1:N", "Atividades da turma."], ["Atividade", "Entrega", "1:N", "Entregas da atividade."], ["Usuario", "Entrega", "1:N", "Entregas do aluno."]],
  },
  {
    id: "services",
    name: "Plataforma de serviços",
    tagline: "Agendamento e prestação de serviços",
    description: "Conecta clientes a prestadores com catálogo, agenda, pagamentos e avaliações.",
    productType: "Plataforma web e mobile de serviços",
    icon: "CalendarCheck",
    modules: [["Catálogo", "Serviços e prestadores."], ["Agenda", "Disponibilidade e agendamentos."], ["Pagamentos", "Cobrança e repasses."], ["Avaliações", "Feedback dos clientes."]],
    roles: [["Cliente", "Contrata serviços.", ["Agendar", "Pagar", "Avaliar"]], ["Prestador de serviço", "Oferece serviços.", ["Gerenciar agenda", "Confirmar atendimentos"]], ["Administrador", "Opera a plataforma.", ["Aprovar prestadores", "Ver financeiro"]]],
    features: [
      f("Catálogo", "Catálogo de serviços", "Exibir serviços com preço, duração e prestador.", "Cliente", "P0", "mvp", "S"),
      f("Agenda", "Agendamento", "Reservar horário disponível sem conflito.", "Cliente", "P0", "mvp", "L", ["Dois agendamentos não podem ocupar o mesmo horário do mesmo prestador."]),
      f("Agenda", "Gestão de disponibilidade", "Definir horários de atendimento e bloqueios.", "Prestador de serviço", "P0", "mvp", "M"),
      f("Pagamentos", "Pagamento online", "Cobrar no agendamento via gateway.", "Cliente", "P1", "next", "L"),
      f("Avaliações", "Avaliação pós-atendimento", "Coletar nota e comentário após o serviço.", "Cliente", "P2", "next", "S"),
    ],
    requirements: [["business_rule", "Cancelamentos com menos de 24 h de antecedência seguem a política de multa configurada.", "P1"], ["non_functional", "Horários armazenados em UTC e exibidos no fuso do usuário.", "P0"]],
    entities: [...common.entities, ["Servico", "Serviço ofertado.", ["id:uuid!*", "prestador_id:uuid!", "nome:string!", "duracao_min:int!", "preco:decimal!"]], ["Disponibilidade", "Janela de atendimento.", ["id:uuid!*", "prestador_id:uuid!", "dia_semana:int!", "inicio:time!", "fim:time!"]], ["Agendamento", "Reserva de horário.", ["id:uuid!*", "servico_id:uuid!", "cliente_id:uuid!", "inicio:datetime!", "status:enum!"]], ["Avaliacao", "Feedback.", ["id:uuid!*", "agendamento_id:uuid!*", "nota:int!", "comentario:text"]]],
    relationships: [["Servico", "Agendamento", "1:N", "Agendamentos do serviço."], ["Usuario", "Agendamento", "1:N", "Agendamentos do cliente."], ["Agendamento", "Avaliacao", "1:1", "Uma avaliação por agendamento."]],
  },
  {
    id: "finance",
    name: "Sistema financeiro",
    tagline: "Controle financeiro com precisão",
    description: "Controle de receitas, despesas, contas, categorias, metas e relatórios financeiros.",
    productType: "Aplicação financeira",
    icon: "Wallet",
    modules: [["Contas e categorias", "Contas bancárias, cartões e categorias."], ["Lançamentos", "Receitas, despesas, transferências e parcelas."], ["Planejamento", "Orçamentos e metas."], ["Relatórios", "Fluxo de caixa e análises."]],
    roles: [["Titular", "Dono das finanças.", ["Gerenciar tudo"]], ["Colaborador financeiro", "Registra lançamentos.", ["Criar e editar lançamentos"]]],
    features: [
      f("Lançamentos", "Registro de lançamentos", "Registrar receitas e despesas com categoria, conta e data.", "Titular", "P0", "mvp", "M", ["Valores negativos não são aceitos; o tipo define o sinal."]),
      f("Lançamentos", "Parcelamento", "Gerar parcelas futuras a partir de uma compra.", "Titular", "P1", "mvp", "M"),
      f("Contas e categorias", "Contas e saldos", "Calcular saldo por conta a partir dos lançamentos.", "Titular", "P0", "mvp", "S"),
      f("Planejamento", "Orçamento por categoria", "Definir limites mensais e alertar ao se aproximar.", "Titular", "P1", "next", "M"),
      f("Relatórios", "Fluxo de caixa", "Visualizar entradas e saídas por período.", "Titular", "P1", "mvp", "M"),
    ],
    requirements: [["non_functional", "Valores em decimal exato (centavos inteiros ou NUMERIC), nunca float.", "P0"], ["security", "Trilha de auditoria imutável para alterações de lançamentos.", "P0"], ["business_rule", "Períodos fechados não aceitam novos lançamentos sem reabertura autorizada.", "P1"]],
    entities: [...common.entities, ["Conta", "Conta bancária ou carteira.", ["id:uuid!*", "nome:string!", "tipo:enum!", "saldo_inicial:decimal!"]], ["Categoria", "Classificação.", ["id:uuid!*", "nome:string!", "tipo:enum!"]], ["Lancamento", "Movimento financeiro.", ["id:uuid!*", "conta_id:uuid!", "categoria_id:uuid", "tipo:enum!", "valor:decimal!", "data:date!", "descricao:string"]], ["Orcamento", "Limite mensal.", ["id:uuid!*", "categoria_id:uuid!", "mes:date!", "limite:decimal!"]]],
    relationships: [["Conta", "Lancamento", "1:N", "Lançamentos da conta."], ["Categoria", "Lancamento", "1:N", "Lançamentos da categoria."], ["Categoria", "Orcamento", "1:N", "Orçamentos da categoria."]],
  },
  {
    id: "mobile",
    name: "Aplicativo mobile",
    tagline: "Experiência nativa no celular",
    description: "Aplicativo para Android e iOS com autenticação, notificações push e backend próprio.",
    productType: "Aplicativo mobile",
    icon: "Smartphone",
    modules: [["Onboarding e conta", "Primeiro acesso e perfil."], ["Núcleo do app", "Funcionalidades principais."], ["Notificações", "Push e central de avisos."], ["Backend", "API e painel administrativo."]],
    roles: [["Usuário do app", "Usa o aplicativo.", ["Usar funcionalidades", "Editar perfil"]], ["Administrador", "Opera o painel.", ["Gerenciar conteúdo", "Ver métricas"]]],
    features: [
      f("Onboarding e conta", "Onboarding", "Apresentar valor do app e coletar permissões no momento certo.", "Usuário do app", "P0", "mvp", "S"),
      f("Onboarding e conta", "Autenticação", "Entrar com e-mail ou login social.", "Usuário do app", "P0", "mvp", "M"),
      f("Notificações", "Notificações push", "Enviar avisos relevantes com opt-in.", "Sistema", "P1", "mvp", "M"),
      f("Backend", "Painel administrativo", "Gerenciar conteúdo e usuários.", "Administrador", "P1", "mvp", "M"),
    ],
    requirements: [["non_functional", "Tempo de abertura a frio abaixo de 2 s em aparelhos intermediários.", "P1"], ["non_functional", "Suporte às duas últimas versões principais de Android e iOS.", "P0"]],
    entities: [...common.entities, ["Dispositivo", "Aparelho registrado para push.", ["id:uuid!*", "usuario_id:uuid!", "token_push:string!*", "plataforma:enum!"]], ["Notificacao", "Aviso enviado.", ["id:uuid!*", "usuario_id:uuid!", "titulo:string!", "lida:boolean!", "criada_em:datetime!"]]],
    relationships: [["Usuario", "Dispositivo", "1:N", "Aparelhos do usuário."], ["Usuario", "Notificacao", "1:N", "Notificações do usuário."]],
  },
  {
    id: "api",
    name: "API",
    tagline: "Serviço para integrações",
    description: "API versionada com autenticação por chave, limites de uso, documentação e webhooks.",
    productType: "API REST",
    icon: "Webhook",
    modules: [["Acesso", "Chaves e escopos."], ["Recursos", "Endpoints do domínio."], ["Webhooks", "Eventos para consumidores."], ["Portal do desenvolvedor", "Documentação e painel."]],
    roles: [["Desenvolvedor integrador", "Consome a API.", ["Criar chaves", "Configurar webhooks"]], ["Administrador", "Opera a API.", ["Revogar chaves", "Ver uso"]]],
    features: [
      f("Acesso", "Gestão de chaves de API", "Criar, rotacionar e revogar chaves com escopos.", "Desenvolvedor integrador", "P0", "mvp", "M", ["A chave completa é exibida apenas uma vez.", "Chaves revogadas retornam 401 imediatamente."]),
      f("Acesso", "Limite de requisições", "Proteger a API contra abuso.", "Sistema", "P0", "mvp", "S"),
      f("Webhooks", "Entrega de webhooks", "Notificar eventos com assinatura HMAC e novas tentativas.", "Sistema", "P1", "next", "M"),
      f("Portal do desenvolvedor", "Documentação OpenAPI", "Publicar especificação e exemplos.", "Desenvolvedor integrador", "P1", "mvp", "S"),
    ],
    requirements: [["non_functional", "Versionamento por prefixo de rota (/v1) com política de depreciação de 6 meses.", "P0"], ["security", "Chaves armazenadas apenas como hash.", "P0"], ["non_functional", "Respostas de erro padronizadas (RFC 9457).", "P1"]],
    entities: [...common.entities, ["ChaveApi", "Credencial de acesso.", ["id:uuid!*", "usuario_id:uuid!", "prefixo:string!*", "hash:string!", "escopos:text!", "revogada_em:datetime"]], ["Webhook", "Destino de eventos.", ["id:uuid!*", "usuario_id:uuid!", "url:string!", "eventos:text!", "segredo_hash:string!"]], ["EntregaWebhook", "Tentativa de entrega.", ["id:uuid!*", "webhook_id:uuid!", "evento:string!", "status_http:int", "tentativas:int!"]]],
    relationships: [["Usuario", "ChaveApi", "1:N", "Chaves do integrador."], ["Webhook", "EntregaWebhook", "1:N", "Entregas do webhook."]],
  },
  {
    id: "admin",
    name: "Sistema administrativo",
    tagline: "Processos internos e back-office",
    description: "Sistema interno com cadastros, fluxos de aprovação, relatórios e auditoria.",
    productType: "Sistema administrativo web",
    icon: "LayoutDashboard",
    modules: [["Cadastros", "Entidades do negócio."], ["Processos", "Solicitações e aprovações."], ["Relatórios", "Indicadores e exportações."], ["Administração", "Usuários, perfis e auditoria."]],
    roles: [["Administrador", "Gerencia acessos.", ["Gerenciar usuários e perfis"]], ["Gestor", "Aprova solicitações.", ["Aprovar", "Ver relatórios"]], ["Colaborador", "Abre solicitações.", ["Criar solicitações"]]],
    features: [
      f("Processos", "Solicitação com aprovação", "Abrir solicitações que passam por aprovação do gestor.", "Colaborador", "P0", "mvp", "M", ["Toda aprovação ou recusa exige justificativa quando recusada."]),
      f("Administração", "Perfis e permissões", "Controlar o acesso por perfil e ação.", "Administrador", "P0", "mvp", "M"),
      f("Relatórios", "Relatórios exportáveis", "Exportar dados filtrados em CSV e PDF.", "Gestor", "P1", "mvp", "M"),
      f("Administração", "Auditoria", "Registrar quem fez o quê e quando.", "Administrador", "P1", "mvp", "S"),
    ],
    requirements: [["security", "Registro de auditoria imutável de ações administrativas.", "P0"], ["non_functional", "Compatível com os navegadores corporativos atuais.", "P1"]],
    entities: [...common.entities, ["Perfil", "Conjunto de permissões.", ["id:uuid!*", "nome:string!*", "permissoes:text!"]], ["Solicitacao", "Pedido interno.", ["id:uuid!*", "solicitante_id:uuid!", "tipo:string!", "status:enum!", "criada_em:datetime!"]], ["Aprovacao", "Decisão sobre solicitação.", ["id:uuid!*", "solicitacao_id:uuid!", "aprovador_id:uuid!", "decisao:enum!", "justificativa:text"]], ["RegistroAuditoria", "Ação registrada.", ["id:uuid!*", "usuario_id:uuid!", "acao:string!", "alvo:string!", "criado_em:datetime!"]]],
    relationships: [["Usuario", "Solicitacao", "1:N", "Solicitações do colaborador."], ["Solicitacao", "Aprovacao", "1:N", "Histórico de aprovações."], ["Perfil", "Usuario", "1:N", "Usuários de um perfil."]],
  },
];

export const templateById = new Map(templates.map((t) => [t.id, t]));

export function parseAttribute(spec: string): Attribute {
  const [rawName, rawType = "string"] = spec.split(":");
  const required = rawType.includes("!");
  const unique = rawType.includes("*");
  return { name: rawName, type: rawType.replace(/[!*]/g, ""), required, unique, defaultValue: "", description: "" };
}

export function applyTemplate(templateId: string, base: ProjectSpec = emptySpec()): ProjectSpec {
  const spec: ProjectSpec = JSON.parse(JSON.stringify(base));
  const t = templateById.get(templateId);
  if (!t || t.id === "blank") return spec;
  if (!spec.vision.productType) spec.vision.productType = t.productType;
  const moduleIds = new Map<string, string>();
  for (const [name, description] of t.modules) {
    const id = nextCode("MOD", spec.modules.map((m) => m.id), 2);
    spec.modules.push({ id, name, description });
    moduleIds.set(name, id);
  }
  for (const [name, description, permissions] of t.roles) {
    spec.roles.push({ id: nextCode("PER", spec.roles.map((r) => r.id), 2), name, description, permissions, restrictions: [], status: "suggested", source: "template" });
  }
  for (const feat of t.features) {
    spec.features.push({
      id: nextCode("FT", spec.features.map((x) => x.id)),
      moduleId: moduleIds.get(feat.module) ?? "",
      name: feat.name,
      goal: feat.goal,
      description: feat.goal,
      actor: feat.actor,
      rules: [],
      inputs: [],
      processing: [],
      outputs: [],
      dependencies: [],
      acceptanceCriteria: feat.acceptance ?? [],
      priority: feat.priority,
      complexity: feat.complexity ?? "M",
      release: feat.release ?? "mvp",
      requirementIds: [],
      status: "suggested",
      source: "template",
    });
  }
  for (const [type, title, priority] of t.requirements) {
    const prefix = requirementPrefixes[type];
    spec.requirements.push({ id: nextCode(prefix, spec.requirements.map((r) => r.id)), type, title, description: title, rationale: `Sugerido pelo template ${t.name}.`, priority, status: "suggested", source: "template", roleIds: [], featureIds: [], acceptanceCriteria: [] });
  }
  const entityIds = new Map<string, string>();
  for (const [name, description, attrs] of t.entities) {
    if (spec.dataModel.entities.some((e) => e.name === name)) {
      entityIds.set(name, spec.dataModel.entities.find((e) => e.name === name)!.id);
      continue;
    }
    const id = nextCode("ENT", spec.dataModel.entities.map((e) => e.id), 2);
    spec.dataModel.entities.push({ id, name, description, attributes: attrs.map(parseAttribute), indexes: [], constraints: [], status: "suggested", source: "template" });
    entityIds.set(name, id);
  }
  for (const [from, to, cardinality, description] of t.relationships) {
    const a = entityIds.get(from);
    const b = entityIds.get(to);
    if (!a || !b) continue;
    spec.dataModel.relationships.push({ id: nextCode("REL", spec.dataModel.relationships.map((r) => r.id), 2), from: a, to: b, cardinality, description, onDelete: "restrict" });
  }
  return spec;
}
