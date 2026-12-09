import { normalizeText } from "../ids";

export interface Signals {
  roles: string[];
  platforms: string[];
  integrations: string[];
  organizations: string[];
  flags: Record<SignalFlag, boolean>;
}

export type SignalFlag =
  | "multiTenant"
  | "b2b"
  | "b2c"
  | "minors"
  | "guardians"
  | "payments"
  | "subscription"
  | "free"
  | "health"
  | "ai"
  | "offline"
  | "realtime"
  | "files"
  | "notifications"
  | "reports"
  | "approvals"
  | "publicApi"
  | "multiUnit"
  | "noLogin"
  | "geolocation"
  | "chat"
  | "scheduling"
  | "personalData"
  | "noPersonalData"
  | "webOnly"
  | "mobileOnly"
  | "marketplace"
  | "inventory"
  | "invoicing"
  | "multiLanguage"
  | "highScale"
  | "lowBudget"
  | "academic"
  | "tightDeadline";

const roleLexicon: Array<[RegExp, string]> = [
  [/\badmin(istrador(es|a)?)?\b/, "Administrador"],
  [/\bprofessor(es|a|as)?\b|\bdocentes?\b/, "Professor"],
  [/\balunos?\b|\balunas?\b|\bestudantes?\b/, "Aluno"],
  [/\brespons(a|á)ve(l|is)\b|\bpais\b|\bfamiliares\b|\bm(a|ã)es\b/, "Responsável"],
  [/\bcoordenador(es|a|as)?\b|\bcoordenacao\b/, "Coordenador"],
  [/\bdiretor(es|a|as)?\b|\bdirecao\b/, "Diretor"],
  [/\bgestor(es|a|as)?\b|\bgerentes?\b/, "Gestor"],
  [/\bclientes?\b|\bconsumidor(es)?\b/, "Cliente"],
  [/\bvendedor(es|a|as)?\b|\brepresentantes?\b/, "Vendedor"],
  [/\bfornecedor(es)?\b|\bparceiros?\b/, "Fornecedor"],
  [/\bmedicos?\b|\bprofissionais de saude\b|\bterapeutas?\b|\bdentistas?\b/, "Profissional de saúde"],
  [/\bpacientes?\b/, "Paciente"],
  [/\bmotoristas?\b|\bentregador(es)?\b/, "Motorista"],
  [/\bfuncionarios?\b|\bcolaborador(es|a|as)?\b|\bequipe\b/, "Colaborador"],
  [/\btecnicos?\b|\bprestador(es)? de servico\b|\bprestador(es)?\b/, "Prestador de serviço"],
  [/\batendentes?\b|\bsuporte\b|\bsac\b/, "Atendente"],
  [/\bfinanceiro\b|\bcontador(es)?\b|\btesoureiro\b/, "Financeiro"],
  [/\bvisitantes?\b|\banonimos?\b/, "Visitante"],
  [/\bmoderador(es)?\b|\bcurador(es)?\b/, "Moderador"],
  [/\binstrutor(es)?\b|\btutor(es)?\b|\bmentor(es)?\b/, "Instrutor"],
  [/\bdesenvolvedor(es)?\b|\bintegrador(es)?\b/, "Desenvolvedor integrador"],
];

const platformLexicon: Array<[RegExp, string]> = [
  [/\bapp\b|\baplicativo\b|\bmobile\b|\bcelular(es)?\b|\bsmartphone\b/, "Mobile"],
  [/\bandroid\b/, "Android"],
  [/\bios\b|\biphone\b/, "iOS"],
  [/\bweb\b|\bnavegador\b|\bsite\b|\bsistema online\b|\bportal\b/, "Web"],
  [/\bdesktop\b|\bwindows\b|\bmacos\b/, "Desktop"],
  [/\bpwa\b/, "PWA"],
  [/\bapi\b|\bendpoints?\b|\bwebhooks?\b/, "API"],
  [/\btablets?\b|\bquiosque\b|\btotem\b/, "Tablet"],
];

const integrationLexicon: Array<[RegExp, string]> = [
  [/\bpix\b/, "Pix"],
  [/\bstripe\b|\bmercado ?pago\b|\bpagar\.?me\b|\bgateway de pagamento\b|\bpagseguro\b|\basaas\b/, "Gateway de pagamento"],
  [/\bboletos?\b/, "Boleto"],
  [/\bwhats ?app\b/, "WhatsApp"],
  [/\be-?mails?\b/, "E-mail"],
  [/\bsms\b/, "SMS"],
  [/\bgoogle( agenda| calendar)?\b|\bcalendario\b|\bagenda externa\b/, "Calendário externo"],
  [/\bnotas? fisca(l|is)\b|\bnf-?e\b|\bnfs-?e\b/, "Emissão de nota fiscal"],
  [/\bcorreios\b|\bfrete\b|\btransportadora\b/, "Frete e logística"],
  [/\bmapas?\b|\bgps\b|\bgeolocaliza/, "Mapas e geolocalização"],
  [/\berp\b|\btotvs\b|\bsap\b|\bomie\b|\bbling\b/, "ERP externo"],
  [/\bsso\b|\blogin (com|pelo) google\b|\boauth\b|\bmicrosoft entra\b|\bazure ad\b/, "Login social ou SSO"],
  [/\bopenai\b|\bchatgpt\b|\bgemini\b|\bclaude\b|\bllm\b/, "Provedor de IA"],
  [/\bopen ?finance\b|\bbancos?\b|\bextratos? bancarios?\b|\bofx\b/, "Integração bancária"],
  [/\bplanilhas?\b|\bexcel\b|\bcsv\b/, "Importação de planilhas"],
  [/\bzoom\b|\bmeet\b|\bvideo ?chamada\b|\bvideoconferencia\b/, "Videoconferência"],
];

