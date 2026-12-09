import { useMemo, useState } from "react";
import { CheckCheck } from "lucide-react";
import { pendingAcceptance, acceptAllPending } from "../../shared/acceptance";
import { useApp } from "../lib/app-state";
import { Button, Modal, cx } from "../components/ui";
import { useProject } from "./ProjectContext";

export function AcceptAllButton({ className, size = "sm" }: { className?: string; size?: "sm" | "md" }) {
  const { spec, update, readOnly } = useProject();
  const { toast } = useApp();
  const [open, setOpen] = useState(false);
  const [skip, setSkip] = useState<Set<string>>(new Set());
  const pending = useMemo(() => pendingAcceptance(spec), [spec]);
  if (readOnly || pending.total === 0) return null;
  const chosen = pending.groups.filter((g) => !skip.has(g.key));
  const total = chosen.reduce((n, g) => n + g.count, 0);
  const run = () => {
    const keys = chosen.map((g) => g.key);
    let done = 0;
    update((d) => { done = acceptAllPending(d, keys).total; }, `Aceitos ${total} item(ns) de uma vez`);
    setOpen(false);
    setSkip(new Set());
    toast(`${done || total} item(ns) aceitos.`);
  };
  return (
    <>
      <Button size={size} variant="subtle" className={cx("text-ok", className)} icon={<CheckCheck className="size-4" />} onClick={() => setOpen(true)}>
        <span className="hidden sm:inline">Aceitar todos</span><span className="sm:hidden">Aceitar</span> <span className="tabular-nums">({pending.total})</span>
      </Button>
      <Modal open={open} onClose={() => setOpen(false)} size="md" title="Aceitar tudo que está pendente" footer={<>
        <Button variant="ghost" onClick={() => setOpen(false)}>Cancelar</Button>
        <Button variant="gold" disabled={total === 0} icon={<CheckCheck className="size-4" />} onClick={run}>Aceitar {total}</Button>
      </>}>
        <p className="mb-4 text-sm text-fg-2">Rascunhos, sugestões e itens que exigem validação passam para <strong className="text-white">Aprovado</strong>. Conhecimento passa para <strong className="text-white">Confirmado</strong> e decisões propostas para <strong className="text-white">Aprovada</strong>. Itens descartados e tópicos ainda a definir não mudam.</p>
        <ul className="space-y-1.5">
          {pending.groups.map((g) => {
            const on = !skip.has(g.key);
            return (
              <li key={g.key}>
                <label className="flex cursor-pointer items-center gap-3 rounded-xl px-3 py-2 hairline hover:bg-white/5">
                  <input type="checkbox" className="size-4 accent-[#fccf02]" checked={on} onChange={() => setSkip((s) => { const n = new Set(s); if (n.has(g.key)) n.delete(g.key); else n.add(g.key); return n; })} />
                  <span className="flex-1 text-sm text-white">{g.label}</span>
                  <span className="font-mono text-xs text-gold tabular-nums">{g.count}</span>
                </label>
              </li>
            );
          })}
        </ul>
        <p className="mt-4 text-xs text-fg-3">Depois de aceito, qualquer alteração em um item pede um motivo, e tudo fica no histórico de versões, de onde dá para restaurar.</p>
      </Modal>
    </>
  );
}
