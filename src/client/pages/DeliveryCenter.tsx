import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Bot, Download, FolderTree, ArrowRight, Code2, PenTool, Image as ImageIcon, Package } from "lucide-react";
import { api, download, errorMessage } from "../lib/api";
import { useApp } from "../lib/app-state";
import type { ProjectSummary } from "../lib/types";
import { deliveryTargets } from "../../shared/delivery";
import { statusLabels } from "../../shared/methodology";
import { Badge, Button, Card, EmptyState, PageSkeleton, ProgressRing, SectionHeader } from "../components/ui";
import { Page } from "../layout/AppShell";

const tree = `nome-do-projeto/
├── README.md
├── project/
│   ├── 01-project-vision.md ... 10-validation-report.md
│   └── spec.json
├── identity/
│   ├── VISUAL_IDENTITY_BRIEF.md
│   ├── VISUAL_DESIGN_AI_PROMPT.md
│   ├── design-tokens.json
│   └── references/   (logos, personagens e referências enviadas)
└── ai-agents/
    ├── CLAUDE.md
    ├── AGENTS.md
    ├── IMPLEMENTATION_GUIDE.md
    ├── TASKS.md
    ├── DEVELOPMENT_PROMPT.md
    └── prompts/      (Claude Code, Codex, genérico, IA de design, IA de imagem)`;

export function DeliveryCenter() {
  const { toast } = useApp();
  const [items, setItems] = useState<ProjectSummary[] | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  useEffect(() => {
    api.get<{ projects: ProjectSummary[] }>("/api/projects").then((r) => setItems(r.projects.filter((p) => p.status !== "archived"))).catch((e) => toast(errorMessage(e), "error"));
  }, [toast]);
  if (!items) return <Page><PageSkeleton /></Page>;
  const icon = (k: string) => (k === "code" ? Code2 : k === "design" ? PenTool : ImageIcon);
  return (
    <Page wide>
      <SectionHeader eyebrow="AI Delivery Center" title="Pacotes prontos para agentes de IA" description="Exporte a especificação completa em Markdown, JSON ou ZIP, com prompts por ferramenta. Os modelos seguem as convenções conhecidas de cada ferramenta; confirme particularidades na documentação atual de cada uma." />
      <div className="grid gap-6 xl:grid-cols-[1.3fr_1fr]">
        <Card>
          <h2 className="mb-4 flex items-center gap-2 text-lg font-semibold"><Package className="size-5 text-gold" /> Projetos</h2>
          {!items.length ? (
            <EmptyState icon={<Bot className="size-6" />} title="Nenhum projeto para entregar" description="Crie um projeto e avance nas fases para gerar o pacote." />
          ) : (
            <ul className="divide-y divide-white/6">
              {items.map((p) => (
                <li key={p.id} className="flex flex-wrap items-center gap-4 py-3">
                  <ProgressRing value={p.progress} size={44} stroke={4} />
                  <div className="min-w-0 flex-1">
                    <div className="truncate font-medium text-white">{p.name}</div>
                    <div className="mt-0.5 flex flex-wrap gap-1.5">
                      <Badge tone={p.status === "completed" ? "approved" : "suggested"}>{statusLabels.project[p.status]}</Badge>
                      {p.pendingCount > 0 && <Badge tone="pending">{p.pendingCount} pendência(s)</Badge>}
                    </div>
                  </div>
                  <Button size="sm" variant="subtle" loading={busy === p.id} icon={<Download className="size-3.5" />} onClick={async () => {
                    setBusy(p.id);
                    try {
                      await download(`/api/projects/${p.id}/export?format=zip`);
                    } catch (e) {
                      toast(errorMessage(e), "error");
                    } finally {
                      setBusy(null);
                    }
                  }}>ZIP</Button>
                  <Link to={`/projetos/${p.id}/entrega`} className="inline-flex items-center gap-1 text-sm text-gold hover:underline">Abrir entrega <ArrowRight className="size-3.5" /></Link>
                </li>
              ))}
            </ul>
          )}
        </Card>
        <div className="space-y-6">
          <Card>
            <h2 className="mb-3 flex items-center gap-2 text-lg font-semibold"><FolderTree className="size-5 text-lilac" /> Estrutura do pacote</h2>
            <pre className="overflow-x-auto rounded-2xl bg-ink/70 p-4 font-mono text-xs leading-relaxed text-fg-2 hairline">{tree}</pre>
          </Card>
          <Card>
            <h2 className="mb-3 text-lg font-semibold">Destinos suportados</h2>
            <ul className="space-y-3">
              {deliveryTargets.map((d) => {
                const I = icon(d.kind);
                return (
                  <li key={d.id} className="flex gap-3">
                    <I className="mt-0.5 size-4 shrink-0 text-gold" />
                    <div>
                      <div className="text-sm font-medium text-white">{d.label}</div>
                      <div className="text-xs text-fg-3">{d.note}</div>
                    </div>
                  </li>
                );
              })}
            </ul>
          </Card>
        </div>
      </div>
    </Page>
  );
}
