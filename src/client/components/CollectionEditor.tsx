import { useEffect, useMemo, useState, type ReactNode } from "react";
import { AnimatePresence, motion } from "motion/react";
import { ChevronDown, Plus, Check, CheckCheck, Ban, RotateCcw, Trash2, Search, Bot, User as UserIcon, Cpu, LayoutTemplate } from "lucide-react";
import { statusLabels } from "../../shared/methodology";
import { isAcceptable } from "../../shared/acceptance";
import { Badge, Button, EmptyState, Field, Input, ListEditor, Modal, Select, StatusBadge, Textarea, cx } from "./ui";

export type FieldDef<T> =
  | { key: keyof T & string; label: string; type: "text" | "textarea" | "number"; full?: boolean; hint?: string; placeholder?: string; rows?: number }
  | { key: keyof T & string; label: string; type: "list"; full?: boolean; hint?: string; placeholder?: string; multiline?: boolean }
  | { key: keyof T & string; label: string; type: "select"; options: Array<{ value: string; label: string }>; full?: boolean; hint?: string }
  | { key: keyof T & string; label: string; type: "refs"; options: Array<{ value: string; label: string }>; full?: boolean; hint?: string }
  | { key: keyof T & string; label: string; type: "checkbox"; full?: boolean; hint?: string }
  | { key: string; label: string; type: "custom"; render: (item: T, set: (fn: (x: T) => void, summary: string) => void) => ReactNode; full?: boolean };

interface Props<T extends { id: string; status?: string }> {
  items: T[];
  mutate: (fn: (list: T[]) => void, summary: string) => void;
  create?: () => T;
  createLabel?: string;
  title: (item: T) => string;
  subtitle?: (item: T) => ReactNode;
  badges?: (item: T) => ReactNode;
  fields: Array<FieldDef<T>>;
  statusKind?: "item" | "knowledge" | "decision";
  emptyTitle?: string;
  emptyDescription?: string;
  noun?: string;
  disabled?: boolean;
  filterFn?: (item: T, q: string) => boolean;
  extraFilters?: ReactNode;
  defaultOpen?: boolean;
  approveValue?: string;
  discardValue?: string;
  statusless?: boolean;
}

const sourceIcon: Record<string, typeof Bot> = { ai: Bot, user: UserIcon, system: Cpu, template: LayoutTemplate };

export function SourceTag({ source }: { source?: string }) {
  if (!source) return null;
  const I = sourceIcon[source] ?? Cpu;
  const label = (statusLabels.source as Record<string, string>)[source] ?? source;
  return <span className="inline-flex items-center gap-1 text-[11px] text-fg-3" title={`Origem: ${label}`}><I className="size-3" /> {label}</span>;
}

