import { useCallback, useEffect, useState } from "react";
import { History as HistoryIcon, RotateCcw, GitCompare, Eye, User } from "lucide-react";
import type { VersionSummary } from "../../../shared/schema";
import type { DiffLine } from "../../../shared/diff";
import { documents } from "../../../shared/methodology";
import { api, errorMessage } from "../../lib/api";
import { fmtDateTime, timeAgo } from "../../lib/i18n";
import { useApp } from "../../lib/app-state";
import { Badge, Button, Card, EmptyState, Field, Modal, Select, Skeleton, Tabs, Textarea, cx } from "../../components/ui";
import { DiffView } from "../../components/DiffView";
import { useProject } from "../ProjectContext";
import { PhaseHeader } from "../common";

const sectionNames: Record<string, string> = { vision: "Visão", knowledge: "Conhecimento", discovery: "Descoberta", decisions: "Decisões", risks: "Riscos", contradictions: "Contradições", requirements: "Requisitos", roles: "Perfis", journeys: "Jornadas", useCases: "Casos de uso", constraints: "Restrições", dependencies: "Dependências", modules: "Módulos", features: "Funcionalidades", architecture: "Arquitetura", dataModel: "Modelo de dados", ux: "UX", flows: "Fluxos", businessRules: "Regras", stateMachines: "Estados", roadmap: "Roadmap", identity: "Identidade", validation: "Validação", delivery: "Entrega", docOverrides: "Documentos editados" };
const docOptions = documents.map((d) => ({ value: d.key, label: d.path }));

interface CompareResult { from: VersionSummary; to: VersionSummary; sections: string[]; doc: string; lines: DiffLine[]; stats: { added: number; removed: number } }

