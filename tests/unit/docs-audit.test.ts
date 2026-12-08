import { describe, expect, it } from "vitest";
import { emptySpec } from "../../src/shared/schema";
import { startDiscovery, answerTurn } from "../../src/shared/discovery/engine";
import { proposeArchitecture, proposeDataModel, proposeFlows, proposeRoadmap, proposeUx, synthesizeDiscovery } from "../../src/shared/engineering";
import { auditSpec } from "../../src/shared/audit";
import { generateAll, ddl } from "../../src/shared/docs/generators";
import { deliveryPrompt, deliveryTargets } from "../../src/shared/delivery";
import { applyPattern, patterns } from "../../src/shared/patterns";
import { contrastRatio, designTokens, generateIdentity, identityContrastIssues } from "../../src/shared/identity";

function full() {
  let spec = startDiscovery(emptySpec(), "blank", "Sistema para clínicas agendarem consultas e controlarem pagamentos.");
  spec = answerTurn(spec, "blank", "Agendar consultas; controlar pagamentos", "core_features").spec;
  spec = synthesizeDiscovery(spec, "blank").spec;
  spec = proposeArchitecture(spec, "blank").spec;
  spec = proposeDataModel(spec, "blank").spec;
  spec = proposeUx(spec, "blank").spec;
  spec = proposeFlows(spec).spec;
  spec = proposeRoadmap(spec).spec;
  spec.identity = generateIdentity(spec, { personality: ["Confiável"] });
  return spec;
}
const ctx = (spec: ReturnType<typeof full>) => ({ project: { id: "p1", name: "Clínica", revision: 3, templateId: "blank", updatedAt: "2026-01-01T00:00:00.000Z" }, spec, assets: [] });

describe("auditoria", () => {
  it("projeto vazio tem pendências críticas e não está pronto", () => {
    const a = auditSpec(emptySpec(), "blank");
    expect(a.counts.critical).toBeGreaterThan(0);
    expect(a.ready).toBe(false);
    expect(a.score).toBeLessThan(50);
  });

  it("projeto especificado pontua mais", () => {
    expect(auditSpec(full(), "blank").score).toBeGreaterThan(auditSpec(emptySpec(), "blank").score);
  });
});

describe("documentos", () => {
  it("gera todos os entregáveis do framework com conteúdo real", () => {
    const docs = generateAll(ctx(full()));
    const paths = docs.map((d) => d.path);
    for (const p of ["project/01-project-vision.md", "project/02-requirements.md", "project/06-data-model.md", "project/10-validation-report.md", "identity/VISUAL_IDENTITY_BRIEF.md", "identity/VISUAL_DESIGN_AI_PROMPT.md", "identity/design-tokens.json", "ai-agents/CLAUDE.md", "ai-agents/AGENTS.md", "ai-agents/IMPLEMENTATION_GUIDE.md", "ai-agents/TASKS.md", "README.md"]) expect(paths).toContain(p);
    for (const d of docs) expect(d.content.length).toBeGreaterThan(200);
    expect(JSON.parse(docs.find((d) => d.path.endsWith("design-tokens.json"))!.content)).toHaveProperty("color");
  });

  it("não usa travessão nos documentos gerados", () => {
    for (const d of generateAll(ctx(full()))) expect(d.content.includes("\u2014")).toBe(false);
  });

  it("respeita edição manual de documento", () => {
    const spec = full();
    spec.docOverrides["vision"] = { content: "# Visão editada", editedAt: "2026-01-01T00:00:00.000Z" };
    const v = generateAll(ctx(spec)).find((d) => d.key === "vision")!;
    expect(v.edited).toBe(true);
    expect(v.content).toBe("# Visão editada");
  });

  it("gera SQL com chave primária", () => {
    const sql = ddl(full());
    expect(sql).toMatch(/CREATE TABLE/);
    expect(sql).toMatch(/PRIMARY KEY/);
  });
});

describe("entrega", () => {
  it("cada destino tem prompt próprio sem prometer compatibilidade perfeita", () => {
    const c = ctx(full());
    for (const t of deliveryTargets) {
      const p = deliveryPrompt(t.id, c);
      expect(p.length).toBeGreaterThan(300);
      expect(p.toLowerCase()).not.toMatch(/100% compat|compatibilidade perfeita|garantid[ao] compat/);
    }
    expect(deliveryPrompt("claude-code", c)).toMatch(/CLAUDE\.md/);
    expect(deliveryPrompt("codex", c)).toMatch(/AGENTS\.md/);
  });
});

describe("padrões", () => {
  it("aplica padrão como sugestão e não duplica", () => {
    const once = applyPattern(emptySpec(), patterns[0].id);
    expect(once.added.requirements).toBeGreaterThan(0);
    expect(once.spec.requirements.every((r) => r.status === "suggested")).toBe(true);
    const twice = applyPattern(once.spec, patterns[0].id);
    expect(twice.added.requirements).toBe(0);
    expect(twice.spec.requirements.length).toBe(once.spec.requirements.length);
  });
});

describe("identidade", () => {
  it("gera paleta válida com contraste adequado e tokens", () => {
    const id = generateIdentity(emptySpec(), { personality: ["Premium"], dark: true });
    for (const c of [...id.primary, ...id.neutral]) expect(c.hex).toMatch(/^#[0-9a-f]{6}$/i);
    expect(identityContrastIssues(id)).toEqual([]);
    expect(designTokens(id)).toHaveProperty("color");
    expect(contrastRatio("#000000", "#ffffff")).toBeCloseTo(21, 0);
  });
});
