import { lazy, Suspense, useEffect, useState } from "react";
import { NavLink, Route, Routes, useNavigate, useParams } from "react-router-dom";
import { motion } from "motion/react";
import { LayoutGrid, MessagesSquare, ListChecks, Puzzle, Network, Database, MonitorSmartphone, Palette, GitBranch, CalendarRange, ShieldCheck, Bot, History, ChevronLeft, CloudCheck, CloudUpload, CloudAlert, Loader2, Menu, X } from "lucide-react";
import { api, errorMessage } from "../lib/api";
import { useApp } from "../lib/app-state";
import { t } from "../lib/i18n";
import type { ProjectResponse } from "../lib/types";
import { statusLabels } from "../../shared/methodology";
import { Badge, Button, EmptyState, PageSkeleton, ProgressRing, cx } from "../components/ui";
import { ProjectProvider, useProject } from "./ProjectContext";
import { AcceptAllButton } from "./AcceptAll";

const Overview = lazy(() => import("./sections/Overview"));
const Discovery = lazy(() => import("./sections/Discovery"));
const Requirements = lazy(() => import("./sections/Requirements"));
const Features = lazy(() => import("./sections/Features"));
const Architecture = lazy(() => import("./sections/Architecture"));
const DataModel = lazy(() => import("./sections/DataModel"));
const UxSection = lazy(() => import("./sections/Ux"));
const IdentityStudio = lazy(() => import("./sections/IdentityStudio"));
const Rules = lazy(() => import("./sections/Rules"));
const Planning = lazy(() => import("./sections/Planning"));
const Validation = lazy(() => import("./sections/Validation"));
const Delivery = lazy(() => import("./sections/Delivery"));
const HistorySection = lazy(() => import("./sections/History"));

export const sections = [
  { path: "", label: t("section.overview"), icon: LayoutGrid, phase: "conception" },
  { path: "descoberta", label: t("section.discovery"), icon: MessagesSquare, phase: "discovery" },
  { path: "requisitos", label: t("section.requirements"), icon: ListChecks, phase: "discovery" },
  { path: "funcionalidades", label: t("section.features"), icon: Puzzle, phase: "scope" },
  { path: "arquitetura", label: t("section.architecture"), icon: Network, phase: "architecture" },
  { path: "modelagem", label: t("section.data"), icon: Database, phase: "modeling" },
  { path: "ux", label: t("section.ux"), icon: MonitorSmartphone, phase: "ux" },
  { path: "identidade", label: t("section.identity"), icon: Palette, phase: "" },
  { path: "regras", label: t("section.rules"), icon: GitBranch, phase: "rules" },
  { path: "planejamento", label: t("section.planning"), icon: CalendarRange, phase: "planning" },
  { path: "validacao", label: t("section.validation"), icon: ShieldCheck, phase: "validation" },
  { path: "entrega", label: t("section.delivery"), icon: Bot, phase: "delivery" },
  { path: "historico", label: t("section.history"), icon: History, phase: "" },
] as const;

export const phaseToPath: Record<string, string> = { conception: "", discovery: "descoberta", scope: "funcionalidades", architecture: "arquitetura", modeling: "modelagem", ux: "ux", rules: "regras", planning: "planejamento", validation: "validacao", delivery: "entrega" };

function SaveIndicator() {
  const { saveState, flush } = useProject();
  const map = {
    idle: { icon: CloudCheck, text: t("save.saved"), cls: "text-fg-3" },
    saved: { icon: CloudCheck, text: t("save.saved"), cls: "text-ok" },
    dirty: { icon: CloudUpload, text: t("save.dirty"), cls: "text-warn" },
    saving: { icon: Loader2, text: t("save.saving"), cls: "text-lilac" },
    error: { icon: CloudAlert, text: t("save.error"), cls: "text-danger" },
  }[saveState];
  return (
    <button onClick={() => flush()} className={cx("flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs hairline", map.cls)} title="Salvar agora" aria-live="polite">
      <map.icon className={cx("size-3.5", saveState === "saving" && "animate-spin")} /> {map.text}
    </button>
  );
}

