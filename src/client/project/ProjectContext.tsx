import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { ShieldAlert, RefreshCw } from "lucide-react";
import type { ProjectSpec } from "../../shared/schema";
import type { PhaseProgress } from "../../shared/progress";
import { api, ApiError, errorMessage } from "../lib/api";
import type { DimensionInfo, ProjectRecord, ProjectResponse } from "../lib/types";
import { useApp } from "../lib/app-state";
import { Button, Field, Modal, Textarea } from "../components/ui";

type SaveState = "idle" | "dirty" | "saving" | "saved" | "error";

interface Violation {
  collection: string;
  id: string;
  label: string;
  change: "modified" | "removed";
}

interface ProjectCtx {
  project: ProjectRecord;
  spec: ProjectSpec;
  phases: PhaseProgress[];
  dimensions: DimensionInfo[];
  saveState: SaveState;
  update: (fn: (draft: ProjectSpec) => void, summary: string) => void;
  flush: () => Promise<ProjectRecord | null>;
  action: (path: string, body?: Record<string, unknown>) => Promise<ProjectResponse | null>;
  busy: string | null;
  reload: () => Promise<void>;
  setProject: (p: ProjectRecord) => void;
  readOnly: boolean;
}

const Ctx = createContext<ProjectCtx | null>(null);

const clone = <T,>(v: T): T => (typeof structuredClone === "function" ? structuredClone(v) : JSON.parse(JSON.stringify(v)));

