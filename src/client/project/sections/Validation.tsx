import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { ShieldCheck, ShieldAlert, ArrowRight, Sparkles, CheckCircle2, Flag } from "lucide-react";
import type { Severity } from "../../../shared/schema";
import { severities } from "../../../shared/schema";
import { statusLabels } from "../../../shared/methodology";
import { api, ApiError, errorMessage } from "../../lib/api";
import { fmtDateTime } from "../../lib/i18n";
import { useApp } from "../../lib/app-state";
import { Badge, Button, Card, EmptyState, Modal, ProgressRing, Select } from "../../components/ui";
import { Markdown } from "../../components/ui/Markdown";
import { useProject } from "../ProjectContext";
import { GenerateButton, PhaseHeader } from "../common";

const sectionPath: Record<string, string> = { overview: "", discovery: "descoberta", requirements: "requisitos", features: "funcionalidades", architecture: "arquitetura", "data-model": "modelagem", ux: "ux", identity: "identidade", flows: "regras", roadmap: "planejamento", history: "historico" };
const sectionLabel: Record<string, string> = { overview: "Visão geral", discovery: "Descoberta", requirements: "Requisitos", features: "Funcionalidades", architecture: "Arquitetura", "data-model": "Modelagem", ux: "UX e UI", identity: "Identidade visual", flows: "Regras e fluxos", roadmap: "Planejamento", history: "Histórico" };
const sevLabel = statusLabels.severity as Record<string, string>;

export default function Validation() {
  const { project, spec, setProject, readOnly, flush } = useProject();
  const { toast } = useApp();
  const [sev, setSev] = useState<"all" | Severity>("all");
  const [blocked, setBlocked] = useState(false);
  const [completing, setCompleting] = useState(false);
  const v = spec.validation;
  const counts = useMemo(() => Object.fromEntries(severities.map((s) => [s, v.issues.filter((i) => i.severity === s).length])) as Record<Severity, number>, [v.issues]);
  const shown = v.issues.filter((i) => sev === "all" || i.severity === sev);
  const grouped = useMemo(() => {
    const g: Record<string, typeof shown> = {};
    for (const i of shown) (g[i.section || "overview"] ??= []).push(i);
    return g;
  }, [shown]);
  const ready = !!v.runAt && counts.critical === 0;

  const complete = async () => {
    setCompleting(true);
    try {
      await flush();
      const r = await api.patch<{ project: typeof project }>(`/api/projects/${project.id}`, { status: "completed" });
      setProject(r.project);
      toast("Projeto marcado como concluído.");
    } catch (e) {
      if (e instanceof ApiError && e.code === "critical_pending") setBlocked(true);
      else toast(errorMessage(e), "error");
    } finally {
      setCompleting(false);
    }
  };

  return (
    <div>
      <PhaseHeader phase="validation" title="Validação" description="Auditoria completa: lacunas, contradições, requisitos sem critério, funcionalidades sem tela ou modelo, dependências circulares e riscos sem mitigação. Pendências críticas impedem a conclusão." actions={
        <>
          <GenerateButton label="Executar validação" path="validate" variant="primary" />
          {project.status !== "completed" ? (
            <Button variant="gold" icon={<Flag className="size-4" />} loading={completing} disabled={readOnly || !v.runAt} onClick={complete}>Marcar como concluído</Button>
          ) : (
            <Badge tone="approved"><CheckCircle2 className="size-3" /> Concluído</Badge>
          )}
        </>
      } />
      {!v.runAt ? (
        <EmptyState icon={<ShieldCheck className="size-8 text-lilac" />} title="Validação ainda não executada" description="Execute a validação para gerar o relatório 10-validation-report.md com a pontuação de prontidão." />
      ) : (
        <div className="grid gap-6 xl:grid-cols-[300px_1fr]">
          <div className="space-y-4">
            <Card className="flex flex-col items-center gap-3 text-center">
              <ProgressRing value={v.score} size={120} stroke={10} label="prontidão" />
              <div className="flex items-center gap-2 text-sm font-semibold">{ready ? <><ShieldCheck className="size-4 text-ok" /> Sem pendências críticas</> : <><ShieldAlert className="size-4 text-danger" /> Há pendências críticas</>}</div>
              <div className="text-xs text-fg-3">Executada em {fmtDateTime(v.runAt)}</div>
              <div className="text-[11px] text-fg-3">Edições feitas depois desta execução não aparecem no relatório até você validar de novo.</div>
            </Card>
            <Card className="space-y-1.5">
              {severities.map((s) => (
                <button key={s} onClick={() => setSev(sev === s ? "all" : s)} className={`flex w-full items-center justify-between rounded-lg px-2 py-1.5 text-sm transition hover:bg-white/5 ${sev === s ? "bg-white/8" : ""}`}>
                  <Badge tone={s}>{sevLabel[s]}</Badge>
                  <span className="font-mono text-white">{counts[s]}</span>
                </button>
              ))}
            </Card>
          </div>
          <div className="min-w-0 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <h2 className="font-semibold text-white">{shown.length} apontamento(s)</h2>
              <Select value={sev} onChange={(e) => setSev(e.target.value as typeof sev)} className="w-auto py-2 text-sm" aria-label="Filtrar severidade" options={[{ value: "all", label: "Todas as severidades" }, ...severities.map((s) => ({ value: s, label: sevLabel[s] }))]} />
            </div>
            {!shown.length && <EmptyState icon={<CheckCircle2 className="size-8 text-ok" />} title="Nenhum apontamento neste filtro" />}
            {Object.entries(grouped).map(([section, list]) => (
              <Card key={section} className="p-0">
                <div className="flex items-center justify-between border-b border-white/6 px-4 py-3">
                  <span className="font-semibold text-white">{sectionLabel[section] ?? section}</span>
                  {sectionPath[section] !== undefined && <Link to={`/projetos/${project.id}/${sectionPath[section]}`} className="inline-flex items-center gap-1 text-xs text-lilac hover:underline">Abrir seção <ArrowRight className="size-3" /></Link>}
                </div>
                <ul className="divide-y divide-white/5">
                  {list.map((i) => (
                    <li key={i.id} className="flex gap-3 px-4 py-3">
                      <Badge tone={i.severity} className="mt-0.5 h-fit">{sevLabel[i.severity]}</Badge>
                      <div className="min-w-0 text-sm">
                        <div className="text-white">{i.message}</div>
                        {i.suggestion && <div className="mt-0.5 text-xs text-fg-2">{i.suggestion}</div>}
                        <div className="mt-1 text-[11px] text-fg-3">{i.category}{i.target ? ` · ${i.target}` : ""}</div>
                      </div>
                    </li>
                  ))}
                </ul>
              </Card>
            ))}
            {v.aiNotes && (
              <Card>
                <div className="mb-2 flex items-center gap-2 font-semibold text-white"><Sparkles className="size-4 text-gold" /> Parecer do Validation Agent</div>
                <Markdown content={v.aiNotes} />
              </Card>
            )}
          </div>
        </div>
      )}
      <Modal open={blocked} onClose={() => setBlocked(false)} title="Conclusão bloqueada" size="sm" footer={<Button variant="gold" onClick={() => { setBlocked(false); setSev("critical"); }}>Ver pendências críticas</Button>}>
        <p className="text-sm text-fg-2">O projeto ainda tem pendências críticas. Resolva os itens críticos e execute a validação novamente antes de marcar como concluído.</p>
      </Modal>
    </div>
  );
}
