import { useEffect, useMemo, useRef } from "react";
import { marked } from "marked";
import DOMPurify from "dompurify";

let mermaidPromise: Promise<typeof import("mermaid").default> | null = null;

function loadMermaid() {
  if (!mermaidPromise) {
    mermaidPromise = import("mermaid").then((m) => {
      m.default.initialize({ startOnLoad: false, theme: "base", securityLevel: "strict", themeVariables: { primaryColor: "#f3e3fb", primaryBorderColor: "#640187", primaryTextColor: "#190222", lineColor: "#640187", secondaryColor: "#fff6c2", tertiaryColor: "#fbf9fc", fontFamily: "Manrope, sans-serif" } });
      return m.default;
    });
  }
  return mermaidPromise;
}

let seq = 0;

export function Markdown({ content, className }: { content: string; className?: string }) {
  const ref = useRef<HTMLDivElement>(null);
  const html = useMemo(() => {
    const raw = marked.parse(content, { async: false, gfm: true }) as string;
    return DOMPurify.sanitize(raw, { USE_PROFILES: { html: true } });
  }, [content]);

  useEffect(() => {
    const root = ref.current;
    if (!root) return;
    const blocks = Array.from(root.querySelectorAll("pre > code.language-mermaid"));
    if (!blocks.length) return;
    let cancelled = false;
    loadMermaid().then(async (mermaid) => {
      for (const code of blocks) {
        if (cancelled) return;
        const pre = code.parentElement;
        if (!pre) continue;
        try {
          const { svg } = await mermaid.render(`ckm-${++seq}`, code.textContent ?? "");
          const box = document.createElement("div");
          box.className = "mermaid-box";
          box.innerHTML = DOMPurify.sanitize(svg, { USE_PROFILES: { svg: true, svgFilters: true }, ADD_TAGS: ["foreignObject"] });
          pre.replaceWith(box);
        } catch {
          pre.classList.add("mermaid-error");
        }
      }
    });
    return () => {
      cancelled = true;
    };
  }, [html]);

  return <div ref={ref} className={`prose-ck ${className ?? ""}`} dangerouslySetInnerHTML={{ __html: html }} />;
}
