import { agentRules } from "./academic";
import type { DocContext } from "./docs/generators";
import { auditSpec } from "./audit";

export const deliveryTargets = [
  { id: "claude-code", label: "Claude Code", file: "ai-agents/prompts/claude-code.md", kind: "code", note: "Usa CLAUDE.md na raiz do repositório. Copie ai-agents/CLAUDE.md para a raiz do projeto de código." },
  { id: "codex", label: "Codex", file: "ai-agents/prompts/codex.md", kind: "code", note: "Usa AGENTS.md na raiz do repositório. Verifique a versão da ferramenta para particularidades de leitura." },
  { id: "generic", label: "Agentes de programação genéricos", file: "ai-agents/prompts/generic-agent.md", kind: "code", note: "Formato neutro em Markdown, aplicável a outros agentes. Ajuste conforme a ferramenta." },
  { id: "design-ai", label: "IA de design de interface", file: "ai-agents/prompts/design-ai.md", kind: "design", note: "Para ferramentas de design de UI. Anexe as referências de identity/references/ quando a ferramenta permitir." },
  { id: "image-ai", label: "IA de geração de imagens", file: "ai-agents/prompts/image-ai.md", kind: "image", note: "Para ferramentas externas de geração de imagem. O CK Product Maker não gera imagens internamente." },
] as const;

export type DeliveryTargetId = (typeof deliveryTargets)[number]["id"];

const live = <T extends { status: string }>(l: T[]) => l.filter((x) => x.status !== "discarded");

function readiness(ctx: DocContext): string {
  const a = auditSpec(ctx.spec, ctx.project.templateId);
  if (a.counts.critical > 0) return `ATENÇÃO: a especificação ainda tem ${a.counts.critical} pendência(s) crítica(s) (ver project/10-validation-report.md). Não implemente as partes afetadas sem confirmar com o responsável.`;
  return `Especificação auditada: pontuação ${a.score}/100, sem pendências críticas.`;
}

function codePrompt(ctx: DocContext, tool: string, instructionFile: string): string {
  const { spec } = ctx;
  const mvp = live(spec.features).filter((f) => f.release === "mvp");
  return [
    `# Prompt para ${tool}: ${ctx.project.name}`,
    "",
    `> Gerado pelo CK Product Maker. Este modelo segue as convenções conhecidas de ${tool}; confirme detalhes na documentação atual da ferramenta.`,
    "",
    "```text",
    `Você vai implementar "${spec.vision.name || ctx.project.name}" a partir do pacote de especificação nesta pasta.`,
    "",
    `1. Leia ${instructionFile}, README.md e os documentos de project/ e identity/ na ordem indicada no README.`,
    "2. Antes de escrever código, resuma o que entendeu do escopo do MVP, da arquitetura e das regras de negócio, e liste dúvidas.",
    "3. Implemente seguindo ai-agents/TASKS.md na ordem, respeitando dependências. Uma tarefa por vez, com testes.",
    "4. Use identity/design-tokens.json como fonte única de cores, tipografia e raios.",
    "5. Não invente requisitos, telas, integrações ou regras que não estejam na especificação. Se algo estiver ambíguo, pergunte.",
    "6. Não altere decisões aprovadas sem justificar e registrar.",
    "7. Não use dados falsos como se fossem persistidos e não deixe botões sem ação.",
    "8. Nunca coloque chaves de API no código ou no frontend.",
    "9. Ao final de cada tarefa: lint, typecheck e testes passando; critérios de aceitação verificados; TASKS.md atualizado.",
    ...agentRules(spec).map((r, i) => `${10 + i}. ${r}`),
    "",
    `Escopo do MVP: ${mvp.map((f) => `${f.id} ${f.name}`).join("; ") || "ver project/03-product-scope.md"}.`,
    readiness(ctx),
    ...(spec.delivery.extraInstructions ? ["", "Instruções adicionais:", spec.delivery.extraInstructions] : []),
    "```",
    "",
  ].join("\n");
}

