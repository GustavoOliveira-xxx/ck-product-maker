import { lazy, Suspense, useEffect, useState, type ReactNode } from "react";
import { NavLink, Outlet, useLocation, useNavigate } from "react-router-dom";
import { AnimatePresence, motion } from "motion/react";
import { LayoutDashboard, FolderKanban, PlusCircle, Palette, Bot, Settings, LogOut, Search, Menu, X, Sparkles, PlayCircle } from "lucide-react";
import { useApp } from "../lib/app-state";
import { api } from "../lib/api";
import { t } from "../lib/i18n";
import { Background } from "../components/brand/Background";
import { Wordmark } from "../components/brand/Logo";
import { VinhetaGate } from "../components/brand/Vinheta";
import { cx, Input, Modal, Spinner } from "../components/ui";
import type { ProjectSummary } from "../lib/types";

const nav = [
  { to: "/", label: t("nav.dashboard"), icon: LayoutDashboard, end: true },
  { to: "/projetos", label: t("nav.projects"), icon: FolderKanban },
  { to: "/novo", label: t("nav.new"), icon: PlusCircle },
  { to: "/identidades", label: t("nav.identities"), icon: Palette },
  { to: "/entrega", label: t("nav.delivery"), icon: Bot },
  { to: "/configuracoes", label: t("nav.settings"), icon: Settings },
];

function NavItems({ onNavigate }: { onNavigate?: () => void }) {
  return (
    <nav className="space-y-1" aria-label="Navegação principal">
      {nav.map((n) => (
        <NavLink key={n.to} to={n.to} end={n.end} onClick={onNavigate} className={({ isActive }) => cx("group relative flex items-center gap-3 rounded-2xl px-3 py-2.5 text-sm transition", isActive ? "text-white" : "text-fg-2 hover:bg-white/5 hover:text-fg")}>
          {({ isActive }) => (
            <>
              {isActive && <motion.span layoutId="nav-active" className="absolute inset-0 rounded-2xl bg-gradient-to-r from-purple/45 to-purple-deep/20 ring-1 ring-purple-bright/35" transition={{ type: "spring", stiffness: 420, damping: 34 }} />}
              <n.icon className={cx("relative size-[18px]", isActive ? "text-gold" : "text-fg-3 group-hover:text-lilac")} />
              <span className="relative">{n.label}</span>
            </>
          )}
        </NavLink>
      ))}
    </nav>
  );
}

function GlobalSearch({ open, onClose }: { open: boolean; onClose: () => void }) {
  const [q, setQ] = useState("");
  const [loading, setLoading] = useState(false);
  const [results, setResults] = useState<Array<{ project: ProjectSummary; hits: Array<{ kind: string; id: string; title: string; snippet: string; section: string }> }>>([]);
  const navigate = useNavigate();
  useEffect(() => {
    if (!open) return;
    if (q.trim().length < 2) {
      setResults([]);
      return;
    }
    setLoading(true);
    const tm = setTimeout(() => {
      api.get<{ results: typeof results }>(`/api/search?q=${encodeURIComponent(q)}`).then((r) => setResults(r.results)).catch(() => setResults([])).finally(() => setLoading(false));
    }, 250);
    return () => clearTimeout(tm);
  }, [q, open]);
  const sectionPath: Record<string, string> = { requirements: "requisitos", features: "funcionalidades", history: "historico", discovery: "descoberta", "data-model": "modelagem", ux: "ux", flows: "regras", roadmap: "planejamento" };
  const go = (path: string) => {
    onClose();
    navigate(path);
  };
  return (
    <Modal open={open} onClose={onClose} title="Buscar" size="lg">
      <div className="relative">
        <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-fg-3" />
        <Input autoFocus value={q} onChange={(e) => setQ(e.target.value)} placeholder="Requisitos, funcionalidades, decisões, entidades, telas..." className="pl-9" />
        {loading && <Spinner className="absolute right-3 top-1/2 -translate-y-1/2" />}
      </div>
      <div className="mt-4 space-y-4">
        {q.trim().length >= 2 && !loading && !results.length && <p className="text-sm text-fg-3">Nenhum resultado para "{q}".</p>}
        {results.map((r) => (
          <div key={r.project.id}>
            <button onClick={() => go(`/projetos/${r.project.id}`)} className="mb-1.5 text-sm font-semibold text-white hover:text-gold">{r.project.name}</button>
            <div className="space-y-1">
              {r.hits.map((h) => (
                <button key={`${h.kind}-${h.id}`} onClick={() => go(`/projetos/${r.project.id}/${sectionPath[h.section] ?? ""}`)} className="block w-full rounded-xl px-3 py-2 text-left text-sm transition hover:bg-white/5">
                  <span className="font-mono text-xs text-gold">{h.id}</span> <span className="text-fg">{h.title}</span>
                  <span className="mt-0.5 block truncate text-xs text-fg-3">{h.snippet}</span>
                </button>
              ))}
            </div>
          </div>
        ))}
      </div>
    </Modal>
  );
}