const organizationLexicon: Array<[RegExp, string]> = [
  [/\bescolas?\b|\bcolegios?\b|\binstituic(ao|oes) de ensino\b/, "Escola"],
  [/\bempresas?\b|\bnegocios?\b|\bpmes?\b|\bcompanhias?\b/, "Empresa"],
  [/\bclinicas?\b|\bconsultorios?\b|\bhospita(l|is)\b/, "Clínica"],
  [/\blojas?\b|\bvarejo\b|\bcomercios?\b/, "Loja"],
  [/\bacademias?\b|\bstudios?\b/, "Academia"],
  [/\bcondominios?\b/, "Condomínio"],
  [/\bigrejas?\b|\bongs?\b|\bassociac(ao|oes)\b/, "Organização"],
  [/\brestaurantes?\b|\bbares?\b|\blanchonetes?\b/, "Restaurante"],
  [/\bescritorios?\b|\bagencias?\b/, "Escritório"],
];

const flagLexicon: Array<[SignalFlag, RegExp]> = [
  ["multiTenant", /\bcada (escola|empresa|cliente|clinica|loja|organizacao) (tera|tem|possui|com)\b|\bmulti-?tenant\b|\bmultiempresa\b|\bambientes? (proprios?|separados?|isolados?)\b|\bdados isolados\b|\bisolamento\b|\bvarias (escolas|empresas|clinicas|lojas)\b|\bvarios clientes\b|\blicenciamento\b/],
  ["b2b", /\bempresas?\b|\bpequenas empresas\b|\bb2b\b|\bescolas\b|\bclinicas\b|\bnegocios\b|\bcorporativ/],
  ["b2c", /\bpessoas? fisicas?\b|\bconsumidor(es)? final\b|\bb2c\b|\busuarios? finais\b|\bpublico geral\b/],
  ["minors", /\bcriancas?\b|\binfantil\b|\bmenores de idade\b|\bmenores\b|\bensino fundamental\b|\badolescentes?\b|\bkids\b/],
  ["guardians", /\brespons(a|á)ve(l|is)\b|\bpais\b|\bfamiliares\b/],
  ["payments", /\bpagamentos?\b|\bcobrancas?\b|\bcheckout\b|\bpix\b|\bcartao de credito\b|\bboletos?\b|\bvenda online\b/],
  ["subscription", /\bassinaturas?\b|\bmensalidades?\b|\bplanos? (mensa(l|is)|anua(l|is)|pagos?)\b|\bsaas\b|\brecorrencia\b|\blicenciamento\b/],
  ["free", /\bgratuito\b|\bgratis\b|\bsem custo\b|\bfree\b|\bopen source\b/],
  ["health", /\bsaude\b|\bprontuarios?\b|\bpacientes?\b|\bdiagnosticos?\b|\bexames?\b|\bmedic/],
  ["ai", /\binteligencia artificial\b|\bia\b|\bmachine learning\b|\bllm\b|\bchatbot\b|\bgpt\b|\brecomendac(ao|oes) inteligentes?\b/],
  ["offline", /\boffline\b|\bsem internet\b|\bsem conexao\b|\bconexao instavel\b/],
  ["realtime", /\btempo real\b|\bao vivo\b|\binstantane/],
  ["files", /\bupload\b|\banexos?\b|\barquivos?\b|\bfotos?\b|\bimagens?\b|\bpdfs?\b|\bdocumentos? enviados?\b|\bvideos?\b/],
  ["notifications", /\bnotificac(ao|oes)\b|\bavisos?\b|\balertas?\b|\blembretes?\b|\bpush\b/],
  ["reports", /\brelatorios?\b|\bdashboards?\b|\bindicadores?\b|\bmetricas?\b|\bdesempenho\b|\bestatisticas?\b|\bgraficos?\b/],
  ["approvals", /\baprovac(ao|oes)\b|\baprovar\b|\bvalidar\b|\bautorizac(ao|oes)\b|\bmoderacao\b/],
  ["publicApi", /\bapi publica\b|\bapi para (terceiros|parceiros|clientes)\b|\bintegradores\b|\bwebhooks?\b/],
  ["multiUnit", /\bunidades\b|\bfiliais\b|\bfilial\b|\bcampus\b|\bvarias lojas\b|\bmultiplas unidades\b/],
  ["noLogin", /\bsem login\b|\bsem cadastro\b|\banonim[oa]\b|\bnao precisa (de )?(login|cadastro)\b/],
  ["geolocation", /\bgeolocaliza|\bgps\b|\bmapas?\b|\brastreamento\b|\blocalizacao\b/],
  ["chat", /\bchat\b|\bmensagens?\b|\bconversas?\b|\bmensageria\b/],
  ["scheduling", /\bagendamentos?\b|\bagenda\b|\bhorarios?\b|\breservas?\b|\bcalendario\b/],
  ["personalData", /\bcpf\b|\brg\b|\bdados pessoais\b|\bendereco\b|\btelefone\b|\bdata de nascimento\b|\blgpd\b/],
  ["noPersonalData", /\bsem (armazenar|guardar|coletar) dados pessoais\b|\bnao (armazena|guarda|coleta) dados pessoais\b/],
  ["webOnly", /\bsomente web\b|\bapenas web\b|\bso web\b|\bsem app\b|\bnao (tera|precisa de) app\b/],
  ["mobileOnly", /\bsomente (app|mobile)\b|\bapenas (app|mobile)\b|\bso (app|mobile)\b/],
  ["marketplace", /\bmarketplace\b|\bvendedores e compradores\b|\bcomissao\b|\bintermedia/],
  ["inventory", /\bestoques?\b|\binventario\b|\bprodutos em estoque\b/],
  ["invoicing", /\bnotas? fisca(l|is)\b|\bfaturamento\b|\bfaturas?\b|\bnf-?e\b/],
  ["multiLanguage", /\bingles\b|\bespanhol\b|\bvarios idiomas\b|\binternacional\b|\bmultilingue\b/],
  ["highScale", /\bmilh(ao|oes) de usuarios\b|\bmilhares de acessos\b|\balta escala\b|\bmuitos acessos simultaneos\b|\bnacional\b/],
  ["lowBudget", /\bbaixo custo\b|\borcamento (curto|baixo|limitado)\b|\bsem orcamento\b|\bplanos? gratuitos?\b|\bcusto zero\b|\bsem custo\b|\bsem gastar\b|\bnao (quero|posso|vou) gastar\b|\bde graca\b|\bhospedagem gratuita\b|\bferramentas gratuitas\b/],
  ["academic", /\btcc\b|\btrabalho de conclusao( de curso)?\b|\bprojeto academico\b|\bmonografia\b|\bbanca (examinadora|avaliadora)?\b|\bprojeto integrador\b|\biniciacao cientifica\b/],
  ["tightDeadline", /\bem (uma|1|duas|2) semanas?\b|\burgente\b|\bprazo curto\b|\bate o fim do mes\b|\bem poucos dias\b/],
];

