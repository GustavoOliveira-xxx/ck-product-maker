import type { ProjectProfile, ProjectSpec } from "./schema";
import { normalizeText } from "./ids";

export const kindLabels: Record<ProjectProfile["kind"], string> = { product: "Produto real", academic: "TCC / acadêmico" };

export function isAcademic(spec: ProjectSpec) {
  return spec.profile.kind === "academic";
}

export function profileConstraints(profile: ProjectProfile): string[] {
  const out: string[] = [];
  if (profile.zeroCost) out.push("Custo zero: usar apenas ferramentas de código aberto e planos gratuitos, sem cartão de crédito e sem cobrança por uso.");
  if (profile.kind === "academic") {
    out.push("Projeto acadêmico (TCC): escala de demonstração, escopo que caiba no prazo e funcionalidades que possam ser apresentadas à banca.");
    out.push("Serviços pagos (pagamento real, WhatsApp, SMS) são simulados ou usados em modo de teste.");
  }
  if (profile.solo) out.push("Desenvolvido por uma pessoa: evitar ferramentas que exigem equipe de operação e priorizar o que pode ser mantido sozinho.");
  if (profile.deadline.trim()) out.push(`Prazo: ${profile.deadline.trim()}.`);
  return out;
}

export function profileLines(spec: ProjectSpec): string[] {
  const p = spec.profile;
  if (p.kind === "product" && !p.zeroCost && !p.solo) return [];
  const lines = [`Tipo: ${kindLabels[p.kind]}${p.zeroCost ? ", custo zero" : ""}${p.solo ? ", desenvolvido por uma pessoa" : ""}.`];
  if (p.institution.trim() || p.course.trim()) lines.push(`Instituição e curso: ${[p.institution.trim(), p.course.trim()].filter(Boolean).join(", ")}.`);
  if (p.advisor.trim()) lines.push(`Orientação: ${p.advisor.trim()}.`);
  if (p.deadline.trim()) lines.push(`Prazo: ${p.deadline.trim()}.`);
  if (p.notes.trim()) lines.push(`Observações: ${p.notes.trim()}`);
  return lines;
}

export function agentRules(spec: ProjectSpec): string[] {
  const p = spec.profile;
  const out: string[] = [];
  if (p.zeroCost) out.push("Custo zero é obrigatório: use somente bibliotecas de código aberto e serviços com plano gratuito que não peçam cartão de crédito. Se algo exigir pagamento, proponha uma alternativa gratuita ou simule a integração e registre a decisão.");
  if (p.kind === "academic") out.push("É um TCC: mantenha a arquitetura simples de explicar à banca, a escala é de demonstração, inclua dados de exemplo para a apresentação e não implemente cobrança real.");
  if (p.solo) out.push("Uma pessoa vai manter o código: prefira soluções com pouca configuração e pouca operação.");
  return out;
}

const paid: Array<[RegExp, string]> = [
  [/\baws\b|\bamazon web services\b|\bec2\b|\brds\b/, "AWS"],
  [/\bazure\b/, "Azure"],
  [/\bgoogle cloud\b|\bgcp\b/, "Google Cloud"],
  [/\btwilio\b/, "Twilio"],
  [/\bwhatsapp (business )?api\b|\bapi (oficial )?do whatsapp\b/, "API do WhatsApp"],
  [/\bses\b/, "Amazon SES"],
  [/\bheroku\b/, "Heroku"],
  [/\bpusher\b/, "Pusher"],
  [/\bfly\.io\b|\brailway\b/, "Fly.io ou Railway"],
];

export function paidServices(spec: ProjectSpec): string[] {
  const a = spec.architecture;
  const text = normalizeText([a.deployment, a.externalServices, a.integrations, a.fileStorage, a.observability, ...a.stack.filter((x) => x.status !== "discarded").map((x) => x.technology)].join(" \n "));
  return paid.filter(([re]) => re.test(text)).map(([, label]) => label);
}
