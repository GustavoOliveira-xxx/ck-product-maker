import { useMemo, useState } from "react";
import { Plus, Trash2, KeyRound } from "lucide-react";
import type { Attribute, Entity, Relationship } from "../../../shared/schema";
import { nextCode } from "../../../shared/ids";
import { ddl, erMermaid } from "../../../shared/docs/generators";
import { Button, Card, CopyButton, EmptyState, Field, Input, Select, Tabs, cx } from "../../components/ui";
import { useCreateDialog } from "../../components/CreateDialog";
import { Markdown } from "../../components/ui/Markdown";
import { CollectionEditor } from "../../components/CollectionEditor";
import { useProject } from "../ProjectContext";
import { GenerateButton, PhaseHeader, TextBlock } from "../common";

const types = ["uuid", "string", "text", "integer", "bigint", "decimal", "boolean", "date", "datetime", "time", "json", "enum"];

function AttributesEditor({ entity, set, disabled }: { entity: Entity; set: (fn: (x: Entity) => void, summary: string) => void; disabled?: boolean }) {
  const edit = (i: number, patch: Partial<Attribute>) => set((x) => { Object.assign(x.attributes[i], patch); }, `Atributo de ${entity.id}`);
  return (
    <div className="md:col-span-2">
      <div className="mb-2 flex items-center justify-between">
        <span className="text-xs font-medium uppercase tracking-[0.08em] text-fg-2">Atributos</span>
        {!disabled && <Button size="sm" variant="subtle" icon={<Plus className="size-3.5" />} onClick={() => set((x) => { x.attributes.push({ name: `campo_${x.attributes.length + 1}`, type: "string", required: false, unique: false, defaultValue: "", description: "" }); }, `Novo atributo em ${entity.id}`)}>Atributo</Button>}
      </div>
      <div className="overflow-x-auto rounded-xl hairline">
        <table className="w-full min-w-[720px] text-sm">
          <thead className="bg-white/4 text-left text-[11px] uppercase tracking-wider text-fg-3">
            <tr><th className="px-2 py-2">Nome</th><th className="px-2">Tipo</th><th className="px-2 text-center">Obrig.</th><th className="px-2 text-center">Único</th><th className="px-2">Padrão</th><th className="px-2">Descrição</th><th /></tr>
          </thead>
          <tbody>
            {entity.attributes.map((a, i) => (
              <tr key={i} className="border-t border-white/5">
                <td className="px-2 py-1.5"><div className="flex items-center gap-1.5">{a.name === "id" && <KeyRound className="size-3.5 text-gold" />}<Input className="py-1.5 font-mono text-xs" value={a.name} aria-label="Nome do atributo" onChange={(e) => edit(i, { name: e.target.value.replace(/\s+/g, "_") })} /></div></td>
                <td className="px-2"><Select className="py-1.5 text-xs" value={a.type} aria-label="Tipo" onChange={(e) => edit(i, { type: e.target.value })} options={[...new Set([...types, a.type])].map((t) => ({ value: t, label: t }))} /></td>
                <td className="px-2 text-center"><input type="checkbox" aria-label="Obrigatório" className="size-4 accent-[#fccf02]" checked={a.required} onChange={(e) => edit(i, { required: e.target.checked })} /></td>
                <td className="px-2 text-center"><input type="checkbox" aria-label="Único" className="size-4 accent-[#fccf02]" checked={a.unique} onChange={(e) => edit(i, { unique: e.target.checked })} /></td>
                <td className="px-2"><Input className="py-1.5 text-xs" value={a.defaultValue} aria-label="Valor padrão" onChange={(e) => edit(i, { defaultValue: e.target.value })} /></td>
                <td className="px-2"><Input className="py-1.5 text-xs" value={a.description} aria-label="Descrição" onChange={(e) => edit(i, { description: e.target.value })} /></td>
                <td className="px-1">{!disabled && <Button size="sm" variant="ghost" aria-label="Remover atributo" icon={<Trash2 className="size-3.5" />} onClick={() => set((x) => { x.attributes.splice(i, 1); }, `Atributo removido de ${entity.id}`)} />}</td>
              </tr>
            ))}
            {!entity.attributes.length && <tr><td colSpan={7} className="px-3 py-4 text-center text-xs text-fg-3">Nenhum atributo.</td></tr>}
          </tbody>
        </table>
      </div>
    </div>
  );
}