export function CollectionEditor<T extends { id: string; status?: string; source?: string }>({ items, mutate, create, createLabel, title, subtitle, badges, fields, statusKind = "item", emptyTitle = "Nenhum item", emptyDescription, noun = "item", disabled, filterFn, extraFilters, defaultOpen = false, approveValue, discardValue = "discarded", statusless = false }: Props<T>) {
  const [open, setOpen] = useState<Set<string>>(new Set());
  const [q, setQ] = useState("");
  const [status, setStatus] = useState("all");
  const [draft, setDraft] = useState<T | null>(null);
  const [another, setAnother] = useState(false);
  const [confirmAll, setConfirmAll] = useState(false);
  const [flash, setFlash] = useState<string | null>(null);
  const novo = /(a|ade|ão)$/.test(noun) ? "Nova" : "Novo";
  const approved = approveValue ?? (statusKind === "knowledge" ? "confirmed" : "approved");
  const statusMap = statusLabels[statusKind] as Record<string, string>;

  const shown = useMemo(() => items.filter((i) => (statusless || (status === "all" ? i.status !== discardValue : i.status === status)) && (!q || (filterFn ? filterFn(i, q.toLowerCase()) : `${i.id} ${title(i)}`.toLowerCase().includes(q.toLowerCase())))), [items, status, q, filterFn, title, discardValue]);
  const counts = useMemo(() => {
    const c: Record<string, number> = {};
    for (const i of items) if (i.status) c[i.status] = (c[i.status] ?? 0) + 1;
    return c;
  }, [items]);

  const pending = useMemo(() => (statusless ? [] : shown.filter((i) => isAcceptable(statusKind, i.status))), [shown, statusless, statusKind]);

  useEffect(() => {
    if (!another || !create) return;
    setAnother(false);
    setDraft(create());
  }, [items, another, create]);

  useEffect(() => {
    if (!flash) return;
    const el = document.getElementById(`item-${flash}`);
    el?.scrollIntoView({ behavior: "smooth", block: "nearest" });
    const t = setTimeout(() => setFlash(null), 2200);
    return () => clearTimeout(t);
  }, [flash]);

  const saveDraft = (thenAnother: boolean) => {
    if (!draft) return;
    const item = draft;
    mutate((list) => list.push(item), `${novo} ${noun}: ${item.id}`);
    setDraft(null);
    if (thenAnother) setAnother(true);
    else setFlash(item.id);
  };

  const draftSet = (fn: (x: T) => void) => setDraft((d) => {
    if (!d) return d;
    const n = structuredClone(d);
    fn(n);
    return n;
  });

  const set = (id: string) => (fn: (x: T) => void, summary: string) => mutate((list) => {
    const it = list.find((x) => x.id === id);
    if (it) fn(it);
  }, summary);

  const renderFields = (item: T, setter: (fn: (x: T) => void, summary: string) => void, st: string | undefined) => (
    <>
      {st !== undefined && (
        <Field label="Status">
          <Select value={st} onChange={(e) => setter((x) => { x.status = e.target.value; }, `Status de ${item.id}`)} options={Object.entries(statusMap).map(([k, v]) => ({ value: k, label: v }))} />
        </Field>
      )}
      {fields.map((f) => {
        const cls = f.full || f.type === "textarea" || f.type === "list" || f.type === "refs" ? "md:col-span-2" : "";
        if (f.type === "custom") return <div key={f.key} className={f.full ? "md:col-span-2" : ""}>{f.render(item, setter)}</div>;
        const v = (item as Record<string, unknown>)[f.key];
        const write = (val: unknown) => setter((x) => { (x as Record<string, unknown>)[f.key] = val; }, `${f.label} de ${item.id}`);
        return (
          <Field key={f.key} label={f.label} hint={f.hint} className={cls}>
            {f.type === "text" && <Input value={String(v ?? "")} placeholder={f.placeholder} onChange={(e) => write(e.target.value)} />}
            {f.type === "number" && <Input type="number" value={Number(v ?? 0)} onChange={(e) => write(Number(e.target.value))} />}
            {f.type === "textarea" && <Textarea rows={f.rows ?? 2} value={String(v ?? "")} placeholder={f.placeholder} onChange={(e) => write(e.target.value)} />}
            {f.type === "list" && <ListEditor value={(v as string[]) ?? []} onChange={write} placeholder={f.placeholder} multiline={f.multiline} disabled={disabled} />}
            {f.type === "select" && <Select value={String(v ?? "")} onChange={(e) => write(e.target.value)} options={f.options} />}
            {f.type === "checkbox" && <input type="checkbox" checked={!!v} onChange={(e) => write(e.target.checked)} className="size-4 accent-[#fccf02]" />}
            {f.type === "refs" && (
              <div className="flex flex-wrap gap-1.5">
                {f.options.length === 0 && <span className="text-xs text-fg-3">Nenhuma opção disponível.</span>}
                {f.options.map((o) => {
                  const list = (v as string[]) ?? [];
                  const on = list.includes(o.value);
                  return <button type="button" key={o.value} onClick={() => write(on ? list.filter((x) => x !== o.value) : [...list, o.value])} className={cx("max-w-full truncate rounded-full px-2.5 py-1 text-xs transition", on ? "bg-gold/15 text-gold ring-1 ring-gold/40" : "text-fg-2 hairline hover:bg-white/5")}>{o.label}</button>;
                })}
              </div>
            )}
          </Field>
        );
      })}
    </>
  );

  const toggle = (id: string) => setOpen((s) => {
    const n = new Set(s);
    if (n.has(id)) n.delete(id);
    else n.add(id);
    return n;
  });

  return (
    <div>
      <div className="mb-4 flex flex-wrap items-center gap-2">
        <div className="relative min-w-[12rem] flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-fg-3" />
          <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder={`Buscar ${noun}`} className="py-2 pl-9 text-sm" aria-label={`Buscar ${noun}`} />
        </div>
        {!statusless && items.some((i) => i.status) && (
          <Select value={status} onChange={(e) => setStatus(e.target.value)} className="w-auto py-2 text-sm" aria-label="Filtrar por status" options={[{ value: "all", label: `Ativos (${items.filter((i) => i.status !== discardValue).length})` }, ...Object.entries(statusMap).map(([k, v]) => ({ value: k, label: `${v} (${counts[k] ?? 0})` }))]} />
        )}
        {extraFilters}
        {!disabled && pending.length > 0 && (
          <Button variant="subtle" size="md" className="text-ok" icon={<CheckCheck className="size-4" />} onClick={() => setConfirmAll(true)}>{statusKind === "knowledge" ? "Confirmar todos" : "Aprovar todos"} ({pending.length})</Button>
        )}
        {create && !disabled && (
          <Button variant="primary" size="md" icon={<Plus className="size-4" />} onClick={() => setDraft(create())}>{createLabel ?? `Adicionar ${noun}`}</Button>
        )}
      </div>
      {!shown.length ? (
        <EmptyState title={items.length ? "Nada neste filtro" : emptyTitle} description={items.length ? "Ajuste a busca ou o filtro de status." : emptyDescription} />
      ) : (
        <ul className="space-y-2">
          <AnimatePresence initial={false}>
            {shown.map((item) => {
              const isOpen = open.has(item.id) || (defaultOpen && shown.length === 1);
              const st = statusless ? undefined : item.status;
              return (
                <motion.li key={item.id} id={`item-${item.id}`} layout="position" initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, height: 0 }} className={cx("glass overflow-hidden rounded-2xl", st === approved && "shadow-[inset_3px_0_0_var(--color-ok)]", st === "suggested" && "shadow-[inset_3px_0_0_var(--color-purple-bright)]", st === "needs_validation" && "shadow-[inset_3px_0_0_var(--color-warn)]", st === discardValue && "opacity-60", flash === item.id && "ring-2 ring-gold/60")}>
                  <div className="flex items-start gap-3 px-4 py-3">
                    <button onClick={() => toggle(item.id)} className="flex min-w-0 flex-1 items-start gap-3 text-left" aria-expanded={isOpen}>
                      <ChevronDown className={cx("mt-1 size-4 shrink-0 text-fg-3 transition", isOpen && "rotate-180")} />
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-mono text-xs text-gold">{item.id}</span>
                          <span className={cx("font-medium text-white", st === discardValue && "line-through")}>{title(item) || <em className="text-fg-3">Sem título</em>}</span>
                        </div>
                        <div className="mt-1 flex flex-wrap items-center gap-2">
                          {st && <StatusBadge status={st} kind={statusKind} />}
                          {badges?.(item)}
                          <SourceTag source={item.source} />
                          {subtitle && <span className="text-xs text-fg-3">{subtitle(item)}</span>}
                        </div>
                      </div>
                    </button>
                    {!disabled && st !== undefined && (
                      <div className="flex shrink-0 items-center gap-1">
                        {st !== approved && st !== discardValue && <Button size="sm" variant="subtle" className="text-ok" icon={<Check className="size-3.5" />} onClick={() => set(item.id)((x) => { x.status = approved; }, `${statusMap[approved]}: ${item.id}`)}>{statusKind === "knowledge" ? "Confirmar" : "Aprovar"}</Button>}
                        {st !== discardValue ? (
                          <Button size="sm" variant="ghost" icon={<Ban className="size-3.5" />} aria-label="Descartar" title="Descartar" onClick={() => set(item.id)((x) => { x.status = discardValue; }, `Descartado: ${item.id}`)} />
                        ) : (
                          <Button size="sm" variant="ghost" icon={<RotateCcw className="size-3.5" />} onClick={() => set(item.id)((x) => { x.status = statusKind === "knowledge" ? "needs_validation" : statusKind === "decision" ? "proposed" : "draft"; }, `Restaurado: ${item.id}`)}>Restaurar</Button>
                        )}
                      </div>
                    )}
                  </div>
                  <AnimatePresence initial={false}>
                    {isOpen && (
                      <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: "auto", opacity: 1 }} exit={{ height: 0, opacity: 0 }} transition={{ duration: 0.25 }}>
                        <fieldset disabled={disabled} className="grid gap-4 border-t border-white/6 px-4 pb-4 pt-4 md:grid-cols-2">
                          {renderFields(item, set(item.id), st)}
                          {!disabled && (
                            <div className="flex justify-end md:col-span-2">
                              <Button size="sm" variant="danger" icon={<Trash2 className="size-3.5" />} onClick={() => mutate((list) => { const i = list.findIndex((x) => x.id === item.id); if (i >= 0) list.splice(i, 1); }, `Removido: ${item.id}`)}>Remover {noun}</Button>
                            </div>
                          )}
                        </fieldset>
                      </motion.div>
                    )}
                  </AnimatePresence>
                </motion.li>
              );
            })}
          </AnimatePresence>
        </ul>
      )}
      <Modal open={!!draft} onClose={() => setDraft(null)} size="lg" title={draft ? <span className="flex items-center gap-2">{novo} {noun} <span className="font-mono text-sm text-gold">{draft.id}</span></span> : ""} footer={<>
        <Button variant="ghost" onClick={() => setDraft(null)}>Cancelar</Button>
        <Button variant="subtle" onClick={() => saveDraft(true)}>Salvar e criar outro</Button>
        <Button variant="gold" icon={<Plus className="size-4" />} onClick={() => saveDraft(false)}>{createLabel ?? `Adicionar ${noun}`}</Button>
      </>}>
        {draft && (
          <div className="grid gap-4 md:grid-cols-2" onKeyDown={(e) => { if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) { e.preventDefault(); saveDraft(false); } }}>
            {renderFields(draft, (fn) => draftSet(fn), statusless ? undefined : draft.status)}
            <p className="text-xs text-fg-3 md:col-span-2">Ctrl + Enter adiciona. O item entra na lista e pode ser editado depois.</p>
          </div>
        )}
      </Modal>
      <Modal open={confirmAll} onClose={() => setConfirmAll(false)} size="sm" title={statusKind === "knowledge" ? "Confirmar todos" : "Aprovar todos"} footer={<>
        <Button variant="ghost" onClick={() => setConfirmAll(false)}>Cancelar</Button>
        <Button variant="gold" icon={<CheckCheck className="size-4" />} onClick={() => {
          const ids = new Set(pending.map((p) => p.id));
          mutate((list) => { for (const x of list) if (ids.has(x.id)) x.status = approved; }, `${statusKind === "knowledge" ? "Confirmados" : "Aprovados"} ${ids.size} ${noun}(s) de uma vez`);
          setConfirmAll(false);
        }}>{statusKind === "knowledge" ? "Confirmar" : "Aprovar"} {pending.length}</Button>
      </>}>
        <p className="text-sm text-fg-2">{pending.length} {noun}(s) pendentes neste filtro passam para <strong className="text-white">{statusMap[approved]}</strong>. Itens descartados não mudam. Depois de aprovado, qualquer alteração pede um motivo, e tudo fica registrado no histórico.</p>
      </Modal>
    </div>
  );
}

export function PriorityBadge({ p }: { p: string }) {
  const tone = p === "P0" ? "critical" : p === "P1" ? "high" : p === "P2" ? "medium" : "low";
  return <Badge tone={tone}>{p}</Badge>;
}
