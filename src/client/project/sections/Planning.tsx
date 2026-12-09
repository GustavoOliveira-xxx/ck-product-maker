import { useMemo, useState } from "react";
import { ChevronDown, Plus, Trash2, AlertTriangle, ArrowUp, ArrowDown } from "lucide-react";
import type { Epic, Story, Task } from "../../../shared/schema";
import { priorities } from "../../../shared/schema";
import { nextCode } from "../../../shared/ids";
import { findDependencyCycles, topoOrder } from "../../../shared/engineering";
import { Badge, Button, Card, Field, Input, ListEditor, ProgressBar, Select, Stat, Tabs, Textarea, cx } from "../../components/ui";
import { PriorityBadge } from "../../components/CollectionEditor";
import { useCreateDialog } from "../../components/CreateDialog";
import { useProject } from "../ProjectContext";
import { GenerateButton, PhaseHeader, TextBlock } from "../common";

const taskTypes: Array<{ value: Task["type"]; label: string }> = [
  { value: "backend", label: "Backend" }, { value: "frontend", label: "Frontend" }, { value: "database", label: "Banco" }, { value: "infra", label: "Infra" },
  { value: "test", label: "Teste" }, { value: "design", label: "Design" }, { value: "docs", label: "Docs" }, { value: "integration", label: "Integração" },
];
const statusOpts = [{ value: "todo", label: "A fazer" }, { value: "doing", label: "Em andamento" }, { value: "done", label: "Concluída" }];

function allIds(epics: Epic[]) {
  return { stories: epics.flatMap((e) => e.stories.map((s) => s.id)), tasks: epics.flatMap((e) => e.stories.flatMap((s) => s.tasks.map((t) => t.id))) };
}

