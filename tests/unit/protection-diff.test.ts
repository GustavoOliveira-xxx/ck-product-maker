import { describe, expect, it } from "vitest";
import { emptySpec } from "../../src/shared/schema";
import { findApprovalViolations } from "../../src/shared/protection";
import { diffStats, lineDiff, changedSections } from "../../src/shared/diff";

function withReq() {
  const s = emptySpec();
  s.requirements.push({ id: "RF-001", type: "functional", title: "Login", description: "", rationale: "", priority: "P0", status: "approved", source: "user", roleIds: [], featureIds: [], acceptanceCriteria: [] });
  s.requirements.push({ id: "RF-002", type: "functional", title: "Rascunho", description: "", rationale: "", priority: "P1", status: "draft", source: "user", roleIds: [], featureIds: [], acceptanceCriteria: [] });
  return s;
}

describe("proteção de aprovados", () => {
  it("acusa alteração e remoção de item aprovado", () => {
    const before = withReq();
    const mod = structuredClone(before);
    mod.requirements[0].title = "Login alterado";
    expect(findApprovalViolations(before, mod)).toEqual([expect.objectContaining({ collection: "requirements", id: "RF-001", change: "modified" })]);
    const rem = structuredClone(before);
    rem.requirements.splice(0, 1);
    expect(findApprovalViolations(before, rem)).toEqual([expect.objectContaining({ id: "RF-001", change: "removed" })]);
  });

  it("permite editar itens não aprovados livremente", () => {
    const before = withReq();
    const after = structuredClone(before);
    after.requirements[1].title = "Outro";
    after.requirements.push({ ...after.requirements[1], id: "RF-003" });
    expect(findApprovalViolations(before, after)).toEqual([]);
  });

  it("protege a identidade visual aprovada", () => {
    const before = emptySpec();
    before.identity.approved = true;
    const after = structuredClone(before);
    after.identity.headingFont = "Outra";
    expect(findApprovalViolations(before, after)[0]?.collection).toBe("identity");
  });
});

describe("diff", () => {
  it("calcula linhas adicionadas e removidas", () => {
    const lines = lineDiff("a\nb\nc", "a\nB\nc\nd");
    expect(diffStats(lines)).toEqual({ added: 2, removed: 1 });
    expect(lines.filter((l) => l.type === "same").map((l) => l.text)).toEqual(["a", "c"]);
  });

  it("lista seções alteradas", () => {
    expect(changedSections({ a: 1, b: [1] }, { a: 1, b: [2], c: 0 })).toEqual(["b", "c"]);
  });
});