export default function History() {
  const { project, readOnly, setProject, flush } = useProject();
  const { toast } = useApp();
  const [tab, setTab] = useState<"timeline" | "compare">("timeline");
  const [versions, setVersions] = useState<VersionSummary[] | null>(null);
  const [restore, setRestore] = useState<VersionSummary | null>(null);
  const [reason, setReason] = useState("");
  const [restoring, setRestoring] = useState(false);
  const [from, setFrom] = useState(0);
  const [to, setTo] = useState(0);
  const [doc, setDoc] = useState("requirements");
  const [cmp, setCmp] = useState<CompareResult | null>(null);
  const [comparing, setComparing] = useState(false);

  const load = useCallback(async () => {
    try {
      const r = await api.get<{ versions: VersionSummary[] }>(`/api/projects/${project.id}/versions`);
      setVersions(r.versions);
      if (r.versions.length) {
        setTo((t) => t || r.versions[0].version);
        setFrom((f) => f || (r.versions[1] ?? r.versions[0]).version);
      }
    } catch (e) {
      toast(errorMessage(e), "error");
    }
  }, [project.id, toast]);

  useEffect(() => { load(); }, [load, project.revision]);

  const compare = async (a = from, b = to, d = doc) => {
    if (!a || !b) return;
    setComparing(true);
    try {
      setCmp(await api.get<CompareResult>(`/api/projects/${project.id}/compare?from=${a}&to=${b}&doc=${encodeURIComponent(d)}`));
    } catch (e) {
      toast(errorMessage(e), "error");
    } finally {
      setComparing(false);
    }
  };

  const doRestore = async () => {
    if (!restore) return;
    setRestoring(true);
    try {
      await flush();
      const r = await api.post<{ project: typeof project }>(`/api/projects/${project.id}/versions/${restore.version}/restore`, { reason });
      setProject(r.project);
      toast(`Versão v${restore.version} restaurada como nova versão v${r.project.revision}.`);
      setRestore(null);
    } catch (e) {
      toast(errorMessage(e), "error");
    } finally {
      setRestoring(false);
    }
  };

  const vOptions = (versions ?? []).map((v) => ({ value: String(v.version), label: `v${v.version} · ${v.summary.slice(0, 50)}` }));

  return (
    <div>
      <PhaseHeader title="Histórico de versões" description="Cada alteração salva gera uma versão com autor, data, seções afetadas e motivo. Restaurar cria uma nova versão; nada é apagado." />
      <Tabs className="mb-5" value={tab} onChange={setTab} tabs={[{ id: "timeline", label: "Linha do tempo", count: versions?.length }, { id: "compare", label: "Comparar versões" }]} />
      {tab === "timeline" ? (
        !versions ? (
          <div className="space-y-3">{Array.from({ length: 5 }, (_, i) => <Skeleton key={i} className="h-20" />)}</div>
        ) : !versions.length ? (
          <EmptyState icon={<HistoryIcon className="size-8 text-lilac" />} title="Sem versões ainda" />
        ) : (
          <ol className="relative space-y-3 border-l border-white/10 pl-6">
            {versions.map((v) => {
              const current = v.version === project.revision;
              return (
                <li key={v.id} className="relative">
                  <span className={cx("absolute -left-[31px] top-5 size-3 rounded-full ring-4 ring-ink", current ? "bg-gold" : "bg-purple-bright/70")} />
                  <Card className="p-4">
                    <div className="flex flex-wrap items-start gap-3">
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-mono text-sm text-gold">v{v.version}</span>
                          <span className="font-medium text-white">{v.summary}</span>
                          {current && <Badge tone="gold">atual</Badge>}
                        </div>
                        <div className="mt-1 flex flex-wrap items-center gap-3 text-xs text-fg-3">
                          <span className="inline-flex items-center gap-1"><User className="size-3" /> {v.author || "Sistema"}</span>
                          <span title={fmtDateTime(v.createdAt)}>{timeAgo(v.createdAt)}</span>
                        </div>
                        {v.sections.length > 0 && <div className="mt-2 flex flex-wrap gap-1">{v.sections.map((s) => <Badge key={s}>{sectionNames[s] ?? s}</Badge>)}</div>}
                        {v.reason && <div className="mt-2 rounded-lg bg-gold/5 px-3 py-1.5 text-xs text-fg-2 ring-1 ring-gold/20">Motivo: {v.reason}</div>}
                      </div>
                      <div className="flex gap-1">
                        {v.version > 1 && <Button size="sm" variant="ghost" icon={<Eye className="size-3.5" />} onClick={() => { const prev = versions.find((x) => x.version < v.version)?.version ?? v.version - 1; setFrom(prev); setTo(v.version); setTab("compare"); compare(prev, v.version, doc); }}>Ver mudanças</Button>}
                        {!current && !readOnly && <Button size="sm" variant="subtle" icon={<RotateCcw className="size-3.5" />} onClick={() => { setReason(""); setRestore(v); }}>Restaurar</Button>}
                      </div>
                    </div>
                  </Card>
                </li>
              );
            })}
          </ol>
        )
      ) : (
        <div className="space-y-4">
          <Card className="grid gap-3 md:grid-cols-[1fr_1fr_1fr_auto] md:items-end">
            <Field label="De"><Select value={String(from)} onChange={(e) => setFrom(Number(e.target.value))} options={vOptions} /></Field>
            <Field label="Para"><Select value={String(to)} onChange={(e) => setTo(Number(e.target.value))} options={vOptions} /></Field>
            <Field label="Documento"><Select value={doc} onChange={(e) => setDoc(e.target.value)} options={docOptions} /></Field>
            <Button variant="gold" loading={comparing} disabled={!from || !to || from === to} icon={<GitCompare className="size-4" />} onClick={() => compare()}>Comparar</Button>
          </Card>
          {cmp && (
            <>
              <div className="flex flex-wrap items-center gap-2 text-sm">
                <span className="text-fg-2">v{cmp.from.version} → v{cmp.to.version}</span>
                <Badge tone="approved">+{cmp.stats.added}</Badge>
                <Badge tone="rejected">-{cmp.stats.removed}</Badge>
                <span className="text-fg-3">Seções alteradas:</span>
                {cmp.sections.length ? cmp.sections.map((s) => <Badge key={s}>{sectionNames[s] ?? s}</Badge>) : <span className="text-fg-3">nenhuma</span>}
              </div>
              <DiffView lines={cmp.lines} />
            </>
          )}
          {!cmp && <EmptyState icon={<GitCompare className="size-8 text-lilac" />} title="Escolha duas versões" description="A comparação mostra as seções alteradas e as diferenças no documento escolhido." />}
        </div>
      )}
      <Modal open={!!restore} onClose={() => setRestore(null)} title={`Restaurar v${restore?.version ?? ""}`} footer={<><Button variant="ghost" onClick={() => setRestore(null)}>Cancelar</Button><Button variant="gold" loading={restoring} disabled={reason.trim().length < 3} onClick={doRestore}>Restaurar</Button></>}>
        <div className="space-y-3 text-sm text-fg-2">
          <p>O conteúdo da versão v{restore?.version} vira uma nova versão. A versão atual continua no histórico e pode ser recuperada.</p>
          <Field label="Motivo da restauração" required><Textarea rows={3} value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Ex.: desfazer a troca de stack feita por engano" /></Field>
        </div>
      </Modal>
    </div>
  );
}
