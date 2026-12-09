import { useEffect, useState, type ReactNode } from "react";
import { Plus } from "lucide-react";
import { Button, Modal } from "./ui";

export function useCreateDialog<T extends { id: string }>(make: () => T, commit: (item: T) => void) {
  const [draft, setDraft] = useState<T | null>(null);
  const [another, setAnother] = useState(false);
  const [flash, setFlash] = useState<string | null>(null);

  useEffect(() => {
    if (!another) return;
    setAnother(false);
    setDraft(make());
  }, [another, make]);

  useEffect(() => {
    if (!flash) return;
    const t1 = setTimeout(() => document.getElementById(`item-${flash}`)?.scrollIntoView({ behavior: "smooth", block: "center" }), 60);
    const t2 = setTimeout(() => setFlash(null), 2200);
    return () => { clearTimeout(t1); clearTimeout(t2); };
  }, [flash]);

  const save = (thenAnother: boolean) => {
    if (!draft) return;
    commit(draft);
    setDraft(null);
    if (thenAnother) setTimeout(() => setAnother(true), 0);
    else setFlash(draft.id);
  };

  const patch = (fn: (x: T) => void) => setDraft((d) => {
    if (!d) return d;
    const n = structuredClone(d);
    fn(n);
    return n;
  });

  const dialog = (opts: { title: string; addLabel: string; render: (d: T, patch: (fn: (x: T) => void) => void) => ReactNode; size?: "sm" | "md" | "lg" }) => (
    <Modal open={!!draft} onClose={() => setDraft(null)} size={opts.size ?? "md"} title={draft ? <span className="flex items-center gap-2">{opts.title} <span className="font-mono text-sm text-gold">{draft.id}</span></span> : ""} footer={<>
      <Button variant="ghost" onClick={() => setDraft(null)}>Cancelar</Button>
      <Button variant="subtle" onClick={() => save(true)}>Salvar e criar outro</Button>
      <Button variant="gold" icon={<Plus className="size-4" />} onClick={() => save(false)}>{opts.addLabel}</Button>
    </>}>
      {draft && (
        <div className="grid gap-4" onKeyDown={(e) => { if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) { e.preventDefault(); save(false); } }}>
          {opts.render(draft, patch)}
          <p className="text-xs text-fg-3">Ctrl + Enter adiciona. O item entra na lista e pode ser editado depois.</p>
        </div>
      )}
    </Modal>
  );

  return { start: () => setDraft(make()), dialog, flash };
}
