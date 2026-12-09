import { lazy, Suspense, useState } from "react";
import { useNavigate } from "react-router-dom";
import { ArrowRight, Pencil } from "lucide-react";
import type { Decision, Risk, Contradiction } from "../../../shared/schema";
import { phases, statusLabels } from "../../../shared/methodology";
import { nextCode, nowIso } from "../../../shared/ids";
import { api, errorMessage } from "../../lib/api";
import { useApp } from "../../lib/app-state";
import { fmtDate } from "../../lib/i18n";
import { Badge, Button, Card, Field, Input, ListEditor, Modal, ProgressBar, Select, Tabs, Textarea, cx } from "../../components/ui";
import { CollectionEditor } from "../../components/CollectionEditor";
import { useProject } from "../ProjectContext";
import { PhaseHeader, TextBlock } from "../common";
import { phaseToPath } from "../ProjectWorkspace";
import { ProfileEditor } from "../ProfileEditor";
import { kindLabels } from "../../../shared/academic";

const PhaseOrbit3D = lazy(() => import("../../components/brand/PhaseOrbit3D"));

const visionFields: Array<[keyof import("../../../shared/schema").Vision, string, number]> = [
  ["problem", "Problema", 3],
  ["solution", "Solução proposta", 3],
  ["audience", "Público-alvo", 2],
  ["context", "Contexto de uso", 2],
  ["mainGoal", "Objetivo principal", 2],
  ["differentiators", "Diferenciais", 2],
  ["expectedOutcome", "Resultado esperado", 2],
  ["businessModel", "Modelo de negócio", 2],
  ["successMetrics", "Métricas de sucesso", 2],
];

