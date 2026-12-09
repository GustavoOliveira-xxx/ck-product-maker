import { useState } from "react";
import { Plus, Trash2, ArrowRight } from "lucide-react";
import type { BusinessRule, Flow, StateMachine } from "../../../shared/schema";
import { nextCode } from "../../../shared/ids";
import { Button, Card, EmptyState, Field, Input, ListEditor, Select, Tabs, cx } from "../../components/ui";
import { useCreateDialog } from "../../components/CreateDialog";
import { Markdown } from "../../components/ui/Markdown";
import { CollectionEditor } from "../../components/CollectionEditor";
import { useProject } from "../ProjectContext";
import { GenerateButton, PhaseHeader } from "../common";

const kindLabels: Record<Flow["kind"], string> = { main: "Principal", alternative: "Alternativo", exception: "Exceção", automation: "Automação", integration: "Integração" };
const mid = (v: string) => v.normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^A-Za-z0-9_]/g, "_") || "estado";

function MachineCard({ m, disabled, set, remove, flash }: { m: StateMachine; disabled: boolean; set: (fn: (x: StateMachine) => void, summary: string) => void; remove: () => void; flash?: boolean }) {
  const diagram = ["stateDiagram-v2", `  [*] --> ${mid(m.states[0] ?? "inicio")}`, ...m.transitions.filter((t) => t.from && t.to).map((t) => `  ${mid(t.from)} --> ${mid(t.to)} : ${t.event.replace(/:/g, " ").slice(0, 50) || "evento"}`)].join("\n");
  const stateOptions = m.states.map((s) => ({ value: s, label: s }));
  return (
    <Card id={`item-${m.id}`} className={cx("space-y-4", flash && "ring-2 ring-gold/60")}>
      <div className="flex items-center gap-3">
        <span className="font-mono text-xs text-gold">{m.id}</span>
        <Input value={m.entity} disabled={disabled} aria-label="Entidade" placeholder="Entidade" onChange={(e) => set((x) => { x.entity = e.target.value; }, `Máquina ${m.id}`)} />
        {!disabled && <Button size="sm" variant="ghost" aria-label="Remover máquina de estados" icon={<Trash2 className="size-3.5" />} onClick={remove} />}
      </div>
      <div className="grid gap-4 lg:grid-cols-2">
        <div>
          <div className="mb-2 text-xs font-medium uppercase tracking-[0.08em] text-fg-2">Estados</div>
          <ListEditor value={m.states} disabled={disabled} placeholder="Ex.: aguardando_pagamento" onChange={(v) => set((x) => { x.states = v; }, `Estados de ${m.entity}`)} />
          <div className="mb-2 mt-4 flex items-center justify-between">
            <span className="text-xs font-medium uppercase tracking-[0.08em] text-fg-2">Transições</span>
            {!disabled && <Button size="sm" variant="subtle" disabled={m.states.length < 2} icon={<Plus className="size-3.5" />} onClick={() => set((x) => { x.transitions.push({ from: x.states[0], to: x.states[1], event: "", guard: "" }); }, `Transição em ${m.entity}`)}>Transição</Button>}
          </div>
          <div className="space-y-2">
            {m.transitions.map((t, i) => (
              <div key={i} className="grid grid-cols-[1fr_auto_1fr_auto] items-center gap-1.5 rounded-xl p-2 hairline">
                <Select className="py-1.5 text-xs" disabled={disabled} value={t.from} aria-label="De" onChange={(e) => set((x) => { x.transitions[i].from = e.target.value; }, `Transição em ${m.entity}`)} options={stateOptions.some((o) => o.value === t.from) ? stateOptions : [{ value: t.from, label: t.from }, ...stateOptions]} />
                <ArrowRight className="size-3.5 text-fg-3" />
                <Select className="py-1.5 text-xs" disabled={disabled} value={t.to} aria-label="Para" onChange={(e) => set((x) => { x.transitions[i].to = e.target.value; }, `Transição em ${m.entity}`)} options={stateOptions.some((o) => o.value === t.to) ? stateOptions : [{ value: t.to, label: t.to }, ...stateOptions]} />
                {!disabled ? <Button size="sm" variant="ghost" aria-label="Remover transição" icon={<Trash2 className="size-3.5" />} onClick={() => set((x) => { x.transitions.splice(i, 1); }, `Transição removida em ${m.entity}`)} /> : <span />}
                <Input className="col-span-2 py-1.5 text-xs" disabled={disabled} value={t.event} placeholder="Evento" aria-label="Evento" onChange={(e) => set((x) => { x.transitions[i].event = e.target.value; }, `Transição em ${m.entity}`)} />
                <Input className="col-span-2 py-1.5 text-xs" disabled={disabled} value={t.guard} placeholder="Condição (opcional)" aria-label="Condição" onChange={(e) => set((x) => { x.transitions[i].guard = e.target.value; }, `Transição em ${m.entity}`)} />
              </div>
            ))}
          </div>
        </div>
        <div className="min-w-0">{m.states.length ? <Markdown content={"```mermaid\n" + diagram + "\n```"} /> : <p className="text-sm text-fg-3">Adicione estados para ver o diagrama.</p>}</div>
      </div>
    </Card>
  );
}