export default function Planning() {
  const { spec, update, readOnly } = useProject();
  const [tab, setTab] = useState<"backlog" | "strategy">("backlog");
  const [open, setOpen] = useState<Set<string>>(new Set());
  const rm = spec.roadmap;
  const epics = useMemo(() => [...rm.epics].sort((a, b) => a.order - b.order), [rm.epics]);
  const tasks = rm.epics.flatMap((e) => e.stories.flatMap((s) => s.tasks));
  const done = tasks.filter((t) => t.status === "done").length;
  const cycles = useMemo(() => findDependencyCycles(rm.epics), [rm.epics]);
  const order = useMemo(() => topoOrder(rm.epics), [rm.epics]);
  const taskOptions = tasks.map((t) => ({ value: t.id, label: `${t.id} ${t.title}` }));
  const featOptions = spec.features.filter((f) => f.status !== "discarded").map((f) => ({ value: f.id, label: `${f.id} ${f.name}` }));
  const toggle = (id: string) => setOpen((s) => { const n = new Set(s); if (n.has(id)) n.delete(id); else n.add(id); return n; });
  const epicSet = (id: string) => (fn: (e: Epic) => void, summary: string) => update((d) => { const e = d.roadmap.epics.find((x) => x.id === id); if (e) fn(e); }, summary);
  const storySet = (eid: string, sid: string) => (fn: (s: Story) => void, summary: string) => epicSet(eid)((e) => { const s = e.stories.find((x) => x.id === sid); if (s) fn(s); }, summary);
  const taskSet = (eid: string, sid: string, tid: string) => (fn: (t: Task) => void, summary: string) => storySet(eid, sid)((s) => { const t = s.tasks.find((x) => x.id === tid); if (t) fn(t); }, summary);
  const moduleOptions = [{ value: "", label: "Transversal" }, ...spec.modules.map((m) => ({ value: m.id, label: m.name }))];
  const newEpic = useCreateDialog<Epic>(() => ({ id: nextCode("EP", rm.epics.map((e) => e.id), 2), name: "", goal: "", moduleId: "", order: rm.epics.length, stories: [] }), (e) => { update((d) => { d.roadmap.epics.push({ ...e, name: e.name.trim() || "Novo épico", order: d.roadmap.epics.length }); }, `Novo épico: ${e.id}`); setOpen((s) => new Set(s).add(e.id)); });
  const move = (id: string, dir: -1 | 1) => update((d) => {
    const list = [...d.roadmap.epics].sort((a, b) => a.order - b.order);
    const i = list.findIndex((e) => e.id === id);
    const j = i + dir;
    if (i < 0 || j < 0 || j >= list.length) return;
    [list[i], list[j]] = [list[j], list[i]];
    list.forEach((e, k) => { e.order = k; });
  }, "Ordem dos épicos");

  return (
    <div>
      <PhaseHeader phase="planning" title="Planejamento" description="Épicos, histórias, tarefas e subtarefas com dependências, critérios de pronto, ordem de implementação e estratégia de testes. Vira o TASKS.md entregue ao agente." actions={<GenerateButton label="Gerar roadmap" path="generate/roadmap" confirm="O roadmap é montado a partir das funcionalidades aprovadas e sugeridas. Épicos existentes são mantidos; histórias novas são adicionadas sem duplicar funcionalidades já planejadas." />} />
      <div className="mb-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Stat label="Épicos" value={rm.epics.length} />
        <Stat label="Histórias" value={rm.epics.reduce((n, e) => n + e.stories.length, 0)} />
        <Stat label="Tarefas" value={tasks.length} hint={tasks.length ? `${done} concluída(s)` : undefined} />
        <Card className="flex flex-col justify-center gap-2 p-4"><span className="text-xs text-fg-3">Progresso das tarefas</span><ProgressBar value={tasks.length ? Math.round((done / tasks.length) * 100) : 0} /></Card>
      </div>
      {cycles.length > 0 && (
        <Card className="mb-5 flex items-start gap-2 border-danger/30 bg-danger/5 text-sm text-danger">
          <AlertTriangle className="mt-0.5 size-4 shrink-0" />
          <div>Dependências circulares detectadas: {cycles.map((c) => c.join(" → ")).join("; ")}. Corrija antes da entrega.</div>
        </Card>
      )}
      <Tabs className="mb-5" value={tab} onChange={setTab} tabs={[{ id: "backlog", label: "Backlog" }, { id: "strategy", label: "Estratégia, testes e pronto" }]} />
      {tab === "backlog" ? (
        <div className="space-y-3">
          {!readOnly && (
            <div className="flex justify-end">
              <Button variant="primary" icon={<Plus className="size-4" />} onClick={newEpic.start}>Adicionar épico</Button>
            </div>
          )}
          {!epics.length && <Card className="text-center text-sm text-fg-3">Nenhum épico. Gere o roadmap ou crie manualmente.</Card>}
          {epics.map((e, ei) => {
            const isOpen = open.has(e.id);
            const et = e.stories.flatMap((s) => s.tasks);
            return (
              <Card key={e.id} id={`item-${e.id}`} className={cx("p-0", newEpic.flash === e.id && "ring-2 ring-gold/60")}>
                <div className="flex items-center gap-3 px-4 py-3">
                  <button onClick={() => toggle(e.id)} className="flex min-w-0 flex-1 items-center gap-3 text-left" aria-expanded={isOpen}>
                    <ChevronDown className={cx("size-4 shrink-0 text-fg-3 transition", isOpen && "rotate-180")} />
                    <span className="font-mono text-xs text-gold">{e.id}</span>
                    <span className="truncate font-semibold text-white">{e.name}</span>
                    <Badge>{e.stories.length} histórias</Badge>
                    <Badge tone="info">{et.filter((t) => t.status === "done").length}/{et.length} tarefas</Badge>
                  </button>
                  {!readOnly && (
                    <div className="flex items-center gap-1">
                      <Button size="sm" variant="ghost" aria-label="Mover para cima" disabled={ei === 0} icon={<ArrowUp className="size-3.5" />} onClick={() => move(e.id, -1)} />
                      <Button size="sm" variant="ghost" aria-label="Mover para baixo" disabled={ei === epics.length - 1} icon={<ArrowDown className="size-3.5" />} onClick={() => move(e.id, 1)} />
                    </div>
                  )}
                </div>
                {isOpen && (
                  <fieldset disabled={readOnly} className="space-y-4 border-t border-white/6 p-4">
                    <div className="grid gap-3 md:grid-cols-2">
                      <Field label="Nome"><Input value={e.name} onChange={(ev) => epicSet(e.id)((x) => { x.name = ev.target.value; }, `Épico ${e.id}`)} /></Field>
                      <Field label="Módulo"><Select value={e.moduleId} onChange={(ev) => epicSet(e.id)((x) => { x.moduleId = ev.target.value; }, `Épico ${e.id}`)} options={[{ value: "", label: "Transversal" }, ...spec.modules.map((m) => ({ value: m.id, label: m.name }))]} /></Field>
                      <Field label="Objetivo" className="md:col-span-2"><Textarea rows={2} value={e.goal} onChange={(ev) => epicSet(e.id)((x) => { x.goal = ev.target.value; }, `Épico ${e.id}`)} /></Field>
                    </div>
                    <div className="space-y-3">
                      {e.stories.map((s) => (
                        <div key={s.id} className="rounded-2xl bg-black/20 p-4 hairline">
                          <div className="mb-3 flex flex-wrap items-center gap-2">
                            <span className="font-mono text-xs text-gold">{s.id}</span>
                            <PriorityBadge p={s.priority} />
                            <span className="flex-1 text-sm text-fg-2">Como {s.asA || "..."}, quero {s.iWant || "..."}</span>
                            {!readOnly && <Button size="sm" variant="ghost" aria-label="Remover história" icon={<Trash2 className="size-3.5" />} onClick={() => epicSet(e.id)((x) => { x.stories = x.stories.filter((y) => y.id !== s.id); }, `Removido: ${s.id}`)} />}
                          </div>
                          <div className="grid gap-3 md:grid-cols-3">
                            <Field label="Como"><Input value={s.asA} onChange={(ev) => storySet(e.id, s.id)((x) => { x.asA = ev.target.value; }, `História ${s.id}`)} /></Field>
                            <Field label="Quero"><Input value={s.iWant} onChange={(ev) => storySet(e.id, s.id)((x) => { x.iWant = ev.target.value; }, `História ${s.id}`)} /></Field>
                            <Field label="Para"><Input value={s.soThat} onChange={(ev) => storySet(e.id, s.id)((x) => { x.soThat = ev.target.value; }, `História ${s.id}`)} /></Field>
                            <Field label="Prioridade"><Select value={s.priority} onChange={(ev) => storySet(e.id, s.id)((x) => { x.priority = ev.target.value as Story["priority"]; }, `História ${s.id}`)} options={priorities.map((p) => ({ value: p, label: p }))} /></Field>
                            <Field label="Funcionalidades" className="md:col-span-2">
                              <Select value="" onChange={(ev) => ev.target.value && storySet(e.id, s.id)((x) => { if (!x.featureIds.includes(ev.target.value)) x.featureIds.push(ev.target.value); }, `História ${s.id}`)} options={[{ value: "", label: s.featureIds.length ? s.featureIds.join(", ") : "Vincular funcionalidade" }, ...featOptions.filter((o) => !s.featureIds.includes(o.value))]} />
                            </Field>
                            <Field label="Critérios de aceite" className="md:col-span-3"><ListEditor value={s.acceptanceCriteria} disabled={readOnly} onChange={(v) => storySet(e.id, s.id)((x) => { x.acceptanceCriteria = v; }, `História ${s.id}`)} /></Field>
                          </div>
                          <div className="mt-4 space-y-2">
                            <div className="flex items-center justify-between">
                              <span className="text-xs font-medium uppercase tracking-[0.08em] text-fg-2">Tarefas</span>
                              {!readOnly && <Button size="sm" variant="subtle" icon={<Plus className="size-3.5" />} onClick={() => storySet(e.id, s.id)((x) => { x.tasks.push({ id: nextCode("T", allIds(spec.roadmap.epics).tasks), title: "Nova tarefa", description: "", type: "backend", dependencies: [], subtasks: [], doneCriteria: [], estimate: "", status: "todo" }); }, `Tarefa em ${s.id}`)}>Tarefa</Button>}
                            </div>
                            {s.tasks.map((t) => {
                              const ts = taskSet(e.id, s.id, t.id);
                              const tk = `${s.id}/${t.id}`;
                              return (
                                <div key={t.id} className="rounded-xl p-3 hairline">
                                  <div className="grid items-center gap-2 md:grid-cols-[70px_1fr_120px_130px_80px_auto_auto]">
                                    <span className="font-mono text-xs text-gold">{t.id}</span>
                                    <Input className="py-1.5 text-sm" value={t.title} aria-label="Título da tarefa" onChange={(ev) => ts((x) => { x.title = ev.target.value; }, `Tarefa ${t.id}`)} />
                                    <Select className="py-1.5 text-xs" value={t.type} aria-label="Tipo" onChange={(ev) => ts((x) => { x.type = ev.target.value as Task["type"]; }, `Tarefa ${t.id}`)} options={taskTypes} />
                                    <Select className="py-1.5 text-xs" value={t.status} aria-label="Status" onChange={(ev) => ts((x) => { x.status = ev.target.value as Task["status"]; }, `Tarefa ${t.id}`)} options={statusOpts} />
                                    <Input className="py-1.5 text-xs" value={t.estimate} placeholder="Estimativa" aria-label="Estimativa" onChange={(ev) => ts((x) => { x.estimate = ev.target.value; }, `Tarefa ${t.id}`)} />
                                    <Button size="sm" variant="ghost" aria-label="Detalhes" icon={<ChevronDown className={cx("size-3.5 transition", open.has(tk) && "rotate-180")} />} onClick={() => toggle(tk)} />
                                    {!readOnly ? <Button size="sm" variant="ghost" aria-label="Remover tarefa" icon={<Trash2 className="size-3.5" />} onClick={() => storySet(e.id, s.id)((x) => { x.tasks = x.tasks.filter((y) => y.id !== t.id); }, `Removido: ${t.id}`)} /> : <span />}
                                  </div>
                                  {open.has(tk) && (
                                    <div className="mt-3 grid gap-3 md:grid-cols-2">
                                      <Field label="Descrição" className="md:col-span-2"><Textarea rows={2} value={t.description} onChange={(ev) => ts((x) => { x.description = ev.target.value; }, `Tarefa ${t.id}`)} /></Field>
                                      <Field label="Subtarefas"><ListEditor value={t.subtasks} disabled={readOnly} onChange={(v) => ts((x) => { x.subtasks = v; }, `Tarefa ${t.id}`)} /></Field>
                                      <Field label="Critérios de pronto"><ListEditor value={t.doneCriteria} disabled={readOnly} onChange={(v) => ts((x) => { x.doneCriteria = v; }, `Tarefa ${t.id}`)} /></Field>
                                      <Field label="Depende de" className="md:col-span-2">
                                        <div className="flex flex-wrap gap-1.5">
                                          {taskOptions.filter((o) => o.value !== t.id).map((o) => {
                                            const on = t.dependencies.includes(o.value);
                                            return <button type="button" key={o.value} onClick={() => ts((x) => { x.dependencies = on ? x.dependencies.filter((d) => d !== o.value) : [...x.dependencies, o.value]; }, `Dependências de ${t.id}`)} className={cx("max-w-[16rem] truncate rounded-full px-2.5 py-1 text-xs transition", on ? "bg-gold/15 text-gold ring-1 ring-gold/40" : "text-fg-2 hairline hover:bg-white/5")}>{o.label}</button>;
                                          })}
                                        </div>
                                      </Field>
                                    </div>
                                  )}
                                </div>
                              );
                            })}
                          </div>
                        </div>
                      ))}
                      {!readOnly && <Button size="sm" variant="outline" icon={<Plus className="size-3.5" />} onClick={() => epicSet(e.id)((x) => { x.stories.push({ id: nextCode("US", allIds(spec.roadmap.epics).stories), asA: "", iWant: "", soThat: "", featureIds: [], acceptanceCriteria: [], priority: "P1", tasks: [] }); }, `História em ${e.id}`)}>Adicionar história</Button>}
                    </div>
                    {!readOnly && (
                      <div className="flex justify-end">
                        <Button size="sm" variant="danger" icon={<Trash2 className="size-3.5" />} onClick={() => update((d) => { d.roadmap.epics = d.roadmap.epics.filter((x) => x.id !== e.id); }, `Removido: ${e.id}`)}>Remover épico</Button>
                      </div>
                    )}
                  </fieldset>
                )}
              </Card>
            );
          })}
        </div>
      ) : (
        <div className="grid gap-4 lg:grid-cols-2">
          <Card className="space-y-4">
            <TextBlock label="Estratégia de entrega" rows={5} value={rm.strategy} disabled={readOnly} onChange={(v) => update((d) => { d.roadmap.strategy = v; }, "Estratégia de entrega")} />
            <TextBlock label="Estratégia de testes" rows={6} value={rm.testStrategy} disabled={readOnly} onChange={(v) => update((d) => { d.roadmap.testStrategy = v; }, "Estratégia de testes")} />
          </Card>
          <div className="space-y-4">
            <Card>
              <h3 className="mb-3 font-semibold text-white">Definição de pronto</h3>
              <ListEditor value={rm.definitionOfDone} disabled={readOnly} placeholder="Ex.: testes automatizados passando" onChange={(v) => update((d) => { d.roadmap.definitionOfDone = v; }, "Definição de pronto")} />
            </Card>
            <Card>
              <h3 className="mb-1 font-semibold text-white">Ordem de implementação calculada</h3>
              <p className="mb-3 text-xs text-fg-3">Ordenação topológica das tarefas pelas dependências.</p>
              {order.length ? <ol className="max-h-80 list-decimal space-y-1 overflow-y-auto pl-5 text-sm text-fg-2">{order.map((id) => <li key={id}><span className="font-mono text-xs text-gold">{id}</span> {tasks.find((t) => t.id === id)?.title}</li>)}</ol> : <p className="text-sm text-fg-3">Sem tarefas.</p>}
            </Card>
          </div>
        </div>
      )}
      {newEpic.dialog({ title: "Novo épico", addLabel: "Adicionar épico", render: (e, patch) => <>
        <Field label="Nome"><Input autoFocus value={e.name} placeholder="Ex.: Cadastro e login" onChange={(ev) => patch((x) => { x.name = ev.target.value; })} /></Field>
        <Field label="Objetivo"><Textarea rows={3} value={e.goal} placeholder="O que fica pronto ao final deste épico" onChange={(ev) => patch((x) => { x.goal = ev.target.value; })} /></Field>
        {spec.modules.length > 0 && <Field label="Módulo"><Select value={e.moduleId} onChange={(ev) => patch((x) => { x.moduleId = ev.target.value; })} options={moduleOptions} /></Field>}
      </> })}
    </div>
  );
}
