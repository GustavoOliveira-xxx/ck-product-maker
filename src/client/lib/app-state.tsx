import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { AnimatePresence, motion } from "motion/react";
import { CheckCircle2, AlertTriangle, Info, XCircle, X } from "lucide-react";
import { api, ApiError } from "./api";
import type { Brand, Settings, User } from "./types";

interface ToastItem {
  id: number;
  kind: "success" | "error" | "info" | "warning";
  message: string;
}

interface AppState {
  user: User | null;
  ready: boolean;
  setUser: (u: User | null) => void;
  logout: () => Promise<void>;
  settings: Settings;
  saveSettings: (patch: Partial<Settings>) => Promise<void>;
  brand: Brand | null;
  refreshBrand: () => Promise<void>;
  toast: (message: string, kind?: ToastItem["kind"]) => void;
  reducedMotion: boolean;
}

export const defaultSettings: Settings = {
  ui: { motion: "full", background: "aurora", three: true, density: "comfortable" },
  vinheta: { enabled: true, source: "official", frequency: "session", durationMs: 6500, sound: false },
  export: { includeReferences: true, targets: ["claude-code", "generic"] },
  brand: { logos: {}, vinhetaAssetId: null },
  limits: { maxUploadMb: 10 },
};

const Ctx = createContext<AppState | null>(null);
const LOCAL_KEY = "ckpm:settings";

function readLocal(): Settings {
  try {
    const raw = localStorage.getItem(LOCAL_KEY);
    if (raw) return { ...defaultSettings, ...JSON.parse(raw) };
  } catch {}
  return defaultSettings;
}

function usePrefersReduced() {
  const [v, setV] = useState(() => typeof matchMedia !== "undefined" && matchMedia("(prefers-reduced-motion: reduce)").matches);
  useEffect(() => {
    const m = matchMedia("(prefers-reduced-motion: reduce)");
    const on = () => setV(m.matches);
    m.addEventListener("change", on);
    return () => m.removeEventListener("change", on);
  }, []);
  return v;
}

export function AppProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [ready, setReady] = useState(false);
  const [settings, setSettings] = useState<Settings>(readLocal);
  const [brand, setBrand] = useState<Brand | null>(null);
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const seq = useRef(0);
  const prefersReduced = usePrefersReduced();

  const toast = useCallback((message: string, kind: ToastItem["kind"] = "success") => {
    const id = ++seq.current;
    setToasts((t) => [...t.slice(-3), { id, kind, message }]);
    setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), kind === "error" ? 7000 : 4200);
  }, []);

  const refreshBrand = useCallback(async () => {
    try {
      setBrand(await api.get<Brand>("/api/brand"));
    } catch {}
  }, []);

  useEffect(() => {
    api
      .get<{ user: User | null }>("/api/auth/me")
      .then((r) => setUser(r.user))
      .catch((e) => {
        if (!(e instanceof ApiError && e.status === 401)) console.error(e);
      })
      .finally(() => setReady(true));
  }, []);

  useEffect(() => {
    if (!user) return;
    api.get<Settings>("/api/settings").then((s) => {
      setSettings(s);
      localStorage.setItem(LOCAL_KEY, JSON.stringify(s));
    }).catch(() => {});
    refreshBrand();
  }, [user, refreshBrand]);

  const reducedMotion = prefersReduced || settings.ui.motion !== "full";

  useEffect(() => {
    const el = document.documentElement;
    el.classList.toggle("motion-off", settings.ui.motion === "off");
    el.classList.toggle("motion-reduced", settings.ui.motion === "reduced");
    if (reducedMotion) el.setAttribute("data-motion", "reduced");
    else el.removeAttribute("data-motion");
  }, [settings.ui.motion, reducedMotion]);

  const saveSettings = useCallback(async (patch: Partial<Settings>) => {
    const next = { ...settings, ...patch };
    setSettings(next);
    localStorage.setItem(LOCAL_KEY, JSON.stringify(next));
    await api.put("/api/settings", patch);
  }, [settings]);

  const logout = useCallback(async () => {
    await api.post("/api/auth/logout").catch(() => {});
    setUser(null);
    setBrand(null);
  }, []);

  const value = useMemo<AppState>(() => ({ user, ready, setUser, logout, settings, saveSettings, brand, refreshBrand, toast, reducedMotion }), [user, ready, logout, settings, saveSettings, brand, refreshBrand, toast, reducedMotion]);

  return (
    <Ctx.Provider value={value}>
      {children}
      <div className="pointer-events-none fixed bottom-4 right-4 z-[100] flex w-[min(92vw,380px)] flex-col gap-2" aria-live="polite">
        <AnimatePresence>
          {toasts.map((t) => (
            <motion.div key={t.id} initial={{ opacity: 0, y: 16, scale: 0.96 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, x: 40 }} className="glass-strong pointer-events-auto flex items-start gap-3 px-4 py-3 text-sm" role={t.kind === "error" ? "alert" : "status"}>
              {t.kind === "success" && <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-ok" />}
              {t.kind === "error" && <XCircle className="mt-0.5 size-4 shrink-0 text-danger" />}
              {t.kind === "warning" && <AlertTriangle className="mt-0.5 size-4 shrink-0 text-warn" />}
              {t.kind === "info" && <Info className="mt-0.5 size-4 shrink-0 text-info" />}
              <span className="flex-1">{t.message}</span>
              <button onClick={() => setToasts((x) => x.filter((y) => y.id !== t.id))} className="text-fg-3 hover:text-fg" aria-label="Fechar aviso">
                <X className="size-4" />
              </button>
            </motion.div>
          ))}
        </AnimatePresence>
      </div>
    </Ctx.Provider>
  );
}

export function useApp() {
  const c = useContext(Ctx);
  if (!c) throw new Error("AppProvider ausente");
  return c;
}
