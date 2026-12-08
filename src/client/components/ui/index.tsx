import { forwardRef, useEffect, useId, useRef, useState, type ButtonHTMLAttributes, type InputHTMLAttributes, type ReactNode, type SelectHTMLAttributes, type TextareaHTMLAttributes } from "react";
import { AnimatePresence, motion } from "motion/react";
import { Check, Copy, Loader2, Plus, X, GripVertical, ArrowUp, ArrowDown } from "lucide-react";
import { statusLabels } from "../../../shared/methodology";
import { t } from "../../lib/i18n";

export function cx(...c: Array<string | false | null | undefined>) {
  return c.filter(Boolean).join(" ");
}

type Variant = "primary" | "gold" | "ghost" | "outline" | "danger" | "subtle";

const variants: Record<Variant, string> = {
  primary: "bg-gradient-to-b from-purple-bright to-purple-deep text-white shadow-[0_10px_30px_-12px_rgba(178,16,214,0.8),inset_0_1px_0_rgba(255,255,255,0.25)] hover:brightness-110",
  gold: "bg-gradient-to-b from-gold-light via-gold to-gold-deep text-ink shadow-[0_10px_30px_-12px_rgba(252,207,2,0.7),inset_0_1px_0_rgba(255,255,255,0.5)] hover:brightness-105 font-semibold",
  ghost: "text-fg-2 hover:text-fg hover:bg-white/6",
  outline: "text-fg hairline hover:bg-white/5 hover:shadow-[inset_0_0_0_1px_rgba(220,157,244,0.5)]",
  danger: "bg-danger/15 text-danger hover:bg-danger/25 shadow-[inset_0_0_0_1px_rgba(255,92,122,0.35)]",
  subtle: "bg-white/6 text-fg hover:bg-white/10",
};

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: Variant;
  size?: "sm" | "md" | "lg";
  loading?: boolean;
  icon?: ReactNode;
}

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(function Button({ variant = "outline", size = "md", loading, icon, className, children, disabled, ...rest }, ref) {
  const sizes = { sm: "h-8 px-3 text-xs gap-1.5 rounded-xl", md: "h-10 px-4 text-sm gap-2 rounded-2xl", lg: "h-12 px-6 text-base gap-2.5 rounded-2xl" };
  return (
    <button ref={ref} className={cx("shine inline-flex select-none items-center justify-center whitespace-nowrap font-medium transition-all duration-200 active:scale-[0.97] disabled:pointer-events-none disabled:opacity-45", sizes[size], variants[variant], className)} disabled={disabled || loading} {...rest}>
      {loading ? <Loader2 className="size-4 animate-spin" /> : icon}
      {children}
    </button>
  );
});

export function IconButton({ label, className, children, ...rest }: ButtonHTMLAttributes<HTMLButtonElement> & { label: string }) {
  return (
    <button aria-label={label} title={label} className={cx("inline-flex size-8 items-center justify-center rounded-xl text-fg-2 transition hover:bg-white/8 hover:text-fg disabled:opacity-40", className)} {...rest}>
      {children}
    </button>
  );
}

export function Field({ label, hint, error, children, className, required }: { label: ReactNode; hint?: ReactNode; error?: string; children: ReactNode; className?: string; required?: boolean }) {
  return (
    <label className={cx("block", className)}>
      <span className="mb-1.5 flex items-center gap-1 text-xs font-medium uppercase tracking-[0.08em] text-fg-2">
        {label}
        {required && <span className="text-gold">*</span>}
      </span>
      {children}
      {hint && !error && <span className="mt-1 block text-xs text-fg-3">{hint}</span>}
      {error && <span className="mt-1 block text-xs text-danger">{error}</span>}
    </label>
  );
}

export const Input = forwardRef<HTMLInputElement, InputHTMLAttributes<HTMLInputElement>>(function Input({ className, ...rest }, ref) {
  return <input ref={ref} className={cx("input", className)} {...rest} />;
});

export function Textarea({ className, autoGrow = true, ...rest }: TextareaHTMLAttributes<HTMLTextAreaElement> & { autoGrow?: boolean }) {
  const ref = useRef<HTMLTextAreaElement>(null);
  useEffect(() => {
    if (!autoGrow || !ref.current) return;
    ref.current.style.height = "auto";
    ref.current.style.height = `${Math.min(ref.current.scrollHeight + 2, 520)}px`;
  }, [rest.value, autoGrow]);
  return <textarea ref={ref} className={cx("input", className)} {...rest} />;
}

