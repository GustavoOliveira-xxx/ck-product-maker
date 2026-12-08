import { useCallback, useEffect, useMemo, useState } from "react";
import { FileText, FileJson, FileArchive, Download, Pencil, RotateCcw, Sparkles, Eye, Code2, Save, X, Bot, ShieldCheck, ShieldAlert } from "lucide-react";
import { deliveryTargets } from "../../../shared/delivery";
import { lineDiff } from "../../../shared/diff";
import { api, ApiError, download, errorMessage } from "../../lib/api";
import { fmtBytes } from "../../lib/i18n";
import type { AuditResult, DocListItem } from "../../lib/types";
import { useApp } from "../../lib/app-state";
import { Badge, Button, Card, CopyButton, EmptyState, Field, Modal, ProgressRing, Skeleton, Tabs, Textarea, Toggle, cx } from "../../components/ui";
import { Markdown } from "../../components/ui/Markdown";
import { DiffView } from "../../components/DiffView";
import { useProject } from "../ProjectContext";
import { PhaseHeader, useAiStatus } from "../common";

interface DocsResponse {
  documents: DocListItem[];
  prompts: Array<{ id: string; label: string; file: string; kind: string; note: string; size: number }>;
  audit: AuditResult;
}

const groupLabels: Record<string, string> = { project: "project/", identity: "identity/", "ai-agents": "ai-agents/", root: "Raiz" };

