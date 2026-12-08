import { useState } from "react";
import { Puzzle, Check } from "lucide-react";
import type { Journey, Requirement, Role, UseCase } from "../../../shared/schema";
import { priorities, requirementTypes } from "../../../shared/schema";
import { requirementPrefixes, statusLabels } from "../../../shared/methodology";
import { patterns } from "../../../shared/patterns";
import { nextCode } from "../../../shared/ids";
import { Badge, Button, Card, Modal, Select, Tabs } from "../../components/ui";
import { CollectionEditor, PriorityBadge } from "../../components/CollectionEditor";
import { useProject } from "../ProjectContext";
import { GenerateButton, PhaseHeader } from "../common";

type Tab = "requirements" | "roles" | "journeys" | "usecases";

const typeLabels = statusLabels.requirementType as Record<string, string>;
const priorityOptions = priorities.map((p) => ({ value: p, label: (statusLabels.priority as Record<string, string>)[p] }));

export default function Requirements() {
  const { spec, update, readOnly, action, busy } = useProject();
  const [tab, setTab] = useState<Tab>("requirements");
  const [type, setType] = useState("all");
  const [patternsOpen, setPatternsOpen] = useState(false);
  const roleOptions = spec.roles.filter((r) => r.status !== "discarded").map((r) => ({ value: r.id, label: r.name }));
  const featureOptions = spec.features.filter((f) => f.status !== "discarded").map((f) => ({ value: f.id, label: `${f.id} ${f.name}` }));
  const reqOptions = spec.requirements.filter((r) => r.status !== "discarded").map((r) => ({ value: r.id, label: `${r.id} ${r.title}` }));
  const applied = new Set(spec.modules.map((m) => m.name.toLowerCase()));

  return (
    <div>
      <PhaseHeader phase="scope" title="Requisitos e escopo" description="Requisitos funcionais e não funcionais com IDs rastreáveis, perfis de acesso, jornadas e casos de uso. Itens sugeridos só valem depois de aprovados." actions={
        <>
          <Button variant="outline" icon={<Puzzle className="size-4" />} disabled={readOnly} onClick={() => setPatternsOpen(true)}>Biblioteca de padrões</Button>
          <GenerateButton label="Gerar critérios de aceite" path="generate/acceptance" variant="primary" />
        </>
      } />
      <Tabs className="mb-5" value={tab} onChange={setTab} tabs={[
        { id: "requirements", label: "Requisitos", count: spec.requirements.filter((r) => r.status !== "discarded").length },
        { id: "roles", label: "Perfis de usuário", count: spec.roles.length },
        { id: "journeys", label: "Jornadas", count: spec.journeys.length },
        { id: "usecases", label: "Casos de uso", count: spec.useCases.length },
      ]} />
      {tab === "requirements" && (
        <CollectionEditor<Requirement>
          items={type === "all" ? spec.requirements : spec.requirements.filter((r) => r.type === type)}
          noun="requisito"
          disabled={readOnly}
          mutate={(fn, s) => update((d) => {
            if (type === "all") return fn(d.requirements);
            const subset = d.requirements.filter((r) => r.type === type);
            const before = new Set(subset);
            fn(subset);
            const kept = new Set(subset);
            d.requirements = d.requirements.filter((r) => !before.has(r) || kept.has(r));
            for (const r of subset) if (!before.has(r)) d.requirements.push(r);
          }, s)}
          create={() => {
            const t = (type === "all" ? "functional" : type) as Requirement["type"];
            return { id: nextCode(requirementPrefixes[t], spec.requirements.map((r) => r.id)), type: t, title: "", description: "", rationale: "", priority: "P1", status: "draft", source: "user", roleIds: [], featureIds: [], acceptanceCriteria: [] };
          }}
          title={(r) => r.title}
          subtitle={(r) => typeLabels[r.type]}
          badges={(r) => <PriorityBadge p={r.priority} />}
          filterFn={(r, q) => `${r.id} ${r.title} ${r.description}`.toLowerCase().includes(q)}
          extraFilters={<Select value={type} onChange={(e) => setType(e.target.value)} className="w-auto py-2 text-sm" aria-label="Filtrar por tipo" options={[{ value: "all", label: "Todos os tipos" }, ...requirementTypes.map((t) => ({ value: t, label: `${typeLabels[t]} (${spec.requirements.filter((r) => r.type === t).length})` }))]} />}
          emptyTitle="Nenhum requisito ainda"
          emptyDescription="Consolide a descoberta, aplique um padrão da biblioteca ou adicione manualmente."
          fields={[
            { key: "title", label: "Título", type: "text", full: true },
            { key: "type", label: "Tipo", type: "select", options: requirementTypes.map((t) => ({ value: t, label: typeLabels[t] })) },
            { key: "priority", label: "Prioridade", type: "select", options: priorityOptions },
            { key: "description", label: "Descrição", type: "textarea", rows: 3 },
            { key: "rationale", label: "Justificativa", type: "textarea" },
            { key: "acceptanceCriteria", label: "Critérios de aceite", type: "list", placeholder: "Dado... quando... então..." },
            { key: "roleIds", label: "Perfis envolvidos", type: "refs", options: roleOptions },
            { key: "featureIds", label: "Funcionalidades relacionadas", type: "refs", options: featureOptions },
          ]}
        />
      )}
      {tab === "roles" && (
        <CollectionEditor<Role>
          items={spec.roles}
          noun="perfil"
          disabled={readOnly}
          mutate={(fn, s) => update((d) => fn(d.roles), s)}
          create={() => ({ id: nextCode("PER", spec.roles.map((r) => r.id), 2), name: "", description: "", permissions: [], restrictions: [], status: "draft", source: "user" })}
          title={(r) => r.name}
          subtitle={(r) => `${r.permissions.length} permissões`}
          emptyTitle="Nenhum perfil definido"
          emptyDescription="Perfis definem quem usa o sistema e o que cada um pode fazer."
          fields={[
            { key: "name", label: "Nome", type: "text" },
            { key: "description", label: "Descrição", type: "textarea" },
            { key: "permissions", label: "Permissões", type: "list", placeholder: "Ex.: criar pedidos" },
            { key: "restrictions", label: "Restrições", type: "list", placeholder: "Ex.: não vê dados de outras unidades" },
          ]}
        />
      )}
      {tab === "journeys" && (
        <CollectionEditor<Journey>
          items={spec.journeys}
          noun="jornada"
          disabled={readOnly}
          mutate={(fn, s) => update((d) => fn(d.journeys), s)}
          create={() => ({ id: nextCode("JOR", spec.journeys.map((j) => j.id)), name: "", roleId: roleOptions[0]?.value ?? "", goal: "", steps: [], painPoints: [], status: "draft" })}
          title={(j) => j.name}
          subtitle={(j) => spec.roles.find((r) => r.id === j.roleId)?.name ?? "Sem perfil"}
          emptyTitle="Nenhuma jornada"
          emptyDescription="Descreva o caminho de cada perfil até atingir seu objetivo."
          fields={[
            { key: "name", label: "Nome", type: "text" },
            { key: "roleId", label: "Perfil", type: "select", options: [{ value: "", label: "Sem perfil" }, ...roleOptions] },
            { key: "goal", label: "Objetivo", type: "textarea" },
            { key: "steps", label: "Etapas", type: "list" },
            { key: "painPoints", label: "Dores e pontos de atenção", type: "list" },
          ]}
        />
      )}
      {tab === "usecases" && (
        <CollectionEditor<UseCase>
          items={spec.useCases}
          noun="caso de uso"
          disabled={readOnly}
          mutate={(fn, s) => update((d) => fn(d.useCases), s)}
          create={() => ({ id: nextCode("UC", spec.useCases.map((u) => u.id)), name: "", actor: "", preconditions: [], mainFlow: [], alternativeFlows: [], postconditions: [], requirementIds: [], status: "draft" })}
          title={(u) => u.name}
          subtitle={(u) => u.actor}
          emptyTitle="Nenhum caso de uso"
          fields={[
            { key: "name", label: "Nome", type: "text" },
            { key: "actor", label: "Ator", type: "text" },
            { key: "preconditions", label: "Pré-condições", type: "list" },
            { key: "mainFlow", label: "Fluxo principal", type: "list" },
            { key: "alternativeFlows", label: "Fluxos alternativos", type: "list" },
            { key: "postconditions", label: "Pós-condições", type: "list" },
            { key: "requirementIds", label: "Requisitos atendidos", type: "refs", options: reqOptions },
          ]}
        />
      )}
      <Modal open={patternsOpen} onClose={() => setPatternsOpen(false)} title="Biblioteca de padrões" size="lg">
        <p className="mb-4 text-sm text-fg-2">Padrões recorrentes adicionam requisitos, funcionalidades, entidades e regras como sugestões. Itens que já existem com o mesmo nome não são duplicados.</p>
        <div className="grid gap-3 md:grid-cols-2">
          {patterns.map((p) => {
            const done = applied.has(p.module.toLowerCase());
            return (
              <Card key={p.id} className="flex flex-col gap-2 p-4">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-semibold text-white">{p.name}</span>
                  <Badge>{p.category}</Badge>
                </div>
                <p className="text-xs text-fg-2">{p.description}</p>
                <div className="text-[11px] text-fg-3">{p.requirements.length} requisitos · {p.features.length} funcionalidades · {p.entities.length} entidades · {p.rules.length} regras</div>
                <div className="mt-auto flex justify-end">
                  <Button size="sm" variant={done ? "subtle" : "primary"} loading={busy === `patterns/${p.id}`} icon={done ? <Check className="size-3.5" /> : undefined} onClick={async () => { const r = await action(`patterns/${p.id}`); if (r) setPatternsOpen(false); }}>{done ? "Aplicar novamente" : "Aplicar"}</Button>
                </div>
              </Card>
            );
          })}
        </div>
      </Modal>
    </div>
  );
}