export function Select({ className, options, ...rest }: SelectHTMLAttributes<HTMLSelectElement> & { options: Array<{ value: string; label: string }> }) {
  return (
    <select className={cx("input", className)} {...rest}>
      {options.map((o) => (
        <option key={o.value} value={o.value}>
          {o.label}
        </option>
      ))}
    </select>
  );
}

export function Toggle({ checked, onChange, label, description, disabled }: { checked: boolean; onChange: (v: boolean) => void; label: ReactNode; description?: ReactNode; disabled?: boolean }) {
  const id = useId();
  return (
    <div className="flex items-start justify-between gap-4 py-2">
      <label htmlFor={id} className="cursor-pointer">
        <span className="block text-sm font-medium">{label}</span>
        {description && <span className="block text-xs text-fg-3">{description}</span>}
      </label>
      <button id={id} type="button" role="switch" aria-checked={checked} disabled={disabled} onClick={() => onChange(!checked)} className={cx("relative h-6 w-11 shrink-0 rounded-full transition", checked ? "bg-gradient-to-r from-purple to-purple-bright" : "bg-white/12", disabled && "opacity-50")}>
        <motion.span layout className={cx("absolute top-0.5 size-5 rounded-full shadow", checked ? "right-0.5 bg-gold" : "left-0.5 bg-fg-2")} transition={{ type: "spring", stiffness: 500, damping: 32 }} />
      </button>
    </div>
  );
}

const tone: Record<string, string> = {
  approved: "bg-ok/12 text-ok ring-ok/30",
  confirmed: "bg-ok/12 text-ok ring-ok/30",
  draft: "bg-white/8 text-fg-2 ring-white/15",
  suggested: "bg-purple/18 text-lilac ring-purple/40",
  needs_validation: "bg-warn/12 text-warn ring-warn/30",
  pending: "bg-warn/12 text-warn ring-warn/30",
  discarded: "bg-white/5 text-fg-3 ring-white/10 line-through",
  proposed: "bg-purple/18 text-lilac ring-purple/40",
  rejected: "bg-danger/12 text-danger ring-danger/30",
  superseded: "bg-white/5 text-fg-3 ring-white/10",
  critical: "bg-danger/15 text-danger ring-danger/40",
  high: "bg-warn/15 text-warn ring-warn/35",
  medium: "bg-info/12 text-info ring-info/30",
  low: "bg-white/8 text-fg-2 ring-white/15",
  gold: "bg-gold/15 text-gold ring-gold/35",
  info: "bg-info/12 text-info ring-info/30",
  neutral: "bg-white/8 text-fg-2 ring-white/15",
};

export function Badge({ children, tone: k = "neutral", className }: { children: ReactNode; tone?: string; className?: string }) {
  return <span className={cx("inline-flex items-center gap-1 whitespace-nowrap rounded-full px-2 py-0.5 text-[11px] font-semibold ring-1 ring-inset", tone[k] ?? tone.neutral, className)}>{children}</span>;
}

export function StatusBadge({ status, kind = "item" }: { status: string; kind?: "item" | "knowledge" | "decision" }) {
  const map = statusLabels[kind] as Record<string, string>;
  return <Badge tone={status}>{map[status] ?? status}</Badge>;
}

export function Card({ children, className, spotlight = false, ...rest }: { children: ReactNode; className?: string; spotlight?: boolean } & React.HTMLAttributes<HTMLDivElement>) {
  const ref = useRef<HTMLDivElement>(null);
  const onMove = spotlight
    ? (e: React.MouseEvent) => {
        const r = ref.current?.getBoundingClientRect();
        if (!r || !ref.current) return;
        ref.current.style.setProperty("--mx", `${e.clientX - r.left}px`);
        ref.current.style.setProperty("--my", `${e.clientY - r.top}px`);
      }
    : undefined;
  return (
    <div ref={ref} onMouseMove={onMove} className={cx("glass p-5", spotlight && "spotlight", className)} {...rest}>
      {children}
    </div>
  );
}