function designPrompt(ctx: DocContext): string {
  const { spec } = ctx;
  const id = spec.identity;
  const screens = live(spec.ux.screens);
  const colors = [...id.primary, ...id.secondary, ...id.accent, ...id.neutral].map((c) => `${c.name} ${c.hex}${c.role ? ` (${c.role})` : ""}`);
  return [
    `# Prompt para IA de design de interface: ${ctx.project.name}`,
    "",
    "> Modelo genérico para ferramentas de design de UI. Anexe os arquivos de identity/references/ quando a ferramenta aceitar imagens.",
    "",
    "```text",
    `Crie o design de interface do produto "${spec.vision.name || ctx.project.name}".`,
    `Contexto: ${spec.vision.solution || spec.vision.problem || "ver 01-project-vision.md"}`,
    `Público: ${spec.vision.audience || "-"}`,
    `Conceito visual: ${id.concept || "-"}`,
    `Personalidade: ${id.personality.join(", ") || "-"}`,
    `Cores: ${colors.join("; ") || "ver identity/design-tokens.json"}`,
    `Tipografia: títulos ${id.headingFont || "-"}, texto ${id.bodyFont || "-"}`,
    `Raio de borda: ${id.radius}px. Botões: ${id.buttonStyle || "-"}. Cartões: ${id.cardStyle || "-"}`,
    `Navegação: ${spec.ux.navigation || "-"}`,
    `Acessibilidade: ${spec.ux.accessibility || "WCAG 2.2 AA"}`,
    "",
    "Telas:",
    ...screens.map((s) => `- ${s.name}${s.route ? ` (${s.route})` : ""}: ${s.purpose}. Estados: carregando, vazio, erro.`),
    "",
    "Regras:",
    "- Use apenas as cores e fontes informadas.",
    "- Não altere o logotipo nem os personagens enviados como referência.",
    ...id.forbiddenElements.map((f) => `- Evite: ${f}`),
    "```",
    "",
  ].join("\n");
}

function imagePrompt(ctx: DocContext): string {
  const { spec } = ctx;
  const id = spec.identity;
  const blocks = id.characters.map((c) => [
    `## ${c.name} (${c.kind === "mascot" ? "mascote" : "personagem"})`,
    "",
    "```text",
    `${c.name}: ${c.description || c.role}`,
    `Estilo: ${c.artStyle || id.illustrationStyle || "-"}`,
    `Proporções: ${c.proportions || "-"}. Silhueta: ${c.silhouette || "-"}`,
    `Traços obrigatórios: ${c.traits.join(", ") || "-"}`,
    `Cores: ${c.colors.map((x) => `${x.name} ${x.hex}`).join(", ") || "-"}`,
    `Expressões possíveis: ${c.expressions.join(", ") || "-"}`,
    `Poses possíveis: ${c.poses.join(", ") || "-"}`,
    `Nunca: ${c.forbiddenUses.join("; ") || "alterar traços, cores ou proporções"}`,
    "Use as imagens de referência anexadas como fonte da verdade. Preserve fielmente a aparência.",
    "```",
    "",
  ].join("\n"));
  return [
    `# Prompt para IA de geração de imagens: ${ctx.project.name}`,
    "",
    "> O CK Product Maker não gera imagens. Use estes prompts em uma ferramenta externa, anexando as referências de identity/references/. Resultados variam entre ferramentas.",
    "",
    "## Direção de arte geral",
    "",
    "```text",
    `Direção de arte para "${spec.vision.name || ctx.project.name}": ${id.artDirection || id.concept || "-"}`,
    `Estilo de ilustração: ${id.illustrationStyle || "-"}`,
    `Paleta: ${[...id.primary, ...id.secondary, ...id.accent].map((c) => c.hex).join(", ") || "-"}`,
    `Texturas: ${id.textures || "-"}. Fundos: ${id.backgroundStyle || "-"}`,
    `Evitar: ${id.forbiddenElements.join("; ") || "-"}`,
    "```",
    "",
    ...(blocks.length ? blocks : ["_Nenhum personagem cadastrado._", ""]),
  ].join("\n");
}

export function deliveryPrompt(target: DeliveryTargetId, ctx: DocContext): string {
  switch (target) {
    case "claude-code":
      return codePrompt(ctx, "Claude Code", "CLAUDE.md (copie ai-agents/CLAUDE.md para a raiz do repositório)");
    case "codex":
      return codePrompt(ctx, "Codex", "AGENTS.md (copie ai-agents/AGENTS.md para a raiz do repositório)");
    case "generic":
      return codePrompt(ctx, "agentes de programação", "ai-agents/AGENTS.md");
    case "design-ai":
      return designPrompt(ctx);
    case "image-ai":
      return imagePrompt(ctx);
  }
}
