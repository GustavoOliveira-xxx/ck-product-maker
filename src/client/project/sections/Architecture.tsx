import { useState } from "react";
import type { Architecture as Arch, TechChoice } from "../../../shared/schema";
import { nextCode } from "../../../shared/ids";
import { Card, ListEditor, Tabs } from "../../components/ui";
import { CollectionEditor } from "../../components/CollectionEditor";
import { useProject } from "../ProjectContext";
import { GenerateButton, PhaseHeader, TextBlock } from "../common";

const groups: Array<{ title: string; fields: Array<[keyof Arch, string, number?]> }> = [
  { title: "Visão geral", fields: [["style", "Estilo arquitetural", 2], ["rationale", "Justificativa", 4]] },
  { title: "Camadas", fields: [["frontend", "Frontend"], ["backend", "Backend"], ["database", "Banco de dados"], ["apis", "APIs"]] },
  { title: "Acesso e segurança", fields: [["authentication", "Autenticação"], ["authorization", "Autorização"], ["security", "Segurança", 4]] },
  { title: "Integrações e serviços", fields: [["integrations", "Integrações"], ["fileStorage", "Armazenamento de arquivos"], ["externalServices", "Serviços externos"]] },
  { title: "Operação", fields: [["deployment", "Deploy e ambientes"], ["scalability", "Escalabilidade"], ["observability", "Observabilidade e logs"]] },
];

export default function Architecture() {
  const { spec, update, readOnly } = useProject();
  const [tab, setTab] = useState<"overview" | "stack" | "constraints" | "structure">("overview");
  const a = spec.architecture;
  const set = (k: keyof Arch, label: string) => (v: unknown) => update((d) => { (d.architecture as Record<string, unknown>)[k] = v; }, `Arquitetura: ${label}`);

  return (
    <div>
      <PhaseHeader phase="architecture" title="Arquitetura" description="Arquitetura recomendada com justificativa, stack por camada, tecnologias obrigatórias e preferências. Tecnologias citadas por você na descoberta entram como obrigatórias." actions={
        <GenerateButton label="Propor arquitetura" path="generate/architecture" confirm="Campos vazios serão preenchidos e novas escolhas de stack entram como sugestão. Campos que você já escreveu não são substituídos." />
      } />
      <Tabs className="mb-5" value={tab} onChange={setTab} tabs={[{ id: "overview", label: "Decisões" }, { id: "stack", label: "Stack", count: a.stack.length }, { id: "constraints", label: "Obrigatórias e restrições" }, { id: "structure", label: "Estrutura de diretórios" }]} />
      {tab === "overview" && (
        <div className="grid gap-4 lg:grid-cols-2">
          {groups.map((g) => (
            <Card key={g.title} className="space-y-4">
              <h3 className="font-semibold text-white">{g.title}</h3>
              {g.fields.map(([k, label, rows]) => <TextBlock key={k} label={label} rows={rows ?? 3} value={String(a[k] ?? "")} onChange={set(k, label)} disabled={readOnly} />)}
            </Card>
          ))}
        </div>
      )}
      {tab === "stack" && (
        <CollectionEditor<TechChoice>
          items={a.stack}
          noun="tecnologia"
          disabled={readOnly}
          mutate={(fn, s) => update((d) => fn(d.architecture.stack), s)}
          create={() => ({ id: nextCode("TEC", a.stack.map((t) => t.id), 2), layer: "", technology: "", rationale: "", alternatives: "", mandatory: false, status: "draft" })}
          title={(t) => `${t.layer ? `${t.layer}: ` : ""}${t.technology}`}
          badges={(t) => (t.mandatory ? <span className="rounded-full bg-gold/15 px-2 py-0.5 text-[11px] font-semibold text-gold ring-1 ring-gold/35">obrigatória</span> : null)}
          emptyTitle="Stack ainda não definida"
          emptyDescription="Gere uma proposta ou adicione as tecnologias por camada."
          fields={[
            { key: "layer", label: "Camada", type: "text", placeholder: "Frontend, Backend, Banco..." },
            { key: "technology", label: "Tecnologia", type: "text" },
            { key: "rationale", label: "Justificativa", type: "textarea" },
            { key: "alternatives", label: "Alternativas consideradas", type: "textarea" },
            { key: "mandatory", label: "Obrigatória", type: "checkbox" },
          ]}
        />
      )}
      {tab === "constraints" && (
        <div className="grid gap-4 lg:grid-cols-3">
          {([["mandatoryTechnologies", "Tecnologias obrigatórias", "Ex.: PostgreSQL"], ["preferences", "Preferências", "Ex.: preferir serviços gerenciados"], ["restrictions", "Restrições", "Ex.: não usar serviços pagos"]] as const).map(([k, label, ph]) => (
            <Card key={k}>
              <h3 className="mb-3 font-semibold text-white">{label}</h3>
              <ListEditor value={a[k]} onChange={set(k, label)} placeholder={ph} disabled={readOnly} />
            </Card>
          ))}
        </div>
      )}
      {tab === "structure" && (
        <Card>
          <TextBlock label="Estrutura de diretórios sugerida" rows={18} value={a.directoryStructure} onChange={set("directoryStructure", "Estrutura de diretórios")} disabled={readOnly} hint="Use texto livre ou árvore. Este conteúdo vai para 04-architecture.md e CLAUDE.md." />
        </Card>
      )}
    </div>
  );
}
