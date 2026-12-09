import { useMemo, useState } from "react";
import { Boxes, Plus, Trash2 } from "lucide-react";
import type { Feature } from "../../../shared/schema";
import { complexities, priorities, releases } from "../../../shared/schema";
import { statusLabels } from "../../../shared/methodology";
import { nextCode } from "../../../shared/ids";
import { Badge, Button, Card, Field, Input, Select, Stat, Tabs, Textarea, cx } from "../../components/ui";
import { useCreateDialog } from "../../components/CreateDialog";
import { CollectionEditor, PriorityBadge } from "../../components/CollectionEditor";
import { useProject } from "../ProjectContext";
import { GenerateButton, PhaseHeader } from "../common";

const releaseLabels = statusLabels.release as Record<string, string>;
const priorityLabels = statusLabels.priority as Record<string, string>;

export default function Features() {
  const { spec, update, readOnly } = useProject();
  const [tab, setTab] = useState<"features" | "modules">("features");
  const [mod, setMod] = useState("all");
  const [rel, setRel] = useState("all");
  const active = spec.features.filter((f) => f.status !== "discarded");
  const moduleOptions = spec.modules.map((m) => ({ value: m.id, label: m.name }));
  const reqOptions = spec.requirements.filter((r) => r.status !== "discarded").map((r) => ({ value: r.id, label: `${r.id} ${r.title}` }));
  const featOptions = active.map((f) => ({ value: f.id, label: `${f.id} ${f.name}` }));
  const shown = useMemo(() => spec.features.filter((f) => (mod === "all" || f.moduleId === mod) && (rel === "all" || f.release === rel)), [spec.features, mod, rel]);
  const newModule = useCreateDialog(() => ({ id: nextCode("MOD", spec.modules.map((m) => m.id), 2), name: "", description: "" }), (m) => update((d) => { d.modules.push({ ...m, name: m.name.trim() || "Novo módulo" }); }, `Novo módulo: ${m.id}`));
  const counts = { mvp: active.filter((f) => f.release === "mvp").length, approved: active.filter((f) => f.status === "approved").length, noCriteria: active.filter((f) => !f.acceptanceCriteria.length).length };

  return (
    <div>
      <PhaseHeader phase="scope" title="Funcionalidades" description="Cada funcionalidade com objetivo, ator, regras, entradas, processamento, saídas, dependências, critérios de aceite, prioridade, complexidade e versão." actions={<GenerateButton label="Gerar critérios de aceite" path="generate/acceptance" />} />
      <div className="mb-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Stat label="Funcionalidades ativas" value={active.length} />
        <Stat label="No MVP" value={counts.mvp} />
        <Stat label="Aprovadas" value={counts.approved} />
        <Stat label="Sem critério de aceite" value={counts.noCriteria} hint={counts.noCriteria ? "Gere ou escreva critérios antes da entrega" : "Tudo coberto"} />
      </div>
      <Tabs className="mb-5" value={tab} onChange={setTab} tabs={[{ id: "features", label: "Funcionalidades", count: active.length }, { id: "modules", label: "Módulos", count: spec.modules.length }]} />
      {tab === "features" ? (
        <CollectionEditor<Feature>
          items={shown}
          noun="funcionalidade"
          disabled={readOnly}
          mutate={(fn, s) => update((d) => {
            const ids = new Set(shown.map((f) => f.id));
            const subset = d.features.filter((f) => ids.has(f.id));
            const before = new Set(subset);
            fn(subset);
            const kept = new Set(subset);
            d.features = d.features.filter((f) => !before.has(f) || kept.has(f));
            for (const f of subset) if (!before.has(f)) d.features.push(f);
          }, s)}
          create={() => ({ id: nextCode("FT", spec.features.map((f) => f.id)), moduleId: mod !== "all" ? mod : spec.modules[0]?.id ?? "", name: "", goal: "", description: "", actor: "", rules: [], inputs: [], processing: [], outputs: [], dependencies: [], acceptanceCriteria: [], priority: "P1", complexity: "M", release: rel !== "all" ? (rel as Feature["release"]) : "mvp", requirementIds: [], status: "draft", source: "user" })}
          title={(f) => f.name}
          subtitle={(f) => spec.modules.find((m) => m.id === f.moduleId)?.name ?? "Sem módulo"}
          badges={(f) => <><PriorityBadge p={f.priority} /><Badge>{releaseLabels[f.release]}</Badge><Badge tone="info">{f.complexity}</Badge>{!f.acceptanceCriteria.length && <Badge tone="high">sem aceite</Badge>}</>}
          filterFn={(f, q) => `${f.id} ${f.name} ${f.goal} ${f.description}`.toLowerCase().includes(q)}
          extraFilters={
            <>
              <Select value={mod} onChange={(e) => setMod(e.target.value)} className="w-auto py-2 text-sm" aria-label="Filtrar por módulo" options={[{ value: "all", label: "Todos os módulos" }, ...moduleOptions]} />
              <Select value={rel} onChange={(e) => setRel(e.target.value)} className="w-auto py-2 text-sm" aria-label="Filtrar por versão" options={[{ value: "all", label: "Todas as versões" }, ...releases.map((r) => ({ value: r, label: releaseLabels[r] }))]} />
            </>
          }
          emptyTitle="Nenhuma funcionalidade"
          emptyDescription="Consolide a descoberta ou adicione manualmente."
          fields={[
            { key: "name", label: "Nome", type: "text" },
            { key: "moduleId", label: "Módulo", type: "select", options: [{ value: "", label: "Sem módulo" }, ...moduleOptions] },
            { key: "goal", label: "Objetivo", type: "textarea" },
            { key: "actor", label: "Ator principal", type: "text" },
            { key: "priority", label: "Prioridade", type: "select", options: priorities.map((p) => ({ value: p, label: priorityLabels[p] })) },
            { key: "complexity", label: "Complexidade", type: "select", options: complexities.map((c) => ({ value: c, label: c })) },
            { key: "release", label: "Versão", type: "select", options: releases.map((r) => ({ value: r, label: releaseLabels[r] })) },
            { key: "description", label: "Descrição", type: "textarea", rows: 3 },
            { key: "rules", label: "Regras", type: "list" },
            { key: "inputs", label: "Entradas", type: "list" },
            { key: "processing", label: "Processamento", type: "list" },
            { key: "outputs", label: "Saídas", type: "list" },
            { key: "dependencies", label: "Dependências", type: "refs", options: featOptions },
            { key: "acceptanceCriteria", label: "Critérios de aceite", type: "list", placeholder: "Dado... quando... então..." },
            { key: "requirementIds", label: "Requisitos atendidos", type: "refs", options: reqOptions },
          ]}
        />
      ) : (
        <div className="space-y-3">
          {!readOnly && (
            <div className="flex justify-end">
              <Button variant="primary" icon={<Plus className="size-4" />} onClick={newModule.start}>Adicionar módulo</Button>
            </div>
          )}
          {!spec.modules.length && <Card className="text-center text-sm text-fg-3">Nenhum módulo. Módulos agrupam funcionalidades e épicos.</Card>}
          {spec.modules.map((m) => {
            const n = spec.features.filter((f) => f.moduleId === m.id && f.status !== "discarded").length;
            return (
              <Card key={m.id} id={`item-${m.id}`} className={cx("grid gap-3 p-4 md:grid-cols-[auto_1fr_auto] md:items-start", newModule.flash === m.id && "ring-2 ring-gold/60")}>
                <div className="flex items-center gap-2"><Boxes className="size-5 text-lilac" /><span className="font-mono text-xs text-gold">{m.id}</span></div>
                <fieldset disabled={readOnly} className="grid gap-2">
                  <Input value={m.name} aria-label="Nome do módulo" onChange={(e) => update((d) => { const x = d.modules.find((y) => y.id === m.id); if (x) x.name = e.target.value; }, `Módulo ${m.id}`)} />
                  <Textarea rows={2} value={m.description} placeholder="Descrição do módulo" aria-label="Descrição do módulo" onChange={(e) => update((d) => { const x = d.modules.find((y) => y.id === m.id); if (x) x.description = e.target.value; }, `Módulo ${m.id}`)} />
                </fieldset>
                <div className="flex items-center gap-2">
                  <Badge>{n} funcionalidade(s)</Badge>
                  {!readOnly && <Button size="sm" variant="ghost" icon={<Trash2 className="size-3.5" />} aria-label="Remover módulo" disabled={n > 0} title={n > 0 ? "Mova ou remova as funcionalidades antes" : "Remover módulo"} onClick={() => update((d) => { d.modules = d.modules.filter((x) => x.id !== m.id); }, `Removido: ${m.id}`)} />}
                </div>
              </Card>
            );
          })}
        </div>
      )}
      {newModule.dialog({ title: "Novo módulo", addLabel: "Adicionar módulo", render: (m, patch) => <>
        <Field label="Nome"><Input autoFocus value={m.name} placeholder="Ex.: Agendamentos" onChange={(e) => patch((x) => { x.name = e.target.value; })} /></Field>
        <Field label="Descrição"><Textarea rows={3} value={m.description} placeholder="O que este módulo agrupa" onChange={(e) => patch((x) => { x.description = e.target.value; })} /></Field>
      </> })}
    </div>
  );
}