export default function Rules() {
  const { spec, update, readOnly } = useProject();
  const [tab, setTab] = useState<"rules" | "flows" | "states">("rules");
  const featOptions = spec.features.filter((f) => f.status !== "discarded").map((f) => ({ value: f.id, label: `${f.id} ${f.name}` }));
  const entityNames = spec.dataModel.entities.filter((e) => e.status !== "discarded").map((e) => e.name);
  const newMachine = useCreateDialog<StateMachine>(() => ({ id: nextCode("SM", spec.stateMachines.map((m) => m.id), 2), entity: "", states: [], transitions: [] }), (m) => update((d) => { d.stateMachines.push(m); }, `Nova máquina de estados: ${m.id}`));

  return (
    <div>
      <PhaseHeader phase="rules" title="Regras e fluxos" description="Regras de negócio com condição, ação e exceções, fluxos principais, alternativos e de exceção, automações e máquinas de estado." actions={<GenerateButton label="Propor fluxos e regras" path="generate/flows" confirm="Fluxos, regras e máquinas de estado novos entram como sugestão. Itens existentes não são alterados." />} />
      <Tabs className="mb-5" value={tab} onChange={setTab} tabs={[{ id: "rules", label: "Regras de negócio", count: spec.businessRules.filter((r) => r.status !== "discarded").length }, { id: "flows", label: "Fluxos", count: spec.flows.length }, { id: "states", label: "Máquinas de estado", count: spec.stateMachines.length }]} />
      {tab === "rules" && (
        <CollectionEditor<BusinessRule>
          items={spec.businessRules}
          noun="regra"
          disabled={readOnly}
          mutate={(fn, s) => update((d) => fn(d.businessRules), s)}
          create={() => ({ id: nextCode("RNG", spec.businessRules.map((b) => b.id)), title: "", description: "", condition: "", action: "", exceptions: "", featureIds: [], status: "draft", source: "user" })}
          title={(r) => r.title}
          filterFn={(r, q) => `${r.id} ${r.title} ${r.description} ${r.condition}`.toLowerCase().includes(q)}
          emptyTitle="Nenhuma regra de negócio"
          fields={[
            { key: "title", label: "Título", type: "text", full: true },
            { key: "description", label: "Descrição", type: "textarea" },
            { key: "condition", label: "Quando (condição)", type: "textarea" },
            { key: "action", label: "Então (ação)", type: "textarea" },
            { key: "exceptions", label: "Exceções", type: "textarea" },
            { key: "featureIds", label: "Funcionalidades afetadas", type: "refs", options: featOptions },
          ]}
        />
      )}
      {tab === "flows" && (
        <CollectionEditor<Flow>
          items={spec.flows}
          noun="fluxo"
          disabled={readOnly}
          mutate={(fn, s) => update((d) => fn(d.flows), s)}
          create={() => ({ id: nextCode("FL", spec.flows.map((f) => f.id)), name: "", kind: "main", trigger: "", actor: "", preconditions: [], steps: [], alternatives: [], exceptions: [], validations: [], postconditions: [], featureIds: [], status: "draft" })}
          title={(f) => f.name}
          subtitle={(f) => `${kindLabels[f.kind]} · ${f.steps.length} etapas`}
          emptyTitle="Nenhum fluxo"
          fields={[
            { key: "name", label: "Nome", type: "text" },
            { key: "kind", label: "Tipo", type: "select", options: Object.entries(kindLabels).map(([value, label]) => ({ value, label })) },
            { key: "trigger", label: "Gatilho", type: "text" },
            { key: "actor", label: "Ator", type: "text" },
            { key: "preconditions", label: "Pré-condições", type: "list" },
            { key: "steps", label: "Etapas", type: "list" },
            { key: "validations", label: "Validações", type: "list" },
            { key: "alternatives", label: "Caminhos alternativos", type: "list" },
            { key: "exceptions", label: "Exceções", type: "list" },
            { key: "postconditions", label: "Pós-condições", type: "list" },
            { key: "featureIds", label: "Funcionalidades", type: "refs", options: featOptions },
          ]}
        />
      )}
      {tab === "states" && (
        <div className="space-y-4">
          {!readOnly && (
            <div className="flex justify-end">
              <Button variant="primary" icon={<Plus className="size-4" />} onClick={newMachine.start}>Adicionar máquina de estados</Button>
            </div>
          )}
          {!spec.stateMachines.length && <EmptyState title="Nenhuma máquina de estados" description="Use para entidades com ciclo de vida, como pedidos, matrículas ou chamados." />}
          {spec.stateMachines.map((m) => (
            <MachineCard key={m.id} m={m} flash={newMachine.flash === m.id} disabled={readOnly} set={(fn, s) => update((d) => { const x = d.stateMachines.find((y) => y.id === m.id); if (x) fn(x); }, s)} remove={() => update((d) => { d.stateMachines = d.stateMachines.filter((x) => x.id !== m.id); }, `Removido: ${m.id}`)} />
          ))}
        </div>
      )}
      {newMachine.dialog({ title: "Nova máquina de estados", addLabel: "Adicionar máquina de estados", render: (m, patch) => <>
        <Field label="Entidade"><Input autoFocus value={m.entity} list="sm-entities" placeholder="Ex.: Pedido" onChange={(e) => patch((x) => { x.entity = e.target.value; })} /><datalist id="sm-entities">{entityNames.map((n) => <option key={n} value={n} />)}</datalist></Field>
        <Field label="Estados" hint="Na ordem do ciclo de vida. As transições podem ser criadas depois."><ListEditor value={m.states} placeholder="Ex.: aguardando_pagamento" onChange={(v) => patch((x) => { x.states = v; })} /></Field>
      </> })}
    </div>
  );
}