export default function Delivery() {
  const { project, spec, update, readOnly, flush, setProject } = useProject();
  const { toast } = useApp();
  const ai = useAiStatus();
  const [tab, setTab] = useState<"docs" | "prompts">("docs");
  const [data, setData] = useState<DocsResponse | null>(null);
  const [sel, setSel] = useState<string>("vision");
  const [doc, setDoc] = useState<{ content: string; generated: string; editedAt: string | null; edited: boolean; path: string; title: string } | null>(null);
  const [view, setView] = useState<"rendered" | "raw">("rendered");
  const [editing, setEditing] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [reviseOpen, setReviseOpen] = useState(false);
  const [instruction, setInstruction] = useState("");
  const [proposal, setProposal] = useState<string | null>(null);
  const [revising, setRevising] = useState(false);
  const [target, setTarget] = useState<string>(deliveryTargets[0].id);
  const [prompt, setPrompt] = useState<string | null>(null);
  const [exporting, setExporting] = useState<string | null>(null);

  const loadList = useCallback(async () => {
    try {
      setData(await api.get<DocsResponse>(`/api/projects/${project.id}/documents`));
    } catch (e) {
      toast(errorMessage(e), "error");
    }
  }, [project.id, toast]);

  const loadDoc = useCallback(async (key: string) => {
    setDoc(null);
    try {
      const r = await api.get<{ document: { content: string; edited: boolean; path: string; title: string }; generated: string; editedAt: string | null }>(`/api/projects/${project.id}/documents/${key}`);
      setDoc({ content: r.document.content, generated: r.generated, editedAt: r.editedAt, edited: r.document.edited, path: r.document.path, title: r.document.title });
    } catch (e) {
      toast(errorMessage(e), "error");
    }
  }, [project.id, toast]);

  useEffect(() => { loadList(); }, [loadList, project.revision]);
  useEffect(() => { if (!editing) loadDoc(sel); }, [sel, loadDoc, project.revision, editing]);
  useEffect(() => {
    if (tab !== "prompts") return;
    setPrompt(null);
    api.get<{ content: string }>(`/api/projects/${project.id}/prompts/${target}`).then((r) => setPrompt(r.content)).catch((e) => toast(errorMessage(e), "error"));
  }, [tab, target, project.id, project.revision, toast]);

  const grouped = useMemo(() => {
    const g: Record<string, DocListItem[]> = {};
    for (const d of data?.documents ?? []) (g[d.group ?? "root"] ??= []).push(d);
    return g;
  }, [data]);

  const saveOverride = async (content: string, summary: string) => {
    setSaving(true);
    try {
      const p = await flush();
      if (!p) return false;
      const r = await api.put<{ project: typeof project }>(`/api/projects/${project.id}/documents/${sel}`, { content, baseRevision: p.revision });
      setProject(r.project);
      toast(summary);
      return true;
    } catch (e) {
      toast(e instanceof ApiError && e.code === "revision_conflict" ? "O projeto foi alterado em outra aba. Recarregue antes de salvar." : errorMessage(e), "error");
      return false;
    } finally {
      setSaving(false);
    }
  };

  const reset = async () => {
    const p = await flush();
    if (!p) return;
    try {
      const r = await api.post<{ project: typeof project }>(`/api/projects/${project.id}/documents/${sel}/reset`, { baseRevision: p.revision });
      setProject(r.project);
      toast("Documento voltou a ser gerado automaticamente.");
    } catch (e) {
      toast(errorMessage(e), "error");
    }
  };

  const revise = async () => {
    setRevising(true);
    try {
      const r = await api.post<{ proposal: string }>(`/api/projects/${project.id}/documents/${sel}/revise`, { instruction });
      setProposal(r.proposal);
    } catch (e) {
      toast(errorMessage(e), "error");
    } finally {
      setRevising(false);
    }
  };

  const exportAs = async (format: "zip" | "json" | "md") => {
    setExporting(format);
    try {
      await flush();
      const q = new URLSearchParams({ format, targets: spec.delivery.targets.join(","), references: spec.delivery.includeReferences ? "1" : "0" });
      await download(`/api/projects/${project.id}/export?${q}`);
    } catch (e) {
      toast(errorMessage(e), "error");
    } finally {
      setExporting(null);
    }
  };

  const audit = data?.audit;
  const t = deliveryTargets.find((x) => x.id === target)!;

  return (
    <div>
      <PhaseHeader phase="delivery" title="Entrega para IA" description="Documentos finais, prompts por destino e o pacote completo para agentes de desenvolvimento e ferramentas de design. Tudo é gerado da especificação atual; edições manuais ficam registradas." actions={
        <>
          <Button variant="outline" loading={exporting === "md"} icon={<FileText className="size-4" />} onClick={() => exportAs("md")}>Markdown</Button>
          <Button variant="outline" loading={exporting === "json"} icon={<FileJson className="size-4" />} onClick={() => exportAs("json")}>JSON</Button>
          <Button variant="gold" loading={exporting === "zip"} icon={<FileArchive className="size-4" />} onClick={() => exportAs("zip")}>Baixar pacote ZIP</Button>
        </>
      } />
      <div className="grid gap-6 2xl:grid-cols-[300px_1fr]">
        <div className="grid gap-4 md:grid-cols-2 2xl:flex 2xl:flex-col">
          <Card className="flex items-center gap-4 self-start">
            {audit ? <ProgressRing value={audit.score} size={72} stroke={6} /> : <Skeleton className="size-[72px] rounded-full" />}
            <div className="text-sm">
              <div className="flex items-center gap-1.5 font-semibold text-white">{audit?.ready ? <><ShieldCheck className="size-4 text-ok" /> Pronto para IA</> : <><ShieldAlert className="size-4 text-warn" /> Revise antes</>}</div>
              {audit && <div className="text-xs text-fg-3">{audit.counts.critical} crítica(s), {audit.counts.high} alta(s)</div>}
              <div className="mt-1 text-[11px] text-fg-3">O pacote pode ser baixado mesmo com pendências; elas constam no relatório.</div>
            </div>
          </Card>
          <Card className="space-y-3">
            <h3 className="font-semibold text-white">Destinos do pacote</h3>
            {deliveryTargets.map((d) => (
              <Toggle key={d.id} disabled={readOnly} checked={spec.delivery.targets.includes(d.id)} label={d.label} description={d.file} onChange={(on) => update((x) => { x.delivery.targets = on ? [...new Set([...x.delivery.targets, d.id])] : x.delivery.targets.filter((y) => y !== d.id); }, "Destinos da entrega")} />
            ))}
            <div className="border-t border-white/6 pt-3">
              <Toggle disabled={readOnly} checked={spec.delivery.includeReferences} label="Incluir referências visuais" description="Logos, personagens e imagens em identity/references/" onChange={(on) => update((x) => { x.delivery.includeReferences = on; }, "Referências no pacote")} />
            </div>
            <Field label="Instruções adicionais para os agentes">
              <Textarea rows={3} disabled={readOnly} value={spec.delivery.extraInstructions} placeholder="Ex.: usar pnpm, commits em português" onChange={(e) => update((x) => { x.delivery.extraInstructions = e.target.value; }, "Instruções adicionais")} />
            </Field>
          </Card>
        </div>
        <div className="min-w-0">
          <Tabs className="mb-4" value={tab} onChange={setTab} tabs={[{ id: "docs", label: "Documentos", count: data?.documents.length }, { id: "prompts", label: "Prompts por destino", count: deliveryTargets.length }]} />
          {tab === "docs" ? (
            <div className="grid gap-4 lg:grid-cols-[240px_1fr]">
              <Card className="max-h-[75vh] overflow-y-auto p-2">
                {!data && <div className="space-y-2 p-2">{Array.from({ length: 8 }, (_, i) => <Skeleton key={i} className="h-8" />)}</div>}
                {Object.entries(grouped).map(([g, list]) => (
                  <div key={g} className="mb-2">
                    <div className="px-2 py-1 font-mono text-[10px] uppercase tracking-[0.15em] text-fg-3">{groupLabels[g] ?? g}</div>
                    {list.map((d) => (
                      <button key={d.key} onClick={() => { setEditing(null); setSel(d.key); }} className={cx("flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-left text-sm transition hover:bg-white/5", sel === d.key && "bg-purple/20 ring-1 ring-purple-bright/30")}>
                        {d.path.endsWith(".json") ? <FileJson className="size-3.5 shrink-0 text-lilac" /> : <FileText className="size-3.5 shrink-0 text-lilac" />}
                        <span className="min-w-0 flex-1 truncate">{d.path.split("/").pop()}</span>
                        {d.edited && <Pencil className="size-3 text-gold" aria-label="Editado manualmente" />}
                      </button>
                    ))}
                  </div>
                ))}
              </Card>
              <Card className="min-w-0">
                {!doc ? (
                  <div className="space-y-3"><Skeleton className="h-6 w-1/2" /><Skeleton className="h-4" /><Skeleton className="h-4 w-5/6" /><Skeleton className="h-40" /></div>
                ) : (
                  <>
                    <div className="mb-4 flex flex-wrap items-center gap-2 border-b border-white/6 pb-3">
                      <div className="min-w-0 flex-1">
                        <div className="font-mono text-xs text-gold">{doc.path}</div>
                        <div className="font-semibold text-white">{doc.title}</div>
                      </div>
                      {doc.edited && <Badge tone="gold">Editado manualmente</Badge>}
                      {!editing && (
                        <>
                          {!doc.path.endsWith(".json") && <Button size="sm" variant="ghost" icon={view === "rendered" ? <Code2 className="size-3.5" /> : <Eye className="size-3.5" />} onClick={() => setView(view === "rendered" ? "raw" : "rendered")}>{view === "rendered" ? "Fonte" : "Visualizar"}</Button>}
                          <CopyButton text={doc.content} />
                          {!readOnly && <Button size="sm" variant="subtle" icon={<Pencil className="size-3.5" />} onClick={() => setEditing(doc.content)}>Editar</Button>}
                          {!readOnly && sel !== "design-tokens" && <Button size="sm" variant="subtle" disabled={!ai?.available} title={ai?.available ? "Revisar com IA" : "Configure um provedor de IA"} icon={<Sparkles className="size-3.5" />} onClick={() => { setInstruction(""); setProposal(null); setReviseOpen(true); }}>Revisar com IA</Button>}
                          {!readOnly && doc.edited && <Button size="sm" variant="ghost" icon={<RotateCcw className="size-3.5" />} onClick={reset}>Voltar ao gerado</Button>}
                        </>
                      )}
                    </div>
                    {editing !== null ? (
                      <div className="space-y-3">
                        <p className="text-xs text-fg-3">A edição manual substitui o conteúdo gerado deste documento até você voltar ao gerado. Alterações futuras na especificação não serão refletidas nele.</p>
                        <textarea className="input min-h-[55vh] font-mono text-xs" value={editing} onChange={(e) => setEditing(e.target.value)} aria-label="Conteúdo do documento" />
                        <div className="flex justify-end gap-2">
                          <Button variant="ghost" icon={<X className="size-4" />} onClick={() => setEditing(null)}>Cancelar</Button>
                          <Button variant="gold" loading={saving} disabled={!editing.trim() || editing === doc.content} icon={<Save className="size-4" />} onClick={async () => { if (await saveOverride(editing, "Edição do documento salva.")) setEditing(null); }}>Salvar edição</Button>
                        </div>
                      </div>
                    ) : view === "raw" || doc.path.endsWith(".json") ? (
                      <pre className="max-h-[70vh] overflow-auto whitespace-pre-wrap rounded-xl bg-black/40 p-4 font-mono text-xs text-fg">{doc.content}</pre>
                    ) : (
                      <div className="max-h-[70vh] overflow-y-auto pr-2"><Markdown content={doc.content} /></div>
                    )}
                    {doc.edited && editing === null && (
                      <details className="mt-4 rounded-xl p-3 hairline">
                        <summary className="cursor-pointer text-sm text-fg-2">Comparar com a versão gerada</summary>
                        <DiffView className="mt-3" lines={lineDiff(doc.generated, doc.content)} />
                      </details>
                    )}
                  </>
                )}
              </Card>
            </div>
          ) : (
            <div className="grid gap-4 lg:grid-cols-[260px_1fr]">
              <Card className="space-y-1 p-2">
                {deliveryTargets.map((d) => (
                  <button key={d.id} onClick={() => setTarget(d.id)} className={cx("flex w-full items-start gap-2 rounded-lg px-2.5 py-2 text-left transition hover:bg-white/5", target === d.id && "bg-purple/20 ring-1 ring-purple-bright/30")}>
                    <Bot className="mt-0.5 size-4 shrink-0 text-lilac" />
                    <span className="min-w-0">
                      <span className="block text-sm text-white">{d.label}</span>
                      <span className="block truncate font-mono text-[10px] text-fg-3">{d.file}</span>
                    </span>
                  </button>
                ))}
              </Card>
              <Card className="min-w-0">
                <div className="mb-3 flex flex-wrap items-center gap-2">
                  <div className="min-w-0 flex-1">
                    <div className="font-semibold text-white">{t.label}</div>
                    <div className="text-xs text-fg-3">{t.note}</div>
                  </div>
                  {prompt && <span className="text-xs text-fg-3">{fmtBytes(new Blob([prompt]).size)}</span>}
                  {prompt && <CopyButton text={prompt} label="Copiar prompt" size="md" />}
                  {prompt && <Button size="md" variant="ghost" icon={<Download className="size-4" />} onClick={() => { const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([prompt], { type: "text/markdown" })); a.download = t.file.split("/").pop() ?? "prompt.md"; a.click(); URL.revokeObjectURL(a.href); }}>.md</Button>}
                </div>
                {prompt === null ? <div className="space-y-2"><Skeleton className="h-4" /><Skeleton className="h-4 w-4/5" /><Skeleton className="h-64" /></div> : prompt ? <pre className="max-h-[70vh] overflow-auto whitespace-pre-wrap rounded-xl bg-black/40 p-4 font-mono text-xs leading-relaxed text-fg">{prompt}</pre> : <EmptyState title="Prompt vazio" />}
              </Card>
            </div>
          )}
        </div>
      </div>
      <Modal open={reviseOpen} onClose={() => setReviseOpen(false)} title={`Revisar com IA: ${doc?.title ?? ""}`} size="xl" footer={
        proposal ? (
          <>
            <Button variant="ghost" onClick={() => setProposal(null)}>Descartar proposta</Button>
            <Button variant="gold" loading={saving} onClick={async () => { if (await saveOverride(proposal, "Proposta da IA aplicada como edição do documento.")) setReviseOpen(false); }}>Aplicar proposta</Button>
          </>
        ) : (
          <>
            <Button variant="ghost" onClick={() => setReviseOpen(false)}>Cancelar</Button>
            <Button variant="gold" loading={revising} disabled={instruction.trim().length < 3} icon={<Sparkles className="size-4" />} onClick={revise}>Gerar proposta</Button>
          </>
        )
      }>
        {!proposal ? (
          <Field label="O que deve mudar?" hint="A IA devolve uma proposta. Nada é aplicado sem a sua confirmação.">
            <Textarea rows={4} value={instruction} onChange={(e) => setInstruction(e.target.value)} placeholder="Ex.: detalhar os critérios de aceite das funcionalidades de pagamento" />
          </Field>
        ) : (
          <div className="space-y-2">
            <p className="text-sm text-fg-2">Diferenças entre o documento atual e a proposta:</p>
            <DiffView lines={lineDiff(doc?.content ?? "", proposal)} />
          </div>
        )}
      </Modal>
    </div>
  );
}