export default function DataModel() {
  const { spec, update, readOnly } = useProject();
  const [tab, setTab] = useState<"entities" | "relationships" | "diagram" | "sql">("entities");
  const dm = spec.dataModel;
  const entOptions = dm.entities.filter((e) => e.status !== "discarded").map((e) => ({ value: e.id, label: e.name }));
  const er = useMemo(() => erMermaid(spec), [spec]);
  const sql = useMemo(() => ddl(spec), [spec]);
  const name = (id: string) => dm.entities.find((e) => e.id === id)?.name ?? id;
  const newRel = useCreateDialog<Relationship>(() => ({ id: nextCode("REL", dm.relationships.map((r) => r.id), 2), from: entOptions[0]?.value ?? "", to: entOptions[1]?.value ?? entOptions[0]?.value ?? "", cardinality: "1:N", description: "", onDelete: "restrict" }), (r) => update((d) => { d.dataModel.relationships.push(r); }, `Novo relacionamento: ${r.id}`));

  return (
    <div>
      <PhaseHeader phase="modeling" title="Modelagem de dados" description="Entidades, atributos, relacionamentos, restrições, índices e estados. O diagrama ER e o SQL inicial são gerados a partir do que está aqui." actions={<GenerateButton label="Propor modelo" path="generate/data-model" confirm="Entidades novas entram como sugestão; entidades existentes com o mesmo nome não são alteradas." />} />
      <Tabs className="mb-5" value={tab} onChange={setTab} tabs={[{ id: "entities", label: "Entidades", count: entOptions.length }, { id: "relationships", label: "Relacionamentos", count: dm.relationships.length }, { id: "diagram", label: "Diagrama ER" }, { id: "sql", label: "SQL inicial" }]} />
      {tab === "entities" && (
        <>
          <CollectionEditor<Entity>
            items={dm.entities}
            noun="entidade"
            disabled={readOnly}
            mutate={(fn, s) => update((d) => fn(d.dataModel.entities), s)}
            create={() => ({ id: nextCode("ENT", dm.entities.map((e) => e.id), 2), name: "NovaEntidade", description: "", attributes: [{ name: "id", type: "uuid", required: true, unique: true, defaultValue: "", description: "Identificador" }, { name: "criado_em", type: "datetime", required: true, unique: false, defaultValue: "now()", description: "" }], indexes: [], constraints: [], status: "draft", source: "user" })}
            title={(e) => e.name}
            subtitle={(e) => `${e.attributes.length} atributos`}
            filterFn={(e, q) => `${e.id} ${e.name} ${e.attributes.map((a) => a.name).join(" ")}`.toLowerCase().includes(q)}
            emptyTitle="Nenhuma entidade"
            emptyDescription="Gere uma proposta a partir das funcionalidades ou adicione manualmente."
            fields={[
              { key: "name", label: "Nome", type: "text" },
              { key: "description", label: "Descrição", type: "textarea" },
              { key: "attributes", label: "Atributos", type: "custom", full: true, render: (e, set) => <AttributesEditor entity={e} set={set} disabled={readOnly} /> },
              { key: "indexes", label: "Índices", type: "list", placeholder: "Nome da coluna" },
              { key: "constraints", label: "Restrições", type: "list", placeholder: "Ex.: e-mail único por organização" },
            ]}
          />
          <Card className="mt-6">
            <TextBlock label="Observações do modelo" value={dm.notes} rows={3} disabled={readOnly} onChange={(v) => update((d) => { d.dataModel.notes = v; }, "Observações do modelo")} />
          </Card>
        </>
      )}
      {tab === "relationships" && (
        <div className="space-y-2">
          {!readOnly && (
            <div className="flex justify-end">
              <Button variant="primary" disabled={entOptions.length < 1} icon={<Plus className="size-4" />} onClick={newRel.start}>Adicionar relacionamento</Button>
            </div>
          )}
          {!dm.relationships.length ? <EmptyState title="Nenhum relacionamento" description="Relacione as entidades para gerar o diagrama e as chaves estrangeiras." /> : dm.relationships.map((r) => {
            const set = (patch: Partial<Relationship>) => update((d) => { const x = d.dataModel.relationships.find((y) => y.id === r.id); if (x) Object.assign(x, patch); }, `Relacionamento ${r.id}`);
            const broken = !entOptions.some((e) => e.value === r.from) || !entOptions.some((e) => e.value === r.to);
            return (
              <Card key={r.id} id={`item-${r.id}`} className={cx("grid items-center gap-2 p-3 md:grid-cols-[70px_1fr_110px_1fr_140px_1.4fr_auto]", broken && "ring-1 ring-warn/40", newRel.flash === r.id && "ring-2 ring-gold/60")}>
                <span className="font-mono text-xs text-gold">{r.id}</span>
                <Select value={r.from} disabled={readOnly} aria-label="Entidade de origem" onChange={(e) => set({ from: e.target.value })} options={entOptions.some((e) => e.value === r.from) ? entOptions : [{ value: r.from, label: `${name(r.from)} (indisponível)` }, ...entOptions]} />
                <Select value={r.cardinality} disabled={readOnly} aria-label="Cardinalidade" onChange={(e) => set({ cardinality: e.target.value as Relationship["cardinality"] })} options={["1:1", "1:N", "N:1", "N:N"].map((c) => ({ value: c, label: c }))} />
                <Select value={r.to} disabled={readOnly} aria-label="Entidade de destino" onChange={(e) => set({ to: e.target.value })} options={entOptions.some((e) => e.value === r.to) ? entOptions : [{ value: r.to, label: `${name(r.to)} (indisponível)` }, ...entOptions]} />
                <Select value={r.onDelete} disabled={readOnly} aria-label="Ao excluir" onChange={(e) => set({ onDelete: e.target.value as Relationship["onDelete"] })} options={[{ value: "restrict", label: "Restringir" }, { value: "cascade", label: "Cascata" }, { value: "set_null", label: "Anular" }, { value: "no_action", label: "Nenhuma ação" }]} />
                <Input value={r.description} disabled={readOnly} placeholder="Descrição" aria-label="Descrição" onChange={(e) => set({ description: e.target.value })} />
                {!readOnly && <Button size="sm" variant="ghost" aria-label="Remover relacionamento" icon={<Trash2 className="size-3.5" />} onClick={() => update((d) => { d.dataModel.relationships = d.dataModel.relationships.filter((x) => x.id !== r.id); }, `Removido: ${r.id}`)} />}
              </Card>
            );
          })}
        </div>
      )}
      {tab === "diagram" && (
        <Card>
          {entOptions.length ? <Markdown content={"```mermaid\n" + er + "\n```"} /> : <EmptyState title="Sem entidades para desenhar" />}
          {entOptions.length > 0 && <div className="mt-3 flex justify-end"><CopyButton text={er} label="Copiar Mermaid" /></div>}
        </Card>
      )}
      {tab === "sql" && (
        <Card>
          <div className="mb-3 flex items-center justify-between">
            <span className="text-sm text-fg-2">PostgreSQL, gerado a partir das entidades ativas. Revise antes de usar em produção.</span>
            {sql && <CopyButton text={sql} label="Copiar SQL" />}
          </div>
          {sql ? <pre className="max-h-[60vh] overflow-auto rounded-xl bg-black/40 p-4 font-mono text-xs leading-relaxed text-fg">{sql}</pre> : <EmptyState title="Sem entidades" />}
        </Card>
      )}
      {newRel.dialog({ title: "Novo relacionamento", addLabel: "Adicionar relacionamento", render: (r, patch) => <div className="grid gap-4 sm:grid-cols-3">
        <Field label="Origem"><Select value={r.from} onChange={(e) => patch((x) => { x.from = e.target.value; })} options={entOptions} /></Field>
        <Field label="Cardinalidade"><Select value={r.cardinality} onChange={(e) => patch((x) => { x.cardinality = e.target.value as Relationship["cardinality"]; })} options={["1:1", "1:N", "N:1", "N:N"].map((c) => ({ value: c, label: c }))} /></Field>
        <Field label="Destino"><Select value={r.to} onChange={(e) => patch((x) => { x.to = e.target.value; })} options={entOptions} /></Field>
        <Field label="Ao excluir"><Select value={r.onDelete} onChange={(e) => patch((x) => { x.onDelete = e.target.value as Relationship["onDelete"]; })} options={[{ value: "restrict", label: "Restringir" }, { value: "cascade", label: "Cascata" }, { value: "set_null", label: "Anular" }, { value: "no_action", label: "Nenhuma ação" }]} /></Field>
        <Field label="Descrição" className="sm:col-span-2"><Input value={r.description} placeholder="Ex.: um cliente tem vários pedidos" onChange={(e) => patch((x) => { x.description = e.target.value; })} /></Field>
      </div> })}
    </div>
  );
}
