import { useState } from "react";
import type { Screen, UX } from "../../../shared/schema";
import { nextCode } from "../../../shared/ids";
import { Card, ListEditor, Tabs } from "../../components/ui";
import { CollectionEditor } from "../../components/CollectionEditor";
import { useProject } from "../ProjectContext";
import { GenerateButton, PhaseHeader, TextBlock } from "../common";

const guideFields: Array<[keyof UX, string]> = [
  ["navigation", "Navegação"],
  ["visualHierarchy", "Hierarquia visual"],
  ["layouts", "Layouts"],
  ["interactionPatterns", "Padrões de interação"],
  ["microAnimations", "Microanimações"],
  ["accessibility", "Acessibilidade"],
  ["responsiveness", "Responsividade"],
  ["loadingBehavior", "Carregamento"],
  ["emptyStates", "Estados vazios"],
  ["errorHandling", "Tratamento de erros"],
];

export default function Ux() {
  const { spec, update, readOnly } = useProject();
  const [tab, setTab] = useState<"screens" | "guide" | "components">("screens");
  const u = spec.ux;
  const roleOptions = spec.roles.filter((r) => r.status !== "discarded").map((r) => ({ value: r.id, label: r.name }));
  const featOptions = spec.features.filter((f) => f.status !== "discarded").map((f) => ({ value: f.id, label: `${f.id} ${f.name}` }));
  const uncovered = spec.features.filter((f) => f.status !== "discarded" && f.release === "mvp" && !u.screens.some((s) => s.featureIds.includes(f.id)));

  return (
    <div>
      <PhaseHeader phase="ux" title="UX e UI" description="Telas, navegação, componentes, estados de carregamento, vazio e erro, responsividade e acessibilidade. A identidade visual fica na seção própria." actions={<GenerateButton label="Propor telas e diretrizes" path="generate/ux" confirm="Telas novas entram como sugestão e campos de diretriz vazios são preenchidos. O que você já escreveu permanece." />} />
      {uncovered.length > 0 && (
        <Card className="mb-5 border-warn/30 bg-warn/5 text-sm text-warn">
          {uncovered.length} funcionalidade(s) do MVP ainda sem tela associada: {uncovered.slice(0, 6).map((f) => f.name).join(", ")}{uncovered.length > 6 ? "..." : ""}
        </Card>
      )}
      <Tabs className="mb-5" value={tab} onChange={setTab} tabs={[{ id: "screens", label: "Telas", count: u.screens.length }, { id: "guide", label: "Diretrizes" }, { id: "components", label: "Componentes", count: u.components.length }]} />
      {tab === "screens" && (
        <CollectionEditor<Screen>
          items={u.screens}
          noun="tela"
          disabled={readOnly}
          mutate={(fn, s) => update((d) => fn(d.ux.screens), s)}
          create={() => ({ id: nextCode("TEL", u.screens.map((s) => s.id)), name: "", route: "/", roleIds: [], purpose: "", layout: "", components: [], featureIds: [], loadingState: "", emptyState: "", errorState: "", responsive: "", interactions: [], status: "draft" })}
          title={(s) => s.name}
          subtitle={(s) => <span className="font-mono">{s.route}</span>}
          filterFn={(s, q) => `${s.id} ${s.name} ${s.route} ${s.purpose}`.toLowerCase().includes(q)}
          emptyTitle="Nenhuma tela"
          emptyDescription="Gere a proposta de telas a partir das funcionalidades ou crie manualmente."
          fields={[
            { key: "name", label: "Nome", type: "text" },
            { key: "route", label: "Rota", type: "text", placeholder: "/pedidos/:id" },
            { key: "purpose", label: "Objetivo", type: "textarea" },
            { key: "layout", label: "Layout", type: "textarea" },
            { key: "roleIds", label: "Perfis com acesso", type: "refs", options: roleOptions },
            { key: "featureIds", label: "Funcionalidades atendidas", type: "refs", options: featOptions },
            { key: "components", label: "Componentes", type: "list" },
            { key: "interactions", label: "Interações", type: "list" },
            { key: "loadingState", label: "Estado de carregamento", type: "text" },
            { key: "emptyState", label: "Estado vazio", type: "text" },
            { key: "errorState", label: "Estado de erro", type: "text" },
            { key: "responsive", label: "Comportamento responsivo", type: "text" },
          ]}
        />
      )}
      {tab === "guide" && (
        <div className="grid gap-4 md:grid-cols-2">
          {guideFields.map(([k, label]) => (
            <Card key={k}>
              <TextBlock label={label} value={String(u[k] ?? "")} rows={4} disabled={readOnly} onChange={(v) => update((d) => { (d.ux as Record<string, unknown>)[k] = v; }, `UX: ${label}`)} />
            </Card>
          ))}
        </div>
      )}
      {tab === "components" && (
        <Card>
          <p className="mb-3 text-sm text-fg-2">Componentes reutilizáveis do design system do produto (botões, tabelas, formulários, modais...).</p>
          <ListEditor value={u.components} disabled={readOnly} placeholder="Ex.: Tabela com paginação e filtros" onChange={(v) => update((d) => { d.ux.components = v; }, "Componentes de UX")} />
        </Card>
      )}
    </div>
  );
}
