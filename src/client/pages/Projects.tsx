import { useEffect, useMemo, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { AnimatePresence, motion } from "motion/react";
import { Plus, Search, Copy, Archive, Trash2, MoreHorizontal, FolderKanban, ArchiveRestore } from "lucide-react";
import { api, errorMessage } from "../lib/api";
import { useApp } from "../lib/app-state";
import { timeAgo } from "../lib/i18n";
import type { ProjectSummary } from "../lib/types";
import { statusLabels, phases } from "../../shared/methodology";
import { templates } from "../../shared/templates";
import { Badge, Button, Card, EmptyState, Input, Modal, ProgressBar, SectionHeader, Skeleton, Tabs } from "../components/ui";
import { Page } from "../layout/AppShell";

type Filter = "all" | "discovery" | "specifying" | "awaiting_validation" | "completed" | "archived";

export function Projects() {
  const { toast } = useApp();
  const navigate = useNavigate();
  const [items, setItems] = useState<ProjectSummary[] | null>(null);
  const [filter, setFilter] = useState<Filter>("all");
  const [q, setQ] = useState("");
  const [menu, setMenu] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState<ProjectSummary | null>(null);
  const [dup, setDup] = useState<{ p: ProjectSummary; name: string } | null>(null);
  const [busy, setBusy] = useState(false);

  const load = () => api.get<{ projects: ProjectSummary[] }>("/api/projects").then((r) => setItems(r.projects)).catch((e) => toast(errorMessage(e), "error"));
  useEffect(() => {
    load();
  }, []);

  const shown = useMemo(() => (items ?? []).filter((p) => (filter === "all" ? p.status !== "archived" : p.status === filter) && (!q || `${p.name} ${p.description}`.toLowerCase().includes(q.toLowerCase()))), [items, filter, q]);
  const count = (f: Filter) => (items ?? []).filter((p) => (f === "all" ? p.status !== "archived" : p.status === f)).length;

  const setStatus = async (p: ProjectSummary, status: string) => {
    setMenu(null);
    try {
      await api.patch(`/api/projects/${p.id}`, { status });
      toast(status === "archived" ? "Projeto arquivado." : "Projeto reativado.");
      load();
    } catch (e) {
      toast(errorMessage(e), "error");
    }
  };

  return (
    <Page wide>
      <SectionHeader eyebrow="Portfólio" title="Meus projetos" description="Todos os projetos em especificação, com fase atual, progresso e pendências." actions={<Button variant="gold" icon={<Plus className="size-4" />} onClick={() => navigate("/novo")}>Novo projeto</Button>} />
      <div className="mb-6 flex flex-wrap items-center gap-3">
        <Tabs value={filter} onChange={setFilter} tabs={[{ id: "all", label: "Ativos", count: count("all") }, { id: "discovery", label: statusLabels.project.discovery, count: count("discovery") }, { id: "specifying", label: statusLabels.project.specifying, count: count("specifying") }, { id: "awaiting_validation", label: statusLabels.project.awaiting_validation, count: count("awaiting_validation") }, { id: "completed", label: statusLabels.project.completed, count: count("completed") }, { id: "archived", label: statusLabels.project.archived, count: count("archived") }]} />
        <div className="relative ml-auto w-full sm:w-72">
          <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-fg-3" />
          <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Filtrar por nome" className="pl-9" aria-label="Filtrar projetos" />
        </div>
      </div>
      {!items ? (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">{[0, 1, 2].map((i) => <Skeleton key={i} className="h-48" />)}</div>
      ) : !shown.length ? (
        <EmptyState icon={<FolderKanban className="size-6" />} title={items.length ? "Nenhum projeto neste filtro" : "Nenhum projeto ainda"} description={items.length ? "Ajuste os filtros ou a busca." : "Crie um projeto a partir de uma ideia ou de um template."} action={!items.length && <Button variant="gold" onClick={() => navigate("/novo")}>Criar projeto</Button>} />
      ) : (
        <motion.div layout className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          <AnimatePresence>
            {shown.map((p) => {
              const phase = phases.find((x) => x.id === p.phase);
              const tpl = templates.find((t) => t.id === p.templateId);
              return (
                <motion.div key={p.id} layout initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, scale: 0.96 }}>
                  <Card spotlight className="group relative flex h-full flex-col">
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <Link to={`/projetos/${p.id}`} className="block truncate text-lg font-semibold text-white after:absolute after:inset-0 group-hover:text-gold">{p.name}</Link>
                        <div className="mt-1 text-xs text-fg-3">{tpl?.name ?? "Projeto"} · atualizado {timeAgo(p.updatedAt)}</div>
                      </div>
                      <div className="relative z-10">
                        <button onClick={() => setMenu(menu === p.id ? null : p.id)} className="rounded-lg p-1.5 text-fg-3 hover:bg-white/8 hover:text-fg" aria-label="Ações do projeto">
                          <MoreHorizontal className="size-4" />
                        </button>
                        {menu === p.id && (
                          <div className="glass-strong absolute right-0 top-9 z-20 w-48 p-1.5 text-sm" onMouseLeave={() => setMenu(null)}>
                            <button className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 hover:bg-white/6" onClick={() => { setMenu(null); setDup({ p, name: `${p.name} (cópia)` }); }}><Copy className="size-4" /> Duplicar</button>
                            {p.status === "archived" ? (
                              <button className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 hover:bg-white/6" onClick={() => setStatus(p, "specifying")}><ArchiveRestore className="size-4" /> Reativar</button>
                            ) : (
                              <button className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 hover:bg-white/6" onClick={() => setStatus(p, "archived")}><Archive className="size-4" /> Arquivar</button>
                            )}
                            <button className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-danger hover:bg-danger/10" onClick={() => { setMenu(null); setConfirmDelete(p); }}><Trash2 className="size-4" /> Excluir</button>
                          </div>
                        )}
                      </div>
                    </div>
                    {p.description && <p className="mt-3 line-clamp-2 text-sm text-fg-2">{p.description}</p>}
                    <div className="mt-auto pt-5">
                      <div className="mb-2 flex items-center justify-between text-xs">
                        <span className="text-fg-2">Fase {phase?.number}: {phase?.title}</span>
                        <span className="font-display font-semibold text-gold tabular-nums">{p.progress}%</span>
                      </div>
                      <ProgressBar value={p.progress} />
                      <div className="mt-3 flex flex-wrap gap-1.5">
                        <Badge tone={p.status === "completed" ? "approved" : p.status === "awaiting_validation" ? "needs_validation" : p.status === "archived" ? "discarded" : "suggested"}>{statusLabels.project[p.status]}</Badge>
                        {p.pendingCount > 0 && <Badge tone="pending">{p.pendingCount} pendência(s)</Badge>}
                        <Badge>{p.documentCount} docs</Badge>
                      </div>
                    </div>
                  </Card>
                </motion.div>
              );
            })}
          </AnimatePresence>
        </motion.div>
      )}
      <Modal open={!!confirmDelete} onClose={() => setConfirmDelete(null)} title="Excluir projeto?" size="sm" footer={
        <>
          <Button variant="ghost" onClick={() => setConfirmDelete(null)}>Cancelar</Button>
          <Button variant="danger" loading={busy} onClick={async () => {
            if (!confirmDelete) return;
            setBusy(true);
            try {
              await api.del(`/api/projects/${confirmDelete.id}`);
              toast("Projeto excluído.");
              setConfirmDelete(null);
              load();
            } catch (e) {
              toast(errorMessage(e), "error");
            } finally {
              setBusy(false);
            }
          }}>Excluir definitivamente</Button>
        </>
      }>
        <p className="text-sm text-fg-2">"{confirmDelete?.name}" deixará de aparecer na sua lista. Se quiser apenas tirá-lo de circulação, prefira <strong className="text-fg">Arquivar</strong>, que pode ser desfeito.</p>
      </Modal>
      <Modal open={!!dup} onClose={() => setDup(null)} title="Duplicar projeto" size="sm" footer={
        <>
          <Button variant="ghost" onClick={() => setDup(null)}>Cancelar</Button>
          <Button variant="primary" loading={busy} onClick={async () => {
            if (!dup) return;
            setBusy(true);
            try {
              const r = await api.post<{ project: ProjectSummary }>(`/api/projects/${dup.p.id}/duplicate`, { name: dup.name });
              toast("Projeto duplicado.");
              setDup(null);
              navigate(`/projetos/${r.project.id}`);
            } catch (e) {
              toast(errorMessage(e), "error");
            } finally {
              setBusy(false);
            }
          }}>Duplicar</Button>
        </>
      }>
        <p className="mb-3 text-sm text-fg-2">A cópia mantém toda a especificação, sem o histórico de conversa e sem edições manuais de documentos.</p>
        <Input value={dup?.name ?? ""} onChange={(e) => dup && setDup({ ...dup, name: e.target.value })} aria-label="Nome da cópia" />
      </Modal>
    </Page>
  );
}
