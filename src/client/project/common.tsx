import { useEffect, useState, type ReactNode } from "react";
import { Sparkles, Cpu, ChevronDown, Wand2 } from "lucide-react";
import { api } from "../lib/api";
import type { AiStatus } from "../lib/types";
import { useApp } from "../lib/app-state";
import { phases, agentRoles } from "../../shared/methodology";
import { Button, Modal, Textarea, cx } from "../components/ui";
import { useProject } from "./ProjectContext";

let cache: { at: number; value: AiStatus } | null = null;

export function useAiStatus() {
  const [s, setS] = useState<AiStatus | null>(cache?.value ?? null);
  useEffect(() => {
    if (cache && Date.now() - cache.at < 30000) return;
    api.get<AiStatus>("/api/ai/status").then((v) => {
      cache = { at: Date.now(), value: v };
      setS(v);
    }).catch(() => {});
  }, []);
  return s;
}

export type Mode = "auto" | "local" | "ai";

export function GenerateButton({ label, path, body = {}, onDone, variant = "gold", confirm, disabled }: { label: string; path: string; body?: Record<string, unknown>; onDone?: (r: Awaited<ReturnType<ReturnType<typeof useProject>["action"]>>) => void; variant?: "gold" | "primary" | "subtle"; confirm?: ReactNode; disabled?: boolean }) {
  const { action, busy, readOnly } = useProject();
  const { toast } = useApp();
  const ai = useAiStatus();
  const [menu, setMenu] = useState(false);
  const [ask, setAsk] = useState<Mode | null>(null);
  const aiOn = !!ai?.available && ai.enabled;
  const run = async (mode: Mode) => {
    setMenu(false);
    setAsk(null);
    const r = await action(path, { ...body, mode });
    if (r) {
      toast(`${r.engine === "ai" ? "Gerado com IA" : "Gerado pelo motor local"}. Itens novos ficam como sugestão até você aprovar.`);
      onDone?.(r);
    }
  };
  const loading = busy === path;
  return (
    <div className="relative inline-flex">
      <Button variant={variant} loading={loading} disabled={readOnly || disabled} icon={!loading ? aiOn ? <Sparkles className="size-4" /> : <Wand2 className="size-4" /> : undefined} className="rounded-r-none" onClick={() => (confirm ? setAsk("auto") : run("auto"))}>{label}</Button>
      <Button variant={variant} disabled={readOnly || loading || disabled} className="rounded-l-none border-l border-black/20 px-2" aria-label="Escolher motor" onClick={() => setMenu((m) => !m)}><ChevronDown className="size-4" /></Button>
      {menu && (
        <div className="glass-strong absolute right-0 top-11 z-30 w-64 p-1.5 text-sm" onMouseLeave={() => setMenu(false)}>
          <button className="flex w-full items-start gap-2 rounded-lg px-2.5 py-2 text-left hover:bg-white/6" onClick={() => (confirm ? setAsk("local") : run("local"))}>
            <Cpu className="mt-0.5 size-4 text-lilac" />
            <span><span className="block text-white">Motor local</span><span className="text-xs text-fg-3">Determinístico, sem enviar dados para fora.</span></span>
          </button>
          <button disabled={!ai?.available} className="flex w-full items-start gap-2 rounded-lg px-2.5 py-2 text-left hover:bg-white/6 disabled:opacity-40" onClick={() => (confirm ? setAsk("ai") : run("ai"))}>
            <Sparkles className="mt-0.5 size-4 text-gold" />
            <span><span className="block text-white">Somente IA</span><span className="text-xs text-fg-3">{ai?.available ? `${ai.provider?.label} · ${ai.provider?.model}` : "Configure um provedor em Configurações."}</span></span>
          </button>
        </div>
      )}
      <Modal open={!!ask} onClose={() => setAsk(null)} title={label} size="sm" footer={<><Button variant="ghost" onClick={() => setAsk(null)}>Cancelar</Button><Button variant="gold" onClick={() => ask && run(ask)}>Continuar</Button></>}>
        <div className="text-sm text-fg-2">{confirm}</div>
      </Modal>
    </div>
  );
}

export function PhaseHeader({ phase, title, description, actions, agent }: { phase?: string; title: string; description: ReactNode; actions?: ReactNode; agent?: keyof typeof agentRoles }) {
  const ph = phases.find((p) => p.id === phase);
  const { phases: progress } = useProject();
  const value = progress.find((p) => p.id === phase)?.value;
  const ag = agent ?? ph?.agent;
  return (
    <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
      <div className="min-w-0 max-w-3xl">
        <div className="mb-2 flex flex-wrap items-center gap-2 font-brand text-[11px] uppercase tracking-[0.25em] text-lilac">
          {ph ? <>Fase {String(ph.number).padStart(2, "0")} · {ph.title}</> : "CK Product Maker"}
          {value !== undefined && <span className={cx("rounded-full px-2 py-0.5 font-sans text-[10px] tracking-normal", value >= 100 ? "bg-gold/15 text-gold" : "bg-white/6 text-fg-2")}>{value}%</span>}
        </div>
        <h1 className="text-2xl font-bold text-white md:text-3xl">{title}</h1>
        <p className="mt-2 text-sm text-fg-2">{description}</p>
        {ag && <p className="mt-1 text-xs text-fg-3">Agente responsável: {agentRoles[ag].title}</p>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </div>
  );
}

export function TextBlock({ label, value, onChange, rows = 3, hint, disabled }: { label: string; value: string; onChange: (v: string) => void; rows?: number; hint?: string; disabled?: boolean }) {
  return (
    <label className="block">
      <span className="mb-1.5 block text-xs font-medium uppercase tracking-[0.08em] text-fg-2">{label}</span>
      <Textarea rows={rows} value={value} disabled={disabled} onChange={(e) => onChange(e.target.value)} />
      {hint && <span className="mt-1 block text-xs text-fg-3">{hint}</span>}
    </label>
  );
}


