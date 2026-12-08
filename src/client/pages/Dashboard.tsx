import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { motion } from "motion/react";
import { FolderKanban, AlertTriangle, FileText, Gauge, Plus, ArrowRight, Clock, Activity as ActivityIcon } from "lucide-react";
import { api, errorMessage } from "../lib/api";
import { useApp } from "../lib/app-state";
import { timeAgo } from "../lib/i18n";
import type { Dashboard as DashboardData, ProjectSummary } from "../lib/types";
import { statusLabels, phases } from "../../shared/methodology";
import { Button, Card, EmptyState, PageSkeleton, ProgressBar, ProgressRing, Stat, cx } from "../components/ui";
import { AiChip, Emblem, Page } from "../layout/AppShell";

const statusOrder = ["discovery", "specifying", "awaiting_validation", "completed", "archived"] as const;

function StatusBars({ data }: { data: Record<string, number> }) {
  const max = Math.max(1, ...statusOrder.map((s) => data[s] ?? 0));
  const [hover, setHover] = useState<string | null>(null);
  return (
    <div className="space-y-2.5" role="table" aria-label="Projetos por status">
      {statusOrder.map((s) => {
        const v = data[s] ?? 0;
        return (
          <div key={s} role="row" className="group relative grid grid-cols-[9.5rem_1fr_2rem] items-center gap-3 py-1" onMouseEnter={() => setHover(s)} onMouseLeave={() => setHover(null)}>
            <span role="cell" className="truncate text-sm text-fg-2">{statusLabels.project[s]}</span>
            <div role="cell" className="relative h-3">
              <div className="absolute inset-y-0 left-0 right-0 rounded-[4px] bg-white/[0.04]" />
              <motion.div className={cx("absolute inset-y-0 left-0 rounded-r-[4px] bg-gradient-to-r from-purple-deep to-purple-bright", hover === s && "brightness-125")} initial={{ width: 0 }} animate={{ width: `${(v / max) * 100}%` }} transition={{ duration: 0.8, ease: [0.22, 0.8, 0.2, 1] }} />
              {hover === s && <span className="absolute -top-8 left-0 z-10 whitespace-nowrap rounded-lg bg-night-3 px-2 py-1 text-xs text-fg shadow-lg ring-1 ring-white/10">{statusLabels.project[s]}: {v} projeto(s)</span>}
            </div>
            <span role="cell" className="text-right font-display text-sm tabular-nums text-fg">{v}</span>
          </div>
        );
      })}
    </div>
  );
}

function ProjectRow({ p }: { p: ProjectSummary }) {
  const phase = phases.find((x) => x.id === p.phase);
  return (
    <Link to={`/projetos/${p.id}`} className="group flex items-center gap-4 rounded-2xl px-3 py-3 transition hover:bg-white/5">
      <ProgressRing value={p.progress} size={46} stroke={4} />
      <div className="min-w-0 flex-1">
        <div className="truncate font-medium text-white group-hover:text-gold">{p.name}</div>
        <div className="truncate text-xs text-fg-3">Fase {phase?.number}: {phase?.title} · {statusLabels.project[p.status]}</div>
      </div>
      <div className="hidden text-right text-xs text-fg-3 sm:block">
        <Clock className="mb-0.5 inline size-3" /> {timeAgo(p.lastOpenedAt)}
      </div>
      <ArrowRight className="size-4 text-fg-3 transition group-hover:translate-x-0.5 group-hover:text-gold" />
    </Link>
  );
}

