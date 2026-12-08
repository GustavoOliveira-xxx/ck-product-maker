import { useEffect, useMemo, useRef, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { Send, SkipForward, Sparkles, Cpu, RotateCcw, CheckCircle2, Circle, CircleDot, CircleDashed, Lightbulb, Info } from "lucide-react";
import type { KnowledgeItem } from "../../../shared/schema";
import { nextCode, nowIso } from "../../../shared/ids";
import { dimensionById } from "../../../shared/discovery/dimensions";
import { useApp } from "../../lib/app-state";
import { Badge, Button, Card, ProgressRing, Tabs, Textarea, cx } from "../../components/ui";
import { CollectionEditor } from "../../components/CollectionEditor";
import { useProject } from "../ProjectContext";
import { GenerateButton, PhaseHeader, useAiStatus } from "../common";
import { publicUrl } from "../../lib/api";

const groupLabels: Record<string, string> = { conception: "Concepção", users: "Usuários", scope: "Escopo", platform: "Plataforma", data: "Dados", business: "Negócio", quality: "Qualidade", identity: "Identidade" };

export default function Discovery() {
  const { spec, dimensions, action, busy, readOnly, update } = useProject();
  const { reducedMotion } = useApp();
  const ai = useAiStatus();
  const [answer, setAnswer] = useState("");
  const [tab, setTab] = useState<"chat" | "knowledge">("chat");
  const endRef = useRef<HTMLDivElement>(null);
  const msgs = spec.discovery.messages;
  const last = [...msgs].reverse().find((m) => m.role === "assistant");
  const sending = busy === "discovery/answer";

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: reducedMotion ? "auto" : "smooth", block: "end" });
  }, [msgs.length, sending, reducedMotion]);

  const send = async (text = answer) => {
    const v = text.trim();
    if (!v || sending) return;
    const r = await action("discovery/answer", { answer: v, dimension: spec.discovery.currentDimension || undefined });
    if (r) setAnswer("");
  };

  const grouped = useMemo(() => {
    const g: Record<string, typeof dimensions> = {};
    for (const d of dimensions) (g[d.group] ??= []).push(d);
    return g;
  }, [dimensions]);
  const pendingValidation = spec.knowledge.filter((k) => k.status === "needs_validation" || k.status === "suggested").length;

  return (
    <div>
      <PhaseHeader phase="discovery" title="Descoberta" description="Entrevista contextual: cada resposta gera novas perguntas, detecta lacunas, contradições e riscos, e sugere funcionalidades. Nada é aprovado sem você." actions={
        <>
          <span className={cx("inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs ring-1 ring-inset", ai?.available && ai.enabled ? "bg-gold/10 text-gold ring-gold/30" : "bg-white/6 text-fg-2 ring-white/12")}>
            {ai?.available && ai.enabled ? <Sparkles className="size-3.5" /> : <Cpu className="size-3.5" />}
            {ai?.available && ai.enabled ? "Product Analyst com IA" : "Motor local de descoberta"}
          </span>
          <GenerateButton label="Consolidar descoberta" path="discovery/synthesize" confirm="A descoberta será consolidada em visão, perfis, requisitos e funcionalidades. Itens novos entram como sugestão; nada já aprovado é alterado." />
        </>
      } />
      <div className="grid gap-6 xl:grid-cols-[1fr_320px]">
        <div className="min-w-0">
          <Tabs className="mb-4" value={tab} onChange={setTab} tabs={[{ id: "chat", label: "Conversa" }, { id: "knowledge", label: "Conhecimento registrado", count: spec.knowledge.length }]} />
          {tab === "chat" ? (
            <Card className="flex h-[min(72vh,760px)] flex-col p-0">
              <div className="flex-1 space-y-4 overflow-y-auto p-5" aria-live="polite">
                {!msgs.length && <p className="text-center text-sm text-fg-3">A conversa começa com a sua ideia.</p>}
                <AnimatePresence initial={false}>
                  {msgs.map((m) => (
                    <motion.div key={m.id} initial={reducedMotion ? false : { opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className={cx("flex", m.role === "user" ? "justify-end" : "justify-start")}>
                      <div className={cx("max-w-[88%] rounded-3xl px-4 py-3 text-sm", m.role === "user" ? "rounded-br-lg bg-gradient-to-b from-purple/70 to-purple-deep/80 text-white" : "rounded-bl-lg bg-white/5 text-fg hairline")}>
                        {m.role === "assistant" && (
                          <div className="mb-1.5 flex items-center gap-2 text-[11px] text-fg-3">
                            <img src={publicUrl("brand/ck-logo.svg")} alt="" className="size-4" />
                            Product Maker
                            {m.engine === "ai" ? <Badge tone="gold"><Sparkles className="size-2.5" /> IA</Badge> : <Badge><Cpu className="size-2.5" /> Local</Badge>}
                            {m.dimension && dimensionById.get(m.dimension) && <span>· {dimensionById.get(m.dimension)!.label}</span>}
                          </div>
                        )}
                        <div className="whitespace-pre-wrap leading-relaxed">{m.content}</div>
                        {m.role === "assistant" && m.context && <div className="mt-2 flex gap-1.5 rounded-xl bg-black/20 px-3 py-2 text-xs text-fg-2"><Info className="mt-0.5 size-3.5 shrink-0 text-lilac" /> {m.context}</div>}
                      </div>
                    </motion.div>
                  ))}
                </AnimatePresence>
                {sending && (
                  <div className="flex items-center gap-2 text-xs text-fg-3">
                    <span className="flex gap-1">{[0, 1, 2].map((i) => <motion.span key={i} className="size-1.5 rounded-full bg-lilac" animate={{ opacity: [0.2, 1, 0.2] }} transition={{ duration: 1, repeat: Infinity, delay: i * 0.15 }} />)}</span>
                    Analisando a resposta
                  </div>
                )}
                <div ref={endRef} />
              </div>
              {spec.discovery.lastError && <div className="mx-5 mb-2 rounded-xl bg-warn/10 px-3 py-2 text-xs text-warn ring-1 ring-warn/30">{spec.discovery.lastError}</div>}
              {!readOnly && (
                <div className="border-t border-white/6 p-4">
                  {last?.options && last.options.length > 0 && last.id === msgs[msgs.length - 1]?.id && (
                    <div className="mb-3 flex flex-wrap gap-2">
                      {last.options.map((o) => (
                        <button key={o} disabled={sending} onClick={() => setAnswer((a) => (a ? `${a} ${o}` : o))} className="rounded-full px-3 py-1.5 text-xs text-fg hairline transition hover:bg-purple/20 hover:ring-1 hover:ring-purple-bright/40">{o}</button>
                      ))}
                    </div>
                  )}
                  <div className="flex items-end gap-2">
                    <Textarea value={answer} onChange={(e) => setAnswer(e.target.value)} rows={2} placeholder="Responda com suas palavras. As opções acima são atalhos, não obrigatórias." onKeyDown={(e) => { if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) { e.preventDefault(); send(); } }} aria-label="Sua resposta" />
                    <div className="flex flex-col gap-2">
                      <Button variant="gold" loading={sending} disabled={!answer.trim()} icon={<Send className="size-4" />} onClick={() => send()} aria-label="Enviar resposta">Enviar</Button>
                      <Button variant="ghost" size="sm" disabled={sending || !spec.discovery.currentDimension} loading={busy === "discovery/skip"} icon={<SkipForward className="size-3.5" />} onClick={() => action("discovery/skip")}>Pular</Button>
                    </div>
                  </div>
                  <p className="mt-2 text-[11px] text-fg-3">Ctrl + Enter envia. Perguntas puladas ficam como pendentes e podem ser retomadas.</p>
                </div>
              )}
            </Card>
          ) : (
            <CollectionEditor<KnowledgeItem>
              items={spec.knowledge}
              statusKind="knowledge"
              noun="conhecimento"
              disabled={readOnly}
              mutate={(fn, s) => update((d) => fn(d.knowledge), s)}
              create={() => ({ id: nextCode("K", spec.knowledge.map((k) => k.id)), dimension: "idea", statement: "", status: "confirmed", source: "user", note: "", createdAt: nowIso(), updatedAt: nowIso() })}
              title={(k) => k.statement.slice(0, 140)}
              subtitle={(k) => (k.dimension === "suggestion" ? "Sugestão de funcionalidade" : dimensionById.get(k.dimension)?.label ?? k.dimension)}
              filterFn={(k, q) => `${k.id} ${k.statement}`.toLowerCase().includes(q)}
              emptyTitle="Nada registrado ainda"
              fields={[
                { key: "statement", label: "Informação", type: "textarea", rows: 3 },
                { key: "dimension", label: "Tópico", type: "select", options: [...dimensions.map((d) => ({ value: d.id, label: d.label })), { value: "suggestion", label: "Sugestão de funcionalidade" }] },
                { key: "note", label: "Observação", type: "text" },
              ]}
            />
          )}
        </div>
        <div className="space-y-4">
          <Card className="flex items-center gap-4">
            <ProgressRing value={spec.discovery.completeness} size={72} stroke={6} />
            <div>
              <div className="font-semibold text-white">Completude da descoberta</div>
              <div className="text-xs text-fg-3">Ponderada pelos tópicos relevantes para este projeto.</div>
              {pendingValidation > 0 && <button onClick={() => setTab("knowledge")} className="mt-1 text-xs text-warn hover:underline">{pendingValidation} item(ns) aguardando validação</button>}
            </div>
          </Card>
          <Card className="max-h-[60vh] overflow-y-auto">
            <div className="mb-3 flex items-center justify-between">
              <h3 className="font-semibold">Tópicos</h3>
              <span className="text-xs text-fg-3">clique para revisitar</span>
            </div>
            {Object.entries(grouped).map(([g, list]) => (
              <div key={g} className="mb-3">
                <div className="mb-1 text-[10px] uppercase tracking-[0.2em] text-fg-3">{groupLabels[g] ?? g}</div>
                <ul className="space-y-0.5">
                  {list.map((d) => {
                    const I = d.state === "covered" ? CheckCircle2 : d.state === "partial" ? CircleDot : d.state === "pending" ? CircleDashed : Circle;
                    const active = spec.discovery.currentDimension === d.id;
                    return (
                      <li key={d.id}>
                        <button disabled={readOnly || !!busy} onClick={() => action("discovery/revisit", { dimension: d.id })} className={cx("flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-left text-sm transition hover:bg-white/5", active && "bg-purple/20 ring-1 ring-purple-bright/30")}>
                          <I className={cx("size-4 shrink-0", d.state === "covered" ? "text-ok" : d.state === "partial" ? "text-lilac" : d.state === "pending" ? "text-warn" : "text-fg-3")} />
                          <span className="flex-1 truncate">{d.label}</span>
                          {d.required && d.state !== "covered" && <span className="text-[10px] text-gold">obrigatório</span>}
                          {active && <RotateCcw className="size-3 text-lilac" />}
                        </button>
                      </li>
                    );
                  })}
                </ul>
              </div>
            ))}
          </Card>
          <Card className="text-xs text-fg-2">
            <div className="mb-1 flex items-center gap-1.5 font-semibold text-white"><Lightbulb className="size-3.5 text-gold" /> Como funciona</div>
            As respostas viram conhecimento confirmado. Inferências e sugestões ficam como "Exige validação" ou "Sugerido pela IA". Ao consolidar, o Product Maker gera visão, requisitos com IDs (RF-001, RNF-001...) e funcionalidades.
          </Card>
        </div>
      </div>
    </div>
  );
}