export function SectionHeader({ eyebrow, title, description, actions }: { eyebrow?: ReactNode; title: ReactNode; description?: ReactNode; actions?: ReactNode }) {
  return (
    <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
      <div className="min-w-0 max-w-3xl">
        {eyebrow && <div className="mb-2 font-brand text-[11px] uppercase tracking-[0.3em] text-lilac">{eyebrow}</div>}
        <h1 className="text-2xl font-bold text-white md:text-3xl">{title}</h1>
        {description && <p className="mt-2 text-sm text-fg-2">{description}</p>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </div>
  );
}

export function Modal({ open, onClose, title, children, footer, size = "md" }: { open: boolean; onClose: () => void; title: ReactNode; children: ReactNode; footer?: ReactNode; size?: "sm" | "md" | "lg" | "xl" }) {
  useEffect(() => {
    if (!open) return;
    const on = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", on);
    return () => window.removeEventListener("keydown", on);
  }, [open, onClose]);
  const widths = { sm: "max-w-md", md: "max-w-xl", lg: "max-w-3xl", xl: "max-w-5xl" };
  return (
    <AnimatePresence>
      {open && (
        <motion.div className="fixed inset-0 z-[90] flex items-end justify-center p-3 sm:items-center" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
          <div className="absolute inset-0 bg-ink/75" onClick={onClose} />
          <motion.div role="dialog" aria-modal="true" className={cx("glass-strong relative flex max-h-[92vh] w-full flex-col overflow-hidden", widths[size])} initial={{ y: 24, scale: 0.97, opacity: 0 }} animate={{ y: 0, scale: 1, opacity: 1 }} exit={{ y: 16, opacity: 0 }} transition={{ type: "spring", stiffness: 380, damping: 32 }}>
            <div className="flex items-center justify-between gap-4 border-b border-white/8 px-5 py-4">
              <h2 className="text-lg font-semibold">{title}</h2>
              <IconButton label={t("action.close")} onClick={onClose}>
                <X className="size-4" />
              </IconButton>
            </div>
            <div className="overflow-y-auto px-5 py-4">{children}</div>
            {footer && <div className="flex flex-wrap justify-end gap-2 border-t border-white/8 px-5 py-3">{footer}</div>}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

export function Skeleton({ className }: { className?: string }) {
  return <div className={cx("skeleton", className)} />;
}

export function PageSkeleton() {
  return (
    <div className="space-y-4" aria-busy="true" aria-label={t("state.loading")}>
      <Skeleton className="h-9 w-72" />
      <Skeleton className="h-4 w-96 max-w-full" />
      <div className="grid gap-4 md:grid-cols-3">
        <Skeleton className="h-32" />
        <Skeleton className="h-32" />
        <Skeleton className="h-32" />
      </div>
      <Skeleton className="h-64" />
    </div>
  );
}

export function EmptyState({ icon, title, description, action }: { icon?: ReactNode; title: ReactNode; description?: ReactNode; action?: ReactNode }) {
  return (
    <div className="flex flex-col items-center justify-center rounded-3xl px-6 py-12 text-center hairline">
      {icon && <div className="mb-4 flex size-14 items-center justify-center rounded-2xl bg-purple/15 text-lilac ring-1 ring-purple/30">{icon}</div>}
      <h3 className="text-base font-semibold">{title}</h3>
      {description && <p className="mt-1.5 max-w-md text-sm text-fg-2">{description}</p>}
      {action && <div className="mt-5">{action}</div>}
    </div>
  );
}

export function ProgressRing({ value, size = 64, stroke = 6, label }: { value: number; size?: number; stroke?: number; label?: ReactNode }) {
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const id = useId();
  return (
    <div className="relative inline-flex items-center justify-center" style={{ width: size, height: size }} role="img" aria-label={`${value}%`}>
      <svg width={size} height={size} className="-rotate-90">
        <defs>
          <linearGradient id={id} x1="0" x2="1" y1="0" y2="1">
            <stop offset="0" stopColor="#faf482" />
            <stop offset="1" stopColor="#daa602" />
          </linearGradient>
        </defs>
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="rgba(255,255,255,0.08)" strokeWidth={stroke} />
        <motion.circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke={`url(#${id})`} strokeWidth={stroke} strokeLinecap="round" strokeDasharray={c} initial={{ strokeDashoffset: c }} animate={{ strokeDashoffset: c - (c * Math.min(100, Math.max(0, value))) / 100 }} transition={{ duration: 1.1, ease: [0.22, 0.8, 0.2, 1] }} />
      </svg>
      <span className="absolute flex flex-col items-center leading-tight">
        <span className={cx("font-display font-semibold", size >= 100 ? "text-2xl text-white" : "text-sm")}>{value}%</span>
        {label && <span className="text-[10px] font-normal text-fg-3">{label}</span>}
      </span>
    </div>
  );
}

export function ProgressBar({ value, className, tone: k = "gold" }: { value: number; className?: string; tone?: "gold" | "purple" | "ok" }) {
  const colors = { gold: "from-gold-deep via-gold to-gold-light", purple: "from-purple-deep to-purple-bright", ok: "from-ok/70 to-ok" };
  return (
    <div className={cx("h-1.5 overflow-hidden rounded-full bg-white/8", className)} role="progressbar" aria-valuenow={value} aria-valuemin={0} aria-valuemax={100}>
      <motion.div className={cx("h-full rounded-full bg-gradient-to-r", colors[k])} initial={{ width: 0 }} animate={{ width: `${Math.min(100, Math.max(0, value))}%` }} transition={{ duration: 0.9, ease: [0.22, 0.8, 0.2, 1] }} />
    </div>
  );
}

export function Tabs<T extends string>({ tabs, value, onChange, className }: { tabs: Array<{ id: T; label: ReactNode; count?: number }>; value: T; onChange: (v: T) => void; className?: string }) {
  const id = useId();
  return (
    <div className={cx("flex gap-1 overflow-x-auto rounded-2xl bg-white/4 p-1 hairline", className)} role="tablist">
      {tabs.map((tb) => (
        <button key={tb.id} role="tab" aria-selected={value === tb.id} onClick={() => onChange(tb.id)} className={cx("relative whitespace-nowrap rounded-xl px-3.5 py-1.5 text-sm transition", value === tb.id ? "text-white" : "text-fg-2 hover:text-fg")}>
          {value === tb.id && <motion.span layoutId={`tab-${id}`} className="absolute inset-0 rounded-xl bg-gradient-to-b from-purple/60 to-purple-deep/70 ring-1 ring-purple-bright/40" transition={{ type: "spring", stiffness: 420, damping: 34 }} />}
          <span className="relative z-10 flex items-center gap-1.5">
            {tb.label}
            {tb.count !== undefined && <span className="rounded-full bg-black/30 px-1.5 text-[10px]">{tb.count}</span>}
          </span>
        </button>
      ))}
    </div>
  );
}

export function ListEditor({ value, onChange, placeholder = "Novo item", addLabel, multiline = false, disabled }: { value: string[]; onChange: (v: string[]) => void; placeholder?: string; addLabel?: string; multiline?: boolean; disabled?: boolean }) {
  const [draft, setDraft] = useState("");
  const add = () => {
    const v = draft.trim();
    if (!v) return;
    onChange([...value, v]);
    setDraft("");
  };
  const move = (i: number, d: number) => {
    const j = i + d;
    if (j < 0 || j >= value.length) return;
    const n = [...value];
    [n[i], n[j]] = [n[j], n[i]];
    onChange(n);
  };
  return (
    <div className="space-y-1.5">
      {value.map((item, i) => (
        <div key={i} className="group flex items-start gap-1.5">
          <GripVertical className="mt-2.5 size-3.5 shrink-0 text-fg-3" />
          {multiline ? (
            <Textarea value={item} disabled={disabled} rows={1} className="min-h-0 py-1.5 text-sm" onChange={(e) => onChange(value.map((x, j) => (j === i ? e.target.value : x)))} />
          ) : (
            <Input value={item} disabled={disabled} className="py-1.5 text-sm" onChange={(e) => onChange(value.map((x, j) => (j === i ? e.target.value : x)))} />
          )}
          {!disabled && (
            <div className="flex shrink-0 opacity-60 transition group-hover:opacity-100">
              <IconButton label="Mover para cima" onClick={() => move(i, -1)} disabled={i === 0}>
                <ArrowUp className="size-3.5" />
              </IconButton>
              <IconButton label="Mover para baixo" onClick={() => move(i, 1)} disabled={i === value.length - 1}>
                <ArrowDown className="size-3.5" />
              </IconButton>
              <IconButton label={t("action.remove")} onClick={() => onChange(value.filter((_, j) => j !== i))}>
                <X className="size-3.5" />
              </IconButton>
            </div>
          )}
        </div>
      ))}
      {!disabled && (
        <div className="flex gap-1.5">
          <Input value={draft} placeholder={placeholder} className="py-1.5 text-sm" onChange={(e) => setDraft(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); add(); } }} />
          <Button size="sm" variant="subtle" className="h-9" onClick={add} icon={<Plus className="size-3.5" />} disabled={!draft.trim()}>
            {addLabel ?? t("action.add")}
          </Button>
        </div>
      )}
    </div>
  );
}

export function TagInput({ value, onChange, suggestions = [], placeholder = "Digite e pressione Enter" }: { value: string[]; onChange: (v: string[]) => void; suggestions?: string[]; placeholder?: string }) {
  const [draft, setDraft] = useState("");
  const add = (v: string) => {
    const s = v.trim();
    if (s && !value.includes(s)) onChange([...value, s]);
    setDraft("");
  };
  const rest = suggestions.filter((s) => !value.includes(s));
  return (
    <div>
      <div className="input flex flex-wrap items-center gap-1.5 py-1.5">
        {value.map((v) => (
          <span key={v} className="inline-flex items-center gap-1 rounded-full bg-purple/25 px-2.5 py-0.5 text-xs text-lilac ring-1 ring-purple/40">
            {v}
            <button onClick={() => onChange(value.filter((x) => x !== v))} aria-label={`Remover ${v}`} className="hover:text-white">
              <X className="size-3" />
            </button>
          </span>
        ))}
        <input value={draft} onChange={(e) => setDraft(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter" || e.key === ",") { e.preventDefault(); add(draft); } else if (e.key === "Backspace" && !draft && value.length) onChange(value.slice(0, -1)); }} placeholder={value.length ? "" : placeholder} className="min-w-[8rem] flex-1 bg-transparent py-1 text-sm outline-none placeholder:text-fg-3" />
      </div>
      {rest.length > 0 && (
        <div className="mt-2 flex flex-wrap gap-1.5">
          {rest.slice(0, 14).map((s) => (
            <button key={s} onClick={() => add(s)} className="rounded-full px-2.5 py-0.5 text-xs text-fg-2 hairline transition hover:bg-white/6 hover:text-fg">
              + {s}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

export function CopyButton({ text, label, size = "sm" }: { text: string; label?: string; size?: "sm" | "md" }) {
  const [done, setDone] = useState(false);
  return (
    <Button size={size} variant="subtle" icon={done ? <Check className="size-3.5 text-ok" /> : <Copy className="size-3.5" />} onClick={async () => {
      try {
        await navigator.clipboard.writeText(text);
      } catch {
        const ta = document.createElement("textarea");
        ta.value = text;
        document.body.appendChild(ta);
        ta.select();
        document.execCommand("copy");
        ta.remove();
      }
      setDone(true);
      setTimeout(() => setDone(false), 1600);
    }}>
      {done ? t("action.copied") : label ?? t("action.copy")}
    </Button>
  );
}

export function Spinner({ className }: { className?: string }) {
  return <Loader2 className={cx("size-4 animate-spin text-lilac", className)} />;
}

export function Stat({ label, value, hint, icon }: { label: ReactNode; value: ReactNode; hint?: ReactNode; icon?: ReactNode }) {
  return (
    <Card spotlight className="flex items-start gap-4">
      {icon && <div className="flex size-11 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-b from-purple/40 to-purple-deep/40 text-gold ring-1 ring-purple-bright/30">{icon}</div>}
      <div className="min-w-0">
        <div className="text-xs uppercase tracking-[0.12em] text-fg-3">{label}</div>
        <div className="mt-1 font-display text-3xl font-bold leading-none text-white tabular-nums">{value}</div>
        {hint && <div className="mt-1.5 text-xs text-fg-2">{hint}</div>}
      </div>
    </Card>
  );
}