export function ProjectProvider({ initial, children }: { initial: ProjectResponse; children: ReactNode }) {
  const { toast } = useApp();
  const [project, setProjectState] = useState<ProjectRecord>(initial.project);
  const [spec, setSpec] = useState<ProjectSpec>(initial.project.spec);
  const [phases, setPhases] = useState<PhaseProgress[]>(initial.phases ?? []);
  const [dimensions, setDimensions] = useState<DimensionInfo[]>(initial.dimensions ?? []);
  const [saveState, setSaveState] = useState<SaveState>("idle");
  const [busy, setBusy] = useState<string | null>(null);
  const [approval, setApproval] = useState<{ violations: Violation[]; resolve: (reason: string | null) => void } | null>(null);
  const [reason, setReason] = useState("");
  const [conflict, setConflict] = useState(false);

  const specRef = useRef(spec);
  const projectRef = useRef(project);
  const summaries = useRef<Set<string>>(new Set());
  const editSeq = useRef(0);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const saving = useRef<Promise<ProjectRecord | null> | null>(null);

  const applyServer = useCallback((p: ProjectRecord, keepDraft = false) => {
    projectRef.current = p;
    setProjectState(p);
    if (!keepDraft) {
      specRef.current = p.spec;
      setSpec(p.spec);
    }
  }, []);

  const refreshMeta = useCallback(async (id: string) => {
    try {
      const r = await api.get<ProjectResponse>(`/api/projects/${id}`);
      setPhases(r.phases ?? []);
      setDimensions(r.dimensions ?? []);
    } catch {}
  }, []);

  const askReason = useCallback((violations: Violation[]) => new Promise<string | null>((resolve) => {
    setReason("");
    setApproval({ violations, resolve });
  }), []);

  const doSave = useCallback(async (): Promise<ProjectRecord | null> => {
    if (!summaries.current.size) return projectRef.current;
    const seqAtStart = editSeq.current;
    const body = { spec: specRef.current, baseRevision: projectRef.current.revision, summary: [...summaries.current].slice(0, 4).join("; ") };
    setSaveState("saving");
    const send = async (r?: string): Promise<ProjectRecord | null> => {
      try {
        const res = await api.put<ProjectResponse>(`/api/projects/${projectRef.current.id}/spec`, { ...body, reason: r });
        if (editSeq.current === seqAtStart) summaries.current.clear();
        applyServer(res.project, editSeq.current !== seqAtStart);
        if (res.phases) setPhases(res.phases);
        setSaveState(editSeq.current === seqAtStart ? "saved" : "dirty");
        refreshMeta(res.project.id);
        return res.project;
      } catch (e) {
        if (e instanceof ApiError && e.code === "approval_reason_required") {
          const v = ((e.details as { violations?: Violation[] })?.violations ?? []) as Violation[];
          const given = await askReason(v);
          if (given) return send(given);
          summaries.current.clear();
          applyServer(projectRef.current);
          setSaveState("idle");
          toast("Alteração em itens aprovados cancelada. Os valores aprovados foram mantidos.", "info");
          return null;
        }
        if (e instanceof ApiError && e.code === "revision_conflict") {
          setConflict(true);
          setSaveState("error");
          return null;
        }
        setSaveState("error");
        toast(errorMessage(e), "error");
        return null;
      }
    };
    return send();
  }, [applyServer, askReason, refreshMeta, toast]);

  const flush = useCallback(async () => {
    if (timer.current) {
      clearTimeout(timer.current);
      timer.current = null;
    }
    if (saving.current) await saving.current;
    if (!summaries.current.size) return projectRef.current;
    saving.current = doSave();
    try {
      return await saving.current;
    } finally {
      saving.current = null;
    }
  }, [doSave]);

  const update = useCallback((fn: (draft: ProjectSpec) => void, summary: string) => {
    const next = clone(specRef.current);
    fn(next);
    specRef.current = next;
    setSpec(next);
    editSeq.current++;
    summaries.current.add(summary);
    setSaveState("dirty");
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => {
      flush();
    }, 1100);
  }, [flush]);

  const action = useCallback(async (path: string, body: Record<string, unknown> = {}) => {
    const p = await flush();
    if (!p) return null;
    setBusy(path);
    try {
      const res = await api.post<ProjectResponse>(`/api/projects/${p.id}/${path}`, { ...body, baseRevision: p.revision });
      applyServer(res.project);
      summaries.current.clear();
      setSaveState("saved");
      if (res.warning) toast(res.warning, "warning");
      refreshMeta(res.project.id);
      return res;
    } catch (e) {
      if (e instanceof ApiError && e.code === "revision_conflict") setConflict(true);
      else if (e instanceof ApiError && e.code === "approval_reason_required") {
        const v = ((e.details as { violations?: Violation[] })?.violations ?? []) as Violation[];
        const given = await askReason(v);
        if (given) {
          setBusy(null);
          return action(path, { ...body, reason: given });
        }
      } else toast(errorMessage(e), "error");
      return null;
    } finally {
      setBusy(null);
    }
  }, [applyServer, askReason, flush, refreshMeta, toast]);

  const reload = useCallback(async () => {
    const r = await api.get<ProjectResponse>(`/api/projects/${projectRef.current.id}`);
    summaries.current.clear();
    applyServer(r.project);
    setPhases(r.phases ?? []);
    setDimensions(r.dimensions ?? []);
    setSaveState("idle");
    setConflict(false);
  }, [applyServer]);

  useEffect(() => {
    const before = (e: BeforeUnloadEvent) => {
      if (summaries.current.size) {
        e.preventDefault();
        e.returnValue = "";
      }
    };
    window.addEventListener("beforeunload", before);
    return () => {
      window.removeEventListener("beforeunload", before);
      if (summaries.current.size) flush();
    };
  }, [flush]);

  const value = useMemo<ProjectCtx>(() => ({ project, spec, phases, dimensions, saveState, update, flush, action, busy, reload, setProject: (p) => applyServer(p), readOnly: project.status === "archived" }), [project, spec, phases, dimensions, saveState, update, flush, action, busy, reload, applyServer]);

  return (
    <Ctx.Provider value={value}>
      {children}
      <Modal open={!!approval} onClose={() => { approval?.resolve(null); setApproval(null); }} title={<span className="flex items-center gap-2"><ShieldAlert className="size-5 text-gold" /> Alteração em informação aprovada</span>} footer={
        <>
          <Button variant="ghost" onClick={() => { approval?.resolve(null); setApproval(null); }}>Manter valores aprovados</Button>
          <Button variant="gold" disabled={reason.trim().length < 3} onClick={() => { approval?.resolve(reason.trim()); setApproval(null); }}>Registrar e salvar</Button>
        </>
      }>
        <p className="text-sm text-fg-2">O CK Product Maker nunca sobrescreve informações aprovadas silenciosamente. Informe o motivo para que a alteração seja registrada no histórico.</p>
        <ul className="my-4 space-y-1.5 text-sm">
          {approval?.violations.map((v) => (
            <li key={`${v.collection}-${v.id}`} className="rounded-xl bg-white/4 px-3 py-2 hairline">
              <span className="font-mono text-xs text-gold">{v.id}</span> <span className="text-fg">{v.label}</span> <span className="text-fg-3">({v.change === "removed" ? "removido" : "modificado"})</span>
            </li>
          ))}
        </ul>
        <Field label="Motivo da alteração" required>
          <Textarea value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Ex.: o cliente revisou a regra de cobrança na reunião de 12/03." autoFocus />
        </Field>
      </Modal>
      <Modal open={conflict} onClose={() => setConflict(false)} title="Projeto alterado em outra sessão" footer={
        <>
          <Button variant="ghost" onClick={() => setConflict(false)}>Fechar</Button>
          <Button variant="primary" icon={<RefreshCw className="size-4" />} onClick={() => reload().catch((e) => toast(errorMessage(e), "error"))}>Recarregar versão atual</Button>
        </>
      }>
        <p className="text-sm text-fg-2">Outra aba ou sessão salvou uma versão mais nova deste projeto. Para não sobrescrever o trabalho de ninguém, recarregue a versão atual. Suas alterações locais não salvas serão descartadas; versões anteriores continuam disponíveis no Histórico.</p>
      </Modal>
    </Ctx.Provider>
  );
}

export function useProject() {
  const c = useContext(Ctx);
  if (!c) throw new Error("ProjectProvider ausente");
  return c;
}