function collect(text: string, lexicon: Array<[RegExp, string]>): string[] {
  const out = new Set<string>();
  for (const [re, label] of lexicon) if (re.test(text)) out.add(label);
  return [...out];
}

export function extractSignals(raw: string): Signals {
  const text = normalizeText(raw);
  const flags = Object.fromEntries(flagLexicon.map(([flag, re]) => [flag, re.test(text)])) as Record<SignalFlag, boolean>;
  const roles = collect(text.replace(/\b(e|eh|sera|seria|como) (um|o) cliente\b|\bclientes? (separad|distint|independent|isolad)\w*|\b(cada|varios|diferentes|novos) clientes?\b/g, " "), roleLexicon);
  const organizations = collect(text, organizationLexicon);
  if (organizations.length > 0 && /\b(cada|varias|varios|diversas|multiplas)\b/.test(text)) flags.multiTenant = flags.multiTenant || /\bcada\b/.test(text);
  if (flags.minors && roles.includes("Responsável")) flags.guardians = true;
  return {
    roles,
    platforms: collect(text, platformLexicon),
    integrations: collect(text, integrationLexicon),
    organizations,
    flags,
  };
}

export function mergeSignals(list: Signals[]): Signals {
  const base = extractSignals("");
  for (const s of list) {
    base.roles = [...new Set([...base.roles, ...s.roles])];
    base.platforms = [...new Set([...base.platforms, ...s.platforms])];
    base.integrations = [...new Set([...base.integrations, ...s.integrations])];
    base.organizations = [...new Set([...base.organizations, ...s.organizations])];
    for (const key of Object.keys(s.flags) as SignalFlag[]) base.flags[key] = base.flags[key] || s.flags[key];
  }
  return base;
}

export function isNegativeAnswer(raw: string): boolean {
  const text = normalizeText(raw).trim();
  return /^(nao|nenhum|nenhuma|nada|sem|nao havera|nao tera|nao precisa|nao se aplica|n\/a|na)\b/.test(text);
}

export function isUnknownAnswer(raw: string): boolean {
  const text = normalizeText(raw).trim();
  return /^(nao sei|ainda nao sei|nao defini|a definir|talvez|depois|pular|sem certeza|indefinido)\b/.test(text);
}
