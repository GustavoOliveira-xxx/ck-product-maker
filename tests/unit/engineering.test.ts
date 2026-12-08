import { describe, expect, it } from "vitest";
import { emptySpec, type ProjectSpec } from "../../src/shared/schema";
import { startDiscovery, answerTurn } from "../../src/shared/discovery/engine";
import { findDependencyCycles, ideaActions, proposeArchitecture, proposeDataModel, proposeFlows, proposeRoadmap, proposeUx, synthesizeDiscovery, topoOrder } from "../../src/shared/engineering";

function discovered(): ProjectSpec {
  let spec = startDiscovery(emptySpec(), "blank", "Sistema para clínicas agendarem consultas e controlarem pagamentos.");
  spec = answerTurn(spec, "blank", "Agendar consultas; enviar lembretes por WhatsApp; controlar pagamentos", "core_features").spec;
  spec = answerTurn(spec, "blank", "PostgreSQL e React são obrigatórios", "tech_preferences").spec;
  return spec;
}

describe("ideaActions", () => {
  it("extrai ações com verbos encadeados", () => {
    expect(ideaActions("Quero um sistema para pequenas clínicas agendarem consultas, enviarem lembretes por WhatsApp e controlarem pagamentos.")).toEqual(["Agendar consultas", "Enviar lembretes por WhatsApp", "Controlar pagamentos"]);
  });
});

describe("consolidação", () => {
  it("gera requisitos RF rastreáveis e funcionalidades sugeridas", () => {
    const { spec, report } = synthesizeDiscovery(discovered(), "blank");
    const rf = spec.requirements.filter((r) => r.type === "functional");
    expect(rf.length).toBeGreaterThanOrEqual(3);
    expect(rf.every((r) => /^RF-\d{3}$/.test(r.id))).toBe(true);
    expect(spec.features.length).toBeGreaterThanOrEqual(3);
    expect(spec.features.every((f) => f.status === "suggested")).toBe(true);
    expect(spec.features.every((f) => f.requirementIds.length === 1)).toBe(true);
    expect(report.added.features).toBe(spec.features.length);
  });

  it("deriva funcionalidades da ideia quando o tópico ainda não foi respondido", () => {
    const spec = startDiscovery(emptySpec(), "blank", "Plataforma para escolas gerenciarem matrículas, notas e frequência.");
    const out = synthesizeDiscovery(spec, "blank").spec;
    expect(out.features.map((f) => f.name)).toEqual(expect.arrayContaining(["Gerenciar matrículas", "Gerenciar notas", "Gerenciar frequência"]));
  });

  it("é idempotente e não altera itens aprovados", () => {
    const first = synthesizeDiscovery(discovered(), "blank").spec;
    first.features[0].status = "approved";
    first.features[0].goal = "Objetivo escrito pelo usuário.";
    const second = synthesizeDiscovery(first, "blank").spec;
    expect(second.features.length).toBe(first.features.length);
    expect(second.features[0].goal).toBe("Objetivo escrito pelo usuário.");
    expect(second.features[0].status).toBe("approved");
  });
});

describe("geradores", () => {
  it("arquitetura respeita tecnologias obrigatórias e campos do usuário", () => {
    const base = synthesizeDiscovery(discovered(), "blank").spec;
    base.architecture.backend = "Backend definido pelo usuário";
    const { spec } = proposeArchitecture(base, "blank");
    expect(spec.architecture.backend).toBe("Backend definido pelo usuário");
    expect(spec.architecture.stack.some((t) => /PostgreSQL/.test(t.technology) && t.mandatory)).toBe(true);
    expect(spec.architecture.style).not.toBe("");
  });

  it("modelo de dados, UX, fluxos e roadmap são coerentes", () => {
    let spec = synthesizeDiscovery(discovered(), "blank").spec;
    spec = proposeDataModel(spec, "blank").spec;
    expect(spec.dataModel.entities.length).toBeGreaterThan(0);
    expect(spec.dataModel.entities.every((e) => e.attributes.some((a) => a.name === "id"))).toBe(true);
    for (const r of spec.dataModel.relationships) {
      expect(spec.dataModel.entities.some((e) => e.id === r.from)).toBe(true);
      expect(spec.dataModel.entities.some((e) => e.id === r.to)).toBe(true);
    }
    spec = proposeUx(spec, "blank").spec;
    expect(spec.ux.screens.length).toBeGreaterThan(0);
    spec = proposeFlows(spec).spec;
    expect(spec.flows.length).toBeGreaterThan(0);
    spec = proposeRoadmap(spec).spec;
    expect(spec.roadmap.epics.length).toBeGreaterThan(1);
    expect(findDependencyCycles(spec.roadmap.epics)).toEqual([]);
    const order = topoOrder(spec.roadmap.epics);
    const tasks = spec.roadmap.epics.flatMap((e) => e.stories.flatMap((s) => s.tasks));
    expect(order.length).toBe(tasks.length);
    for (const t of tasks) for (const d of t.dependencies) if (order.includes(d)) expect(order.indexOf(d)).toBeLessThan(order.indexOf(t.id));
  });

  it("detecta dependências circulares", () => {
    const spec = emptySpec();
    spec.roadmap.epics = [{ id: "EP-01", name: "E", goal: "", moduleId: "", order: 0, stories: [{ id: "US-001", asA: "", iWant: "", soThat: "", featureIds: [], acceptanceCriteria: [], priority: "P1", tasks: [
      { id: "T-001", title: "a", description: "", type: "backend", dependencies: ["T-002"], subtasks: [], doneCriteria: [], estimate: "", status: "todo" },
      { id: "T-002", title: "b", description: "", type: "backend", dependencies: ["T-001"], subtasks: [], doneCriteria: [], estimate: "", status: "todo" },
    ] }] }];
    expect(findDependencyCycles(spec.roadmap.epics).length).toBe(1);
  });
});
