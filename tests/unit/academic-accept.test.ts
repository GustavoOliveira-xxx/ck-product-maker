import { describe, expect, it } from "vitest";
import { emptySpec, parseSpec, type ProjectSpec } from "../../src/shared/schema";
import { startDiscovery, answerTurn, nextDimension, detectRisks, buildContext } from "../../src/shared/discovery/engine";
import { proposeArchitecture, proposeRoadmap, synthesizeDiscovery } from "../../src/shared/engineering";
import { acceptAllPending, pendingAcceptance } from "../../src/shared/acceptance";
import { paidServices } from "../../src/shared/academic";
import { auditSpec } from "../../src/shared/audit";
import { claudeDoc, requirementsDoc } from "../../src/shared/docs/generators";
import { deliveryPrompt } from "../../src/shared/delivery";

function project(academic: boolean): ProjectSpec {
  const base = emptySpec();
  if (academic) base.profile = { ...base.profile, kind: "academic", zeroCost: true, solo: true, deadline: "banca em novembro" };
  let spec = startDiscovery(base, "blank", "Sistema para clínicas agendarem consultas, enviarem lembretes por WhatsApp e controlarem pagamentos.");
  spec = answerTurn(spec, "blank", "Agendar consultas; enviar lembretes por WhatsApp; controlar pagamentos", "core_features").spec;
  return spec;
}

const ctx = (spec: ProjectSpec) => ({ project: { id: "p", name: "TCC Clínica", revision: 1, templateId: "blank", updatedAt: "" }, spec, assets: [], generatedAt: "" });

describe("perfil TCC e custo zero", () => {
  it("projetos antigos recebem o perfil padrão", () => {
    const old = JSON.parse(JSON.stringify(emptySpec()));
    delete old.profile;
    expect(parseSpec(old).profile).toMatchObject({ kind: "product", zeroCost: false });
  });

  it("detecta TCC no texto e adapta sinais", () => {
    const spec = startDiscovery(emptySpec(), "blank", "Meu TCC é um sistema de agendamento para a clínica escola, sem gastar nada.");
    const s = buildContext(spec, "blank").signals;
    expect(s.flags.academic).toBe(true);
    expect(s.flags.lowBudget).toBe(true);
  });

  it("arquitetura só com planos gratuitos e serviços pagos simulados", () => {
    const free = proposeArchitecture(project(true), "blank").spec.architecture;
    expect(free.deployment).toMatch(/gratuit/i);
    expect(free.deployment).toMatch(/sem cartão de crédito/);
    expect(free.externalServices).toMatch(/modo de teste|simulad/);
    expect(free.integrations).toMatch(/WhatsApp: envio simulado/);
    expect(free.scalability).toMatch(/demonstração/);
    expect(free.stack.find((t) => t.layer === "Hospedagem")?.technology).toMatch(/gratuito/);
    const paid = proposeArchitecture(project(false), "blank").spec.architecture;
    expect(paid.deployment).not.toMatch(/sem cartão/);
  });

  it("riscos, roadmap, requisitos e perguntas falam a língua do TCC", () => {
    const spec = project(true);
    const risks = detectRisks(buildContext(spec, "blank").signals).map((r) => r.id);
    expect(risks).toEqual(expect.arrayContaining(["RSK-academic-scope", "RSK-free-tier"]));
    expect(risks).not.toContain("RSK-payments");
    const synth = synthesizeDiscovery(spec, "blank").spec;
    expect(synth.requirements.some((r) => r.type === "constraint" && /Custo zero/.test(r.title))).toBe(true);
    expect(proposeRoadmap(synth).spec.roadmap.strategy).toMatch(/banca/);
    const asked: string[] = [];
    let s = spec;
    for (let i = 0; i < 40; i++) {
      const n = nextDimension(s, "blank");
      if (!n) break;
      asked.push(n.dimension.id);
      if (n.dimension.id === "scale") expect(n.question.text).toMatch(/apresentação/);
      s = { ...s, discovery: { ...s.discovery, skippedDimensions: [...s.discovery.skippedDimensions, n.dimension.id] } };
    }
    expect(asked).not.toContain("business_model");
  });

  it("documentos, prompts e auditoria levam o perfil", () => {
    const spec = proposeArchitecture(project(true), "blank").spec;
    expect(claudeDoc(ctx(spec))).toMatch(/Custo zero é obrigatório/);
    expect(requirementsDoc(ctx(spec))).toMatch(/Projeto acadêmico \(TCC\)/);
    expect(deliveryPrompt("claude-code", ctx(spec))).toMatch(/É um TCC/);
    expect(paidServices(spec)).toEqual([]);
    spec.architecture.deployment = "AWS EC2 com RDS";
    expect(auditSpec(spec, "blank").issues.some((i) => i.category === "Custo zero")).toBe(true);
  });
});

describe("aceitar todos", () => {
  it("aprova pendentes sem tocar em descartados e tópicos a definir", () => {
    const spec = synthesizeDiscovery(project(false), "blank").spec;
    spec.knowledge.push({ id: "K-X", dimension: "scale", statement: "Escala: a definir", status: "pending", source: "user", note: "", createdAt: "", updatedAt: "" });
    spec.features[0].status = "discarded";
    spec.decisions.push({ id: "DEC-X", title: "Rejeitada", description: "", rationale: "", alternatives: "", phase: "conception", status: "rejected", source: "user", createdAt: "", decidedAt: "" });
    const before = pendingAcceptance(spec);
    expect(before.total).toBeGreaterThan(0);
    const { total, counts } = acceptAllPending(spec);
    expect(total).toBe(before.total);
    expect(counts.features).toBe(spec.features.length - 1);
    expect(spec.features[0].status).toBe("discarded");
    expect(spec.features.slice(1).every((f) => f.status === "approved")).toBe(true);
    expect(spec.knowledge.find((k) => k.id === "K-X")?.status).toBe("pending");
    expect(spec.knowledge.filter((k) => k.status === "suggested" || k.status === "needs_validation")).toEqual([]);
    expect(spec.decisions.find((d) => d.id === "DEC-X")?.status).toBe("rejected");
    expect(pendingAcceptance(spec).total).toBe(0);
  });

  it("aceita só os grupos escolhidos", () => {
    const spec = synthesizeDiscovery(project(false), "blank").spec;
    const r = acceptAllPending(spec, ["requirements"]);
    expect(Object.keys(r.counts)).toEqual(["requirements"]);
    expect(spec.features.some((f) => f.status !== "approved")).toBe(true);
  });
});