export function Dashboard() {
  const { user, toast } = useApp();
  const navigate = useNavigate();
  const [data, setData] = useState<DashboardData | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    api.get<DashboardData>("/api/dashboard").then(setData).catch((e) => {
      setError(errorMessage(e));
      toast(errorMessage(e), "error");
    });
  }, [toast]);

  if (error && !data) return <Page><EmptyState title="Não foi possível carregar o dashboard" description={error} action={<Button onClick={() => location.reload()}>Tentar novamente</Button>} /></Page>;
  if (!data) return <Page><PageSkeleton /></Page>;

  const hour = new Date().getHours();
  const greet = hour < 12 ? "Bom dia" : hour < 18 ? "Boa tarde" : "Boa noite";

  return (
    <Page wide>
      <section className="relative mb-8 overflow-hidden rounded-[28px] p-6 hairline md:p-10" style={{ background: "radial-gradient(70% 90% at 85% 30%, rgba(163,8,200,0.35), transparent 70%), radial-gradient(40% 60% at 90% 40%, rgba(252,207,2,0.08), transparent 70%), rgba(18,11,27,0.6)" }}>
        <div className="floor opacity-30">
          <i />
        </div>
        <div className="relative z-10 grid items-center gap-6 md:grid-cols-[1fr_280px]">
          <div>
            <div className="flex flex-wrap items-center gap-3">
              <span className="pulse-dot" />
              <span className="text-sm text-fg-2">{greet}, {user?.name.split(" ")[0]}</span>
              <AiChip available={data.ai.available && data.ai.enabled} label={data.ai.provider ? `${data.ai.provider.label.split(" (")[0]} · ${data.ai.provider.model}` : undefined} />
            </div>
            <h1 className="mt-4 text-3xl font-bold leading-tight text-white md:text-5xl">
              Especifique antes de <span className="text-gradient-gold">implementar</span>.
            </h1>
            <p className="mt-3 max-w-xl text-fg-2">Cada projeto percorre as 10 fases do CK Product Engineering Framework até virar um pacote completo para agentes de IA.</p>
            <div className="mt-6 flex flex-wrap gap-3">
              <Button variant="gold" size="lg" icon={<Plus className="size-4" />} onClick={() => navigate("/novo")}>Novo projeto</Button>
              <Button variant="outline" size="lg" onClick={() => navigate("/projetos")}>Ver projetos</Button>
            </div>
          </div>
          <div className="relative hidden aspect-square md:block">
            <div className="glow-purple absolute inset-[6%] rounded-full" />
            <Emblem className="relative h-full w-full" />
          </div>
        </div>
      </section>

      <div className="mb-8 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Stat label="Projetos" value={data.totals.projects} hint={`${data.byStatus.completed ?? 0} concluído(s)`} icon={<FolderKanban className="size-5" />} />
        <Stat label="Progresso médio" value={`${data.totals.avgProgress}%`} hint="Média das fases" icon={<Gauge className="size-5" />} />
        <Stat label="Pendências" value={data.totals.pending} hint="Itens a validar ou decidir" icon={<AlertTriangle className="size-5" />} />
        <Stat label="Documentos" value={data.totals.documents} hint="Gerados a partir das especificações" icon={<FileText className="size-5" />} />
      </div>

      {data.totals.projects === 0 ? (
        <EmptyState icon={<FolderKanban className="size-6" />} title="Nenhum projeto ainda" description="Comece pela ideia. O motor de descoberta faz as perguntas certas e monta a especificação com você." action={<Button variant="gold" icon={<Plus className="size-4" />} onClick={() => navigate("/novo")}>Criar o primeiro projeto</Button>} />
      ) : (
        <div className="grid gap-6 xl:grid-cols-[1.4fr_1fr]">
          <Card>
            <div className="mb-3 flex items-center justify-between">
              <h2 className="text-lg font-semibold">Abertos recentemente</h2>
              <Link to="/projetos" className="text-sm text-fg-2 hover:text-gold">Ver todos</Link>
            </div>
            <div className="-mx-2">{data.recent.map((p) => <ProjectRow key={p.id} p={p} />)}</div>
          </Card>
          <div className="space-y-6">
            <Card>
              <h2 className="mb-4 text-lg font-semibold">Projetos por status</h2>
              <StatusBars data={data.byStatus} />
            </Card>
            {data.attention.length > 0 && (
              <Card>
                <h2 className="mb-3 text-lg font-semibold">Precisam de atenção</h2>
                <ul className="space-y-3">
                  {data.attention.map((p) => (
                    <li key={p.id}>
                      <Link to={`/projetos/${p.id}/validacao`} className="flex items-center justify-between gap-3 text-sm hover:text-gold">
                        <span className="truncate">{p.name}</span>
                        <span className="shrink-0 text-xs text-warn">{p.pendingCount} pendência(s)</span>
                      </Link>
                      <ProgressBar value={p.progress} className="mt-1.5" />
                    </li>
                  ))}
                </ul>
              </Card>
            )}
          </div>
          <Card className="xl:col-span-2">
            <h2 className="mb-3 flex items-center gap-2 text-lg font-semibold"><ActivityIcon className="size-4 text-lilac" /> Atividade recente</h2>
            <ol className="relative space-y-3 border-l border-white/10 pl-5">
              {data.activity.map((a) => (
                <li key={a.id} className="relative text-sm">
                  <span className="absolute -left-[25px] top-1.5 size-2.5 rounded-full bg-gold ring-4 ring-gold/15" />
                  {a.project_id ? <Link to={`/projetos/${a.project_id}`} className="text-fg hover:text-gold">{a.message}</Link> : <span className="text-fg">{a.message}</span>}
                  <span className="ml-2 text-xs text-fg-3">{timeAgo(a.created_at)}</span>
                </li>
              ))}
            </ol>
          </Card>
        </div>
      )}
    </Page>
  );
}
