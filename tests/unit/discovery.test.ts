import { describe, expect, it } from "vitest";
import { emptySpec } from "../../src/shared/schema";
import { answerTurn, computeCompleteness, revisitTurn, skipTurn, startDiscovery } from "../../src/shared/discovery/engine";
import { extractSignals } from "../../src/shared/discovery/lexicon";

const idea = "Sistema web para escolas particulares gerenciarem matrículas, notas e frequência. Cada escola terá seus próprios dados.";

describe("motor de descoberta", () => {
  it("inicia com a ideia registrada e uma pergunta contextual", () => {
    const spec = startDiscovery(emptySpec(), "blank", idea);
    expect(spec.knowledge.some((k) => k.dimension === "idea" && k.status === "confirmed")).toBe(true);
    const last = spec.discovery.messages.at(-1)!;
    expect(last.role).toBe("assistant");
    expect(last.content.length).toBeGreaterThan(10);
    expect(spec.discovery.currentDimension).not.toBe("");
  });

  it("registra a resposta como conhecimento confirmado e avança", () => {
    const s0 = startDiscovery(emptySpec(), "blank", idea);
    const dim = s0.discovery.currentDimension;
    const r = answerTurn(s0, "blank", "Diretores, secretaria, professores e pais.", dim);
    expect(r.spec.knowledge.some((k) => k.dimension === dim && k.statement.includes("Diretores") && k.status === "confirmed")).toBe(true);
    expect(r.spec.discovery.coveredDimensions).toContain(dim);
    expect(r.reply.role).toBe("assistant");
    expect(computeCompleteness(r.spec, "blank")).toBeGreaterThan(computeCompleteness(s0, "blank"));
  });

  it("nunca transforma inferências em itens confirmados", () => {
    const s0 = startDiscovery(emptySpec(), "blank", idea);
    const r = answerTurn(s0, "blank", "Pais acessam pelo celular e professores lançam notas.", s0.discovery.currentDimension);
    const inferred = r.spec.knowledge.filter((k) => k.source !== "user");
    for (const k of inferred) expect(["needs_validation", "suggested", "pending"]).toContain(k.status);
  });

  it("pular marca o tópico como pendente e revisitar permite voltar", () => {
    const s0 = startDiscovery(emptySpec(), "blank", idea);
    const dim = s0.discovery.currentDimension;
    const skipped = skipTurn(s0, "blank").spec;
    expect(skipped.discovery.skippedDimensions).toContain(dim);
    const back = revisitTurn(skipped, "blank", dim).spec;
    expect(back.discovery.currentDimension).toBe(dim);
    expect(back.discovery.skippedDimensions).not.toContain(dim);
  });
});

describe("léxico", () => {
  it("detecta perfis e multiempresa", () => {
    const s = extractSignals("Cada escola terá seus dados. Professores lançam notas e pais acompanham.");
    expect(s.roles).toEqual(expect.arrayContaining(["Professor", "Responsável"]));
    expect(s.flags.multiTenant).toBe(true);
  });

  it("não confunde organização cliente com perfil de usuário", () => {
    expect(extractSignals("Cada escola é um cliente separado.").roles).not.toContain("Cliente");
    expect(extractSignals("Os clientes fazem pedidos pelo app.").roles).toContain("Cliente");
  });
});
