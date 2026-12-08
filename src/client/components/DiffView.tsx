import { useMemo, useState } from "react";
import type { DiffLine } from "../../shared/diff";
import { cx } from "./ui";

export function DiffView({ lines, context = 3, className }: { lines: DiffLine[]; context?: number; className?: string }) {
  const [full, setFull] = useState(false);
  const rows = useMemo(() => {
    if (full) return lines.map((l, i) => ({ l, i }));
    const keep = new Set<number>();
    lines.forEach((l, i) => {
      if (l.type !== "same") for (let k = Math.max(0, i - context); k <= Math.min(lines.length - 1, i + context); k++) keep.add(k);
    });
    const out: Array<{ l: DiffLine | null; i: number }> = [];
    let gap = false;
    lines.forEach((l, i) => {
      if (keep.has(i)) {
        out.push({ l, i });
        gap = false;
      } else if (!gap) {
        out.push({ l: null, i });
        gap = true;
      }
    });
    return out;
  }, [lines, full, context]);
  const changed = lines.some((l) => l.type !== "same");

  if (!changed) return <p className={cx("rounded-xl bg-black/30 p-4 text-sm text-fg-3", className)}>Nenhuma diferença.</p>;
  return (
    <div className={cx("overflow-hidden rounded-xl bg-black/40 hairline", className)}>
      <div className="flex justify-end border-b border-white/5 px-3 py-1.5">
        <button onClick={() => setFull((f) => !f)} className="text-xs text-lilac hover:underline">{full ? "Mostrar só alterações" : "Mostrar documento inteiro"}</button>
      </div>
      <div className="max-h-[65vh] overflow-auto font-mono text-xs leading-relaxed">
        {rows.map(({ l, i }) =>
          l === null ? (
            <div key={`g${i}`} className="bg-white/3 px-3 py-1 text-fg-3">···</div>
          ) : (
            <div key={i} className={cx("flex whitespace-pre-wrap break-words", l.type === "add" && "bg-ok/10 text-ok", l.type === "del" && "bg-danger/10 text-danger", l.type === "same" && "text-fg-2")}>
              <span className="w-10 shrink-0 select-none pr-2 text-right text-fg-3/60">{l.a ?? ""}</span>
              <span className="w-10 shrink-0 select-none pr-2 text-right text-fg-3/60">{l.b ?? ""}</span>
              <span className="w-4 shrink-0 select-none">{l.type === "add" ? "+" : l.type === "del" ? "-" : " "}</span>
              <span className="min-w-0 flex-1 pr-3">{l.text || " "}</span>
            </div>
          ),
        )}
      </div>
    </div>
  );
}
