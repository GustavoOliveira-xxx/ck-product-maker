export const NONE = "_Não definido._";

export function esc(value: string): string {
  return (value ?? "").replace(/\|/g, "\\|").replace(/\r?\n/g, "<br>");
}

export function table(headers: string[], rows: string[][]): string {
  if (!rows.length) return NONE;
  const head = `| ${headers.join(" | ")} |`;
  const sep = `| ${headers.map(() => "---").join(" | ")} |`;
  const body = rows.map((r) => `| ${r.map((c) => esc(c || "-")).join(" | ")} |`).join("\n");
  return `${head}\n${sep}\n${body}`;
}

export function bullets(items: string[], fallback = NONE): string {
  const list = items.map((i) => i.trim()).filter(Boolean);
  return list.length ? list.map((i) => `- ${i}`).join("\n") : fallback;
}

export function numbered(items: string[], fallback = NONE): string {
  const list = items.map((i) => i.trim()).filter(Boolean);
  return list.length ? list.map((i, n) => `${n + 1}. ${i}`).join("\n") : fallback;
}

export function text(value: string, fallback = NONE): string {
  return value && value.trim() ? value.trim() : fallback;
}

export function code(lang: string, body: string): string {
  return "```" + lang + "\n" + body.trim() + "\n```";
}

export function mermaidId(value: string): string {
  return value.normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^A-Za-z0-9_]/g, "_") || "X";
}

export function join(...blocks: Array<string | false | null | undefined>): string {
  return blocks.filter((b): b is string => typeof b === "string" && b.length > 0).join("\n\n") + "\n";
}