export default function Overview() {
  const { project, spec, phases: progress, update, readOnly, setProject } = useProject();
  const { settings, reducedMotion, toast } = useApp();
  const navigate = useNavigate();
  const [tab, setTab] = useState<"vision" | "profile" | "decisions" | "risks" | "contradictions" | "constraints">("vision");
  const [meta, setMeta] = useState<{ name: string; description: string } | null>(null);
  const current = phases.find((p) => p.id === project.phase);
  const orbit = phases.map((p) => ({ id: p.id, number: p.number, title: p.title, value: progress.find((x) => x.id === p.id)?.value ?? 0 }));
  const openContr = spec.contradictions.filter((c) => c.status === "open").length;
  const openRisks = spec.risks.filter((r) => r.status === "open").length;

  return (
    <div>
      <PhaseHeader phase="conception" title={project.name} description={spec.vision.solution || project.description || "Defina a visão do produto para orientar todas as fases."} actions={!readOnly && <Button variant="subtle" icon={<Pencil className="size-4" />} onClick={() => setMeta({ name: project.name, description: project.description })}>Editar projeto</Button>} />
      <div className="mb-6 grid gap-6 xl:grid-cols-[1fr_1.1fr]">
        <Card className="relative overflow-hidden p-0">
          <div className="glow-purple pointer-events-none absolute inset-[10%] rounded-full" />
          {settings.ui.three ? (
            <Suspense fallback={<div className="orbit mx-auto w-2/3"><div className="ring" /><div className="ring b" /><div className="ring c" /><div className="core" /></div>}>
              <PhaseOrbit3D className="relative h-[320px] w-full" phases={orbit} currentId={project.phase} reduced={reducedMotion} onSelect={(id) => navigate(`/projetos/${project.id}/${phaseToPath[id] ?? ""}`)} />
            </Suspense>
          ) : (
            <div className="orbit mx-auto my-6 w-2/3"><div className="ring" /><div className="ring b" /><div className="ring c" /><div className="core" /></div>
          )}
          <div className="relative border-t border-white/6 px-5 py-4">
            <div className="flex items-center justify-between text-sm">
              <span className="text-fg-2">Fase atual: <strong className="text-white">{current?.number}. {current?.title}</strong></span>
              <span className="font-display text-xl font-bold text-gold tabular-nums">{project.progress}%</span>
            </div>
            <p className="mt-1 text-xs text-fg-3">{current?.goal}</p>
            <div className="mt-3 flex flex-wrap gap-2">
              {(spec.profile.kind === "academic" || spec.profile.zeroCost) && <Badge tone="info">{spec.profile.kind === "academic" ? kindLabels.academic : kindLabels.product}{spec.profile.zeroCost ? ", custo zero" : ""}</Badge>}
              {openContr > 0 && <Badge tone="critical">{openContr} contradição(ões) aberta(s)</Badge>}
              {openRisks > 0 && <Badge tone="high">{openRisks} risco(s) aberto(s)</Badge>}
              <Badge>{project.pendingCount} pendência(s)</Badge>
            </div>
          </div>
        </Card>
        <div className="grid gap-2 sm:grid-cols-2">
          {phases.map((p) => {
            const v = progress.find((x) => x.id === p.id)?.value ?? 0;
            return (
              <button key={p.id} onClick={() => navigate(`/projetos/${project.id}/${phaseToPath[p.id] ?? ""}`)} className={cx("glass spotlight group flex flex-col rounded-2xl p-3.5 text-left transition hover:ring-1 hover:ring-purple-bright/40", p.id === project.phase && "ring-1 ring-gold/60")}>
                <div className="flex items-center justify-between">
                  <span className="font-brand text-[11px] tracking-[0.2em] text-lilac">{String(p.number).padStart(2, "0")}</span>
                  <ArrowRight className="size-3.5 text-fg-3 transition group-hover:translate-x-0.5 group-hover:text-gold" />
                </div>
                <div className="mt-1 text-sm font-medium text-white">{p.title}</div>
                <div className="mb-2 text-[11px] text-fg-3">{p.deliverables.join(", ")}</div>
                <ProgressBar value={v} className="mt-auto" tone={v >= 100 ? "gold" : "purple"} />
              </button>
            );
          })}
        </div>
      </div>

      <Tabs className="mb-4" value={tab} onChange={setTab} tabs={[{ id: "vision", label: "Visão do produto" }, { id: "profile", label: "Tipo de projeto" }, { id: "decisions", label: "Decisões", count: spec.decisions.length }, { id: "risks", label: "Riscos", count: openRisks }, { id: "contradictions", label: "Contradições", count: openContr }, { id: "constraints", label: "Restrições e dependências" }]} />

      {tab === "vision" && (
        <Card>
          <fieldset disabled={readOnly} className="grid gap-4 md:grid-cols-2">
            <Field label="Nome do produto"><Input value={spec.vision.name} onChange={(e) => update((d) => { d.vision.name = e.target.value; }, "Visão: nome")} /></Field>
            <Field label="Tipo de produto"><Input value={spec.vision.productType} onChange={(e) => update((d) => { d.vision.productType = e.target.value; }, "Visão: tipo")} placeholder="Ex.: SaaS web multi-tenant" /></Field>
            {visionFields.map(([k, label, rows]) => (
              <div key={k} className={rows >= 3 ? "md:col-span-2" : ""}>
                <TextBlock label={label} rows={rows} value={spec.vision[k]} disabled={readOnly} onChange={(v) => update((d) => { d.vision[k] = v; }, `Visão: ${label.toLowerCase()}`)} />
              </div>
            ))}
          </fieldset>
        </Card>
      )}

      {tab === "decisions" && (
        <CollectionEditor<Decision>
          items={spec.decisions}
          statusKind="decision"
          approveValue="approved"
          discardValue="rejected"
          noun="decisão"
          disabled={readOnly}
          mutate={(fn, s) => update((d) => fn(d.decisions), s)}
          create={() => ({ id: nextCode("DEC", spec.decisions.map((x) => x.id)), title: "Nova decisão", description: "", rationale: "", alternatives: "", phase: project.phase, status: "proposed", source: "user", createdAt: nowIso(), decidedAt: "" })}
          title={(x) => x.title}
          subtitle={(x) => `${phases.find((p) => p.id === x.phase)?.title ?? ""} · ${fmtDate(x.createdAt)}`}
          emptyTitle="Nenhuma decisão registrada"
          emptyDescription="Decisões técnicas e de produto ficam aqui com motivo e alternativas, formando o registro de decisões."
          fields={[
            { key: "title", label: "Decisão", type: "text", full: true },
            { key: "phase", label: "Fase", type: "select", options: phases.map((p) => ({ value: p.id, label: `${p.number}. ${p.title}` })) },
            { key: "description", label: "Descrição", type: "textarea" },
            { key: "rationale", label: "Motivo", type: "textarea" },
            { key: "alternatives", label: "Alternativas consideradas", type: "textarea" },
          ]}
        />
      )}

      {tab === "risks" && (
        <CollectionEditor<Risk & { status: string }>
          items={spec.risks}
          noun="risco"
          statusless
          disabled={readOnly}
          mutate={(fn, s) => update((d) => fn(d.risks as never), s)}
          create={() => ({ id: nextCode("RSK", spec.risks.map((x) => x.id)), description: "Novo risco", impact: "medium", likelihood: "medium", mitigation: "", status: "open", source: "user" })}
          title={(x) => x.description}
          badges={(x) => <Badge tone={x.impact === "high" ? "critical" : x.impact === "medium" ? "high" : "low"}>Impacto {x.impact === "high" ? "alto" : x.impact === "medium" ? "médio" : "baixo"}</Badge>}
          emptyTitle="Nenhum risco registrado"
          fields={[
            { key: "description", label: "Risco", type: "textarea" },
            { key: "status", label: "Situação", type: "select", options: [["open", "Aberto"], ["mitigated", "Mitigado"], ["accepted", "Aceito"], ["discarded", "Descartado"]].map(([value, label]) => ({ value, label })) },
            { key: "impact", label: "Impacto", type: "select", options: [["high", "Alto"], ["medium", "Médio"], ["low", "Baixo"]].map(([value, label]) => ({ value, label })) },
            { key: "likelihood", label: "Probabilidade", type: "select", options: [["high", "Alta"], ["medium", "Média"], ["low", "Baixa"]].map(([value, label]) => ({ value, label })) },
            { key: "mitigation", label: "Mitigação", type: "textarea" },
          ]}
        />
      )}

      {tab === "contradictions" && (
        <CollectionEditor<Contradiction & { status: string }>
          items={spec.contradictions}
          noun="contradição"
          statusless
          disabled={readOnly}
          mutate={(fn, s) => update((d) => fn(d.contradictions as never), s)}
          title={(x) => x.description}
          badges={(x) => <Badge tone={x.status === "open" ? "critical" : x.status === "resolved" ? "approved" : "discarded"}>{x.status === "open" ? "Aberta" : x.status === "resolved" ? "Resolvida" : "Dispensada"}</Badge>}
          emptyTitle="Nenhuma contradição detectada"
          emptyDescription="O motor de descoberta e a auditoria apontam aqui informações que se contradizem."
          fields={[
            { key: "description", label: "Contradição", type: "textarea" },
            { key: "status", label: "Situação", type: "select", options: [["open", "Aberta"], ["resolved", "Resolvida"], ["dismissed", "Dispensada"]].map(([value, label]) => ({ value, label })) },
            { key: "resolution", label: "Como foi resolvida", type: "textarea" },
          ]}
        />
      )}

      {tab === "profile" && <ProfileEditor />}

      {tab === "constraints" && (
        <div className="grid gap-6 md:grid-cols-2">
          <Card>
            <h3 className="mb-3 font-semibold">Restrições</h3>
            <ListEditor value={spec.constraints} disabled={readOnly} onChange={(v) => update((d) => { d.constraints = v; }, "Restrições")} placeholder="Ex.: orçamento de infraestrutura até R$ 500/mês" />
          </Card>
          <Card>
            <h3 className="mb-3 font-semibold">Dependências externas</h3>
            <ListEditor value={spec.dependencies} disabled={readOnly} onChange={(v) => update((d) => { d.dependencies = v; }, "Dependências")} placeholder="Ex.: conta no gateway de pagamento" />
          </Card>
        </div>
      )}

      <Modal open={!!meta} onClose={() => setMeta(null)} title="Editar projeto" footer={<><Button variant="ghost" onClick={() => setMeta(null)}>Cancelar</Button><Button variant="gold" onClick={async () => {
        if (!meta) return;
        try {
          const r = await api.patch<{ project: typeof project }>(`/api/projects/${project.id}`, meta);
          setProject(r.project);
          setMeta(null);
          toast("Projeto atualizado.");
        } catch (e) {
          toast(errorMessage(e), "error");
        }
      }}>Salvar</Button></>}>
        {meta && (
          <div className="space-y-4">
            <Field label="Nome"><Input value={meta.name} onChange={(e) => setMeta({ ...meta, name: e.target.value })} /></Field>
            <Field label="Descrição"><Textarea rows={3} value={meta.description} onChange={(e) => setMeta({ ...meta, description: e.target.value })} /></Field>
            <Field label="Status atual"><Select value={project.status} disabled options={Object.entries(statusLabels.project).map(([value, label]) => ({ value, label }))} /></Field>
            <p className="text-xs text-fg-3">O status é calculado pelo progresso. Para concluir, use a seção Validação; para arquivar, use Meus projetos.</p>
          </div>
        )}
      </Modal>
    </div>
  );
}