export function AppShell() {
  const { user, logout, settings, reducedMotion } = useApp();
  const [mobile, setMobile] = useState(false);
  const [search, setSearch] = useState(false);
  const [replay, setReplay] = useState(0);
  const loc = useLocation();
  const navigate = useNavigate();

  useEffect(() => setMobile(false), [loc.pathname]);
  useEffect(() => {
    const on = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setSearch(true);
      }
    };
    window.addEventListener("keydown", on);
    return () => window.removeEventListener("keydown", on);
  }, []);

  const sidebar = (onNavigate?: () => void) => (
    <div className="flex h-full flex-col gap-6 p-4">
      <button onClick={() => navigate("/")} className="px-1 text-left" aria-label="Ir para o Dashboard">
        <Wordmark />
      </button>
      <button onClick={() => setSearch(true)} className="flex items-center gap-2 rounded-2xl bg-white/4 px-3 py-2 text-sm text-fg-3 hairline transition hover:text-fg">
        <Search className="size-4" />
        <span className="flex-1 text-left">{t("nav.search")}</span>
        <kbd className="rounded-md bg-white/8 px-1.5 text-[10px]">Ctrl K</kbd>
      </button>
      <NavItems onNavigate={onNavigate} />
      <div className="mt-auto space-y-3">
        <button onClick={() => setReplay((n) => n + 1)} className="flex w-full items-center gap-2 rounded-2xl px-3 py-2 text-xs text-fg-3 transition hover:bg-white/5 hover:text-fg">
          <PlayCircle className="size-4 text-lilac" /> Assistir à vinheta CK
        </button>
        <div className="glass flex items-center gap-3 rounded-2xl p-3">
          <div className="flex size-9 items-center justify-center rounded-xl bg-gradient-to-b from-gold to-gold-deep font-display text-sm font-bold text-ink">{user?.name.slice(0, 1).toUpperCase()}</div>
          <div className="min-w-0 flex-1">
            <div className="truncate text-sm font-medium">{user?.name}</div>
            <div className="truncate text-[11px] text-fg-3">{user?.role === "admin" ? "Administrador" : "Membro"}</div>
          </div>
          <button onClick={() => logout().then(() => navigate("/entrar"))} className="rounded-lg p-1.5 text-fg-3 transition hover:bg-white/8 hover:text-fg" aria-label={t("nav.logout")} title={t("nav.logout")}>
            <LogOut className="size-4" />
          </button>
        </div>
      </div>
    </div>
  );

  return (
    <div className="min-h-dvh">
      <Background mode={settings.ui.background} reduced={reducedMotion} />
      <VinhetaGate force={replay || undefined} />
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-72 border-r border-white/6 bg-ink/40 lg:block">{sidebar()}</aside>
      <header className="sticky top-0 z-30 flex items-center justify-between border-b border-white/6 bg-ink/80 px-4 py-3 lg:hidden">
        <Wordmark compact />
        <div className="flex items-center gap-1">
          <button onClick={() => setSearch(true)} className="rounded-xl p-2 text-fg-2" aria-label="Buscar">
            <Search className="size-5" />
          </button>
          <button onClick={() => setMobile(true)} className="rounded-xl p-2 text-fg-2" aria-label="Abrir menu">
            <Menu className="size-5" />
          </button>
        </div>
      </header>
      <AnimatePresence>
        {mobile && (
          <motion.div className="fixed inset-0 z-50 lg:hidden" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
            <div className="absolute inset-0 bg-ink/80" onClick={() => setMobile(false)} />
            <motion.aside className="glass-strong absolute inset-y-0 left-0 w-[86%] max-w-xs rounded-none" initial={{ x: "-100%" }} animate={{ x: 0 }} exit={{ x: "-100%" }} transition={{ type: "spring", stiffness: 380, damping: 36 }}>
              <button onClick={() => setMobile(false)} className="absolute right-3 top-3 rounded-xl p-2 text-fg-2" aria-label="Fechar menu">
                <X className="size-5" />
              </button>
              {sidebar(() => setMobile(false))}
            </motion.aside>
          </motion.div>
        )}
      </AnimatePresence>
      <main className="lg:pl-72">
        <Outlet />
      </main>
      <GlobalSearch open={search} onClose={() => setSearch(false)} />
    </div>
  );
}

export function Page({ children, wide = false }: { children: ReactNode; wide?: boolean }) {
  const { reducedMotion } = useApp();
  return (
    <motion.div initial={reducedMotion ? false : { opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.45, ease: [0.22, 0.8, 0.2, 1] }} className={cx("mx-auto w-full px-4 py-6 md:px-8 md:py-10", wide ? "max-w-[1500px]" : "max-w-6xl")}>
      {children}
    </motion.div>
  );
}

const Emblem3DLazy = lazy(() => import("../components/brand/Emblem3D"));

export function Emblem({ className, interactive = true }: { className?: string; interactive?: boolean }) {
  const { settings, reducedMotion } = useApp();
  if (!settings.ui.three) return <img src="/brand/ck-logo.svg" alt="CK" className={cx(className, !reducedMotion && "float-soft", "object-contain p-[16%]")} />;
  return (
    <Suspense fallback={<img src="/brand/ck-logo.svg" alt="" className={cx(className, "object-contain p-[16%] opacity-60")} />}>
      <Emblem3DLazy className={className} interactive={interactive} reduced={reducedMotion} />
    </Suspense>
  );
}

export function AiChip({ available, label }: { available: boolean; label?: string }) {
  return (
    <span className={cx("inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-medium ring-1 ring-inset", available ? "bg-gold/10 text-gold ring-gold/30" : "bg-white/6 text-fg-2 ring-white/12")}>
      <Sparkles className="size-3" />
      {available ? label ?? "IA ativa" : "Motor local"}
    </span>
  );
}