function Shell() {
  const { project, phases } = useProject();
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const value = (phase: string) => phases.find((p) => p.id === phase)?.value;
  const nav = (
    <nav className="space-y-0.5" aria-label="Seções do projeto">
      {sections.map((s) => {
        const v = s.phase ? value(s.phase) : undefined;
        return (
          <NavLink key={s.path} to={`/projetos/${project.id}${s.path ? `/${s.path}` : ""}`} end onClick={() => setOpen(false)} className={({ isActive }) => cx("group relative flex items-center gap-2.5 rounded-xl px-3 py-2 text-sm transition", isActive ? "text-white" : "text-fg-2 hover:bg-white/5 hover:text-fg")}>
            {({ isActive }) => (
              <>
                {isActive && <motion.span layoutId="proj-nav" className="absolute inset-0 rounded-xl bg-purple/30 ring-1 ring-purple-bright/35" transition={{ type: "spring", stiffness: 420, damping: 34 }} />}
                <s.icon className={cx("relative size-4", isActive ? "text-gold" : "text-fg-3")} />
                <span className="relative flex-1 truncate">{s.label}</span>
                {v !== undefined && <span className={cx("relative text-[10px] tabular-nums", v >= 100 ? "text-gold" : v > 0 ? "text-lilac" : "text-fg-3")}>{v}%</span>}
              </>
            )}
          </NavLink>
        );
      })}
    </nav>
  );
  return (
    <div className="lg:grid lg:grid-cols-[250px_1fr]">
      <aside className="hidden border-r border-white/6 lg:block">
        <div className="sticky top-0 max-h-dvh space-y-5 overflow-y-auto p-4">
          <button onClick={() => navigate("/projetos")} className="flex items-center gap-1 text-xs text-fg-3 hover:text-fg"><ChevronLeft className="size-3.5" /> Meus projetos</button>
          <div className="flex items-center gap-3">
            <ProgressRing value={project.progress} size={52} stroke={5} />
            <div className="min-w-0">
              <div className="truncate font-display font-semibold text-white" title={project.name}>{project.name}</div>
              <Badge tone={project.status === "completed" ? "approved" : project.status === "archived" ? "discarded" : "suggested"}>{statusLabels.project[project.status]}</Badge>
            </div>
          </div>
          {nav}
        </div>
      </aside>
      <div className="min-w-0">
        <div className="sticky top-0 z-20 flex items-center justify-between gap-3 border-b border-white/6 bg-ink/75 px-4 py-2.5 backdrop-blur-md md:px-8">
          <div className="flex min-w-0 items-center gap-2">
            <button className="rounded-lg p-1.5 text-fg-2 lg:hidden" onClick={() => setOpen(true)} aria-label="Seções do projeto"><Menu className="size-5" /></button>
            <span className="truncate text-sm text-fg-2 lg:hidden">{project.name}</span>
            <span className="hidden text-xs text-fg-3 lg:inline">v{project.revision}</span>
          </div>
          <div className="flex shrink-0 items-center gap-2">
            <AcceptAllButton />
            <SaveIndicator />
          </div>
        </div>
        {open && (
          <div className="fixed inset-0 z-50 lg:hidden">
            <div className="absolute inset-0 bg-ink/80" onClick={() => setOpen(false)} />
            <div className="glass-strong absolute inset-y-0 left-0 w-72 overflow-y-auto rounded-none p-4">
              <button onClick={() => setOpen(false)} className="mb-3 ml-auto block rounded-lg p-1.5 text-fg-2" aria-label="Fechar"><X className="size-5" /></button>
              {nav}
            </div>
          </div>
        )}
        <div className="mx-auto w-full max-w-[1280px] px-4 py-6 md:px-8 md:py-8">
          <Suspense fallback={<PageSkeleton />}>
            <Routes>
              <Route index element={<Overview />} />
              <Route path="descoberta" element={<Discovery />} />
              <Route path="requisitos" element={<Requirements />} />
              <Route path="funcionalidades" element={<Features />} />
              <Route path="arquitetura" element={<Architecture />} />
              <Route path="modelagem" element={<DataModel />} />
              <Route path="ux" element={<UxSection />} />
              <Route path="identidade" element={<IdentityStudio />} />
              <Route path="regras" element={<Rules />} />
              <Route path="planejamento" element={<Planning />} />
              <Route path="validacao" element={<Validation />} />
              <Route path="entrega" element={<Delivery />} />
              <Route path="historico" element={<HistorySection />} />
            </Routes>
          </Suspense>
        </div>
      </div>
    </div>
  );
}

export function ProjectWorkspace() {
  const { id } = useParams();
  const { toast } = useApp();
  const navigate = useNavigate();
  const [data, setData] = useState<ProjectResponse | null>(null);
  const [error, setError] = useState("");
  useEffect(() => {
    setData(null);
    api.get<ProjectResponse>(`/api/projects/${id}`).then(setData).catch((e) => {
      setError(errorMessage(e));
      toast(errorMessage(e), "error");
    });
  }, [id, toast]);
  if (error) return <div className="p-8"><EmptyState title="Projeto indisponível" description={error} action={<Button onClick={() => navigate("/projetos")}>Voltar aos projetos</Button>} /></div>;
  if (!data) return <div className="mx-auto max-w-6xl p-8"><PageSkeleton /></div>;
  return (
    <ProjectProvider key={data.project.id} initial={data}>
      <Shell />
    </ProjectProvider>
  );
}
