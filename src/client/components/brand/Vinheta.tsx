import { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { useApp } from "../../lib/app-state";
import type { VinhetaSettings } from "../../lib/types";
import { publicUrl } from "../../lib/api";

declare global {
  interface Window {
    CKVinheta?: { tocar: (o?: { tipo?: "completa" | "curta"; credito?: boolean }) => unknown; pular: () => void };
  }
}

const SESSION_KEY = "ckpm:vinheta:sessao";
const DAY_KEY = "ckpm:vinheta:dia";

function today() {
  const d = new Date();
  return `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`;
}

export function shouldPlay(v: VinhetaSettings, force = false): "completa" | "curta" | null {
  if (force) return "completa";
  if (!v.enabled || v.frequency === "never") return null;
  try {
    if (v.frequency === "always") return "completa";
    if (v.frequency === "session") return sessionStorage.getItem(SESSION_KEY) ? null : "completa";
    if (v.frequency === "daily") return localStorage.getItem(DAY_KEY) === today() ? null : "completa";
  } catch {}
  return null;
}

function markPlayed() {
  try {
    sessionStorage.setItem(SESSION_KEY, "1");
    localStorage.setItem(DAY_KEY, today());
  } catch {}
}

let scriptPromise: Promise<void> | null = null;

function loadOfficial(): Promise<void> {
  if (window.CKVinheta) return Promise.resolve();
  if (!scriptPromise) {
    scriptPromise = new Promise((resolve, reject) => {
      const s = document.createElement("script");
      s.src = publicUrl("brand/ck-vinheta.js");
      s.dataset.modo = "manual";
      s.onload = () => resolve();
      s.onerror = () => reject(new Error("vinheta indisponível"));
      document.head.appendChild(s);
    });
  }
  return scriptPromise;
}

export async function playOfficialVinheta(durationMs: number): Promise<void> {
  await loadOfficial();
  if (!window.CKVinheta) return;
  return new Promise((resolve) => {
    let done = false;
    const finish = () => {
      if (done) return;
      done = true;
      document.removeEventListener("ck:vinheta-fim", finish);
      resolve();
    };
    document.addEventListener("ck:vinheta-fim", finish);
    const started = window.CKVinheta!.tocar({ tipo: durationMs < 3000 ? "curta" : "completa" });
    if (!started) return finish();
    setTimeout(() => {
      window.CKVinheta?.pular();
      setTimeout(finish, 400);
    }, durationMs);
  });
}

export function VinhetaGate({ force, onDone }: { force?: number; onDone?: () => void }) {
  const { settings, brand, user } = useApp();
  const [custom, setCustom] = useState<{ url: string; video: boolean } | null>(null);
  const played = useRef(0);
  const v = settings.vinheta;

  useEffect(() => {
    const trigger = force ?? 0;
    if (played.current && trigger === played.current) return;
    const kind = shouldPlay(v, !!force);
    if (!kind) return;
    if (user && !brand) return;
    played.current = trigger || -1;
    markPlayed();
    const customSrc = v.source === "custom" && brand?.vinheta.source === "custom" ? brand.vinheta : null;
    if (customSrc) {
      setCustom({ url: customSrc.url, video: customSrc.mimeType.startsWith("video/") });
      return;
    }
    playOfficialVinheta(v.durationMs).catch(() => {}).finally(() => onDone?.());
  }, [force, v, brand, user, onDone]);

  useEffect(() => {
    if (!custom) return;
    const tm = setTimeout(() => {
      setCustom(null);
      onDone?.();
    }, v.durationMs);
    return () => clearTimeout(tm);
  }, [custom, v.durationMs, onDone]);

  const close = () => {
    setCustom(null);
    onDone?.();
  };

  return (
    <AnimatePresence>
      {custom && (
        <motion.button type="button" aria-label="Pular vinheta" onClick={close} onKeyDown={close} className="fixed inset-0 z-[200] flex items-center justify-center bg-ink" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0, transition: { duration: 0.6 } }}>
          {custom.video ? <video src={custom.url} autoPlay muted={!v.sound} playsInline className="max-h-full max-w-full" onEnded={close} /> : <motion.img src={custom.url} alt="" className="max-h-[70vh] max-w-[80vw] object-contain" initial={{ scale: 0.9, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ duration: 1.2 }} />}
          <span className="absolute bottom-6 text-xs uppercase tracking-[0.3em] text-fg-3">Toque para pular</span>
        </motion.button>
      )}
    </AnimatePresence>
  );
}
