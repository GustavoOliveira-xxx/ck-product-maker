const ptBR = {
  "app.name": "CK Product Maker",
  "app.tagline": "Da ideia ao projeto pronto para IA",
  "app.by": "Uma plataforma CK Group",
  "nav.dashboard": "Dashboard",
  "nav.projects": "Meus projetos",
  "nav.new": "Novo projeto",
  "nav.identities": "Biblioteca de identidades",
  "nav.delivery": "AI Delivery Center",
  "nav.settings": "Configurações",
  "nav.logout": "Sair",
  "nav.search": "Buscar em todos os projetos",
  "section.overview": "Visão geral",
  "section.discovery": "Descoberta",
  "section.requirements": "Requisitos",
  "section.features": "Funcionalidades",
  "section.architecture": "Arquitetura",
  "section.data": "Modelagem",
  "section.ux": "UX/UI",
  "section.identity": "Identidade visual",
  "section.rules": "Regras e fluxos",
  "section.planning": "Planejamento",
  "section.validation": "Validação",
  "section.delivery": "Entrega para IA",
  "section.history": "Histórico",
  "action.save": "Salvar",
  "action.cancel": "Cancelar",
  "action.confirm": "Confirmar",
  "action.add": "Adicionar",
  "action.remove": "Remover",
  "action.edit": "Editar",
  "action.approve": "Aprovar",
  "action.discard": "Descartar",
  "action.restore": "Restaurar",
  "action.duplicate": "Duplicar",
  "action.export": "Exportar",
  "action.generate": "Gerar",
  "action.regenerate": "Gerar novamente",
  "action.close": "Fechar",
  "action.upload": "Enviar arquivo",
  "action.copy": "Copiar",
  "action.copied": "Copiado",
  "action.download": "Baixar",
  "action.open": "Abrir",
  "action.back": "Voltar",
  "action.next": "Avançar",
  "action.retry": "Tentar novamente",
  "save.saving": "Salvando...",
  "save.saved": "Salvo",
  "save.dirty": "Alterações não salvas",
  "save.error": "Falha ao salvar",
  "state.loading": "Carregando...",
  "state.empty": "Nada por aqui ainda.",
  "state.error": "Algo deu errado.",
  "engine.local": "Motor local",
  "engine.ai": "IA",
} as const;

export type MessageKey = keyof typeof ptBR;

const dictionaries: Record<string, Record<MessageKey, string>> = { "pt-BR": ptBR };
let locale = "pt-BR";

export function setLocale(l: string) {
  if (dictionaries[l]) locale = l;
}

export function t(key: MessageKey, vars?: Record<string, string | number>): string {
  let s = dictionaries[locale]?.[key] ?? ptBR[key] ?? key;
  if (vars) for (const [k, v] of Object.entries(vars)) s = s.replaceAll(`{${k}}`, String(v));
  return s;
}

export const dateFmt = new Intl.DateTimeFormat("pt-BR", { day: "2-digit", month: "short", year: "numeric" });
export const dateTimeFmt = new Intl.DateTimeFormat("pt-BR", { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" });

export function fmtDate(iso?: string | null) {
  if (!iso) return "-";
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? "-" : dateFmt.format(d);
}

export function fmtDateTime(iso?: string | null) {
  if (!iso) return "-";
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? "-" : dateTimeFmt.format(d);
}

export function timeAgo(iso?: string | null) {
  if (!iso) return "-";
  const diff = (Date.now() - new Date(iso).getTime()) / 1000;
  if (diff < 60) return "agora";
  if (diff < 3600) return `há ${Math.floor(diff / 60)} min`;
  if (diff < 86400) return `há ${Math.floor(diff / 3600)} h`;
  if (diff < 86400 * 30) return `há ${Math.floor(diff / 86400)} d`;
  return fmtDate(iso);
}

export function fmtBytes(n: number) {
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(0)} KB`;
  return `${(n / 1024 / 1024).toFixed(1)} MB`;
}
