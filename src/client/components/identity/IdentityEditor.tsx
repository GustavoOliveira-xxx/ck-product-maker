import { useMemo, useState } from "react";
import { Plus, X, AlertTriangle, Bell, Search as SearchIcon, Heart, Star } from "lucide-react";
import type { Color, Identity } from "../../../shared/schema";
import { contrastRatio, readableOn, identityContrastIssues } from "../../../shared/identity";
import { Button, Field, Input, ListEditor, Select, TagInput, Textarea, cx } from "../ui";

const fontOptions = ["Space Grotesk", "Manrope", "Russo One", "Inter", "Poppins", "Montserrat", "Nunito", "Fredoka", "Baloo 2", "DM Sans", "Plus Jakarta Sans", "Sora", "Outfit", "Lexend", "Playfair Display", "Merriweather", "Lora", "IBM Plex Sans", "Roboto", "Open Sans", "Source Sans 3", "Work Sans", "Rubik", "Quicksand", "Raleway"];
export const personalityOptions = ["Premium", "Sofisticada", "Tecnológica", "Amigável", "Infantil", "Lúdica", "Confiável", "Corporativa", "Ousada", "Minimalista", "Acolhedora", "Energética", "Elegante", "Divertida", "Sustentável", "Inovadora", "Séria", "Jovem"];

export function ColorList({ label, value, onChange }: { label: string; value: Color[]; onChange: (v: Color[]) => void }) {
  return (
    <div>
      <div className="mb-1.5 text-xs font-medium uppercase tracking-[0.08em] text-fg-2">{label}</div>
      <div className="space-y-1.5">
        {value.map((c, i) => (
          <div key={i} className="flex items-center gap-2">
            <label className="relative size-9 shrink-0 cursor-pointer overflow-hidden rounded-xl ring-1 ring-white/15" style={{ background: c.hex }}>
              <input type="color" value={c.hex} onChange={(e) => onChange(value.map((x, j) => (j === i ? { ...x, hex: e.target.value } : x)))} className="absolute inset-0 cursor-pointer opacity-0" aria-label={`Cor ${c.name}`} />
            </label>
            <Input value={c.hex} onChange={(e) => { const v = e.target.value; if (/^#[0-9a-fA-F]{0,6}$/.test(v)) onChange(value.map((x, j) => (j === i ? { ...x, hex: v.length === 7 ? v : x.hex } : x))); }} className="w-24 py-1.5 font-mono text-xs" aria-label="HEX" />
            <Input value={c.name} onChange={(e) => onChange(value.map((x, j) => (j === i ? { ...x, name: e.target.value } : x)))} className="py-1.5 text-sm" placeholder="Nome" />
            <Input value={c.role} onChange={(e) => onChange(value.map((x, j) => (j === i ? { ...x, role: e.target.value } : x)))} className="hidden py-1.5 text-sm md:block" placeholder="Papel (ex.: fundo, ação principal)" />
            <button onClick={() => onChange(value.filter((_, j) => j !== i))} className="rounded-lg p-1.5 text-fg-3 hover:bg-white/8 hover:text-fg" aria-label="Remover cor"><X className="size-4" /></button>
          </div>
        ))}
        <Button size="sm" variant="subtle" icon={<Plus className="size-3.5" />} onClick={() => onChange([...value, { name: `Cor ${value.length + 1}`, hex: "#a308c8", role: "" }])}>Adicionar cor</Button>
      </div>
    </div>
  );
}

export function IdentityPreview({ identity, logoUrl, compact = false }: { identity: Identity; logoUrl?: string | null; compact?: boolean }) {
  const p = identity.primary[0]?.hex ?? "#a308c8";
  const s = identity.secondary[0]?.hex ?? identity.primary[1]?.hex ?? "#640187";
  const a = identity.accent[0]?.hex ?? "#fccf02";
  const bg = identity.neutral[0]?.hex ?? "#0b0711";
  const surface = identity.neutral[1]?.hex ?? (contrastRatio(bg, "#ffffff") > 7 ? "#1c1029" : "#ffffff");
  const fg = readableOn(bg);
  const fgSurface = readableOn(surface);
  const r = identity.radius;
  const head = `"${identity.headingFont || "Space Grotesk"}", system-ui, sans-serif`;
  const body = `"${identity.bodyFont || "Manrope"}", system-ui, sans-serif`;
  const fontsHref = useMemo(() => {
    const fams = [identity.headingFont, identity.bodyFont].filter((f) => f && !["Space Grotesk", "Manrope", "Russo One"].includes(f));
    return fams.length ? `https://fonts.googleapis.com/css2?${fams.map((f) => `family=${encodeURIComponent(f)}:wght@400;600;700`).join("&")}&display=swap` : "";
  }, [identity.headingFont, identity.bodyFont]);
  return (
    <div className="overflow-hidden rounded-3xl ring-1 ring-white/10" style={{ background: bg, color: fg, fontFamily: body }}>
      {fontsHref && <link rel="stylesheet" href={fontsHref} />}
      <div className="flex items-center justify-between px-5 py-3" style={{ background: s, color: readableOn(s) }}>
        <div className="flex items-center gap-2" style={{ fontFamily: head, fontWeight: 700 }}>
          {logoUrl ? <img src={logoUrl} alt="" className="h-7 w-auto object-contain" /> : <span className="flex size-7 items-center justify-center text-xs" style={{ background: a, color: readableOn(a), borderRadius: r / 2 }}>{(identity.visualName || "P").slice(0, 1)}</span>}
          {identity.visualName || "Produto"}
        </div>
        <div className="flex items-center gap-3 opacity-80">
          <SearchIcon className="size-4" />
          <Bell className="size-4" />
        </div>
      </div>
      <div className={cx("space-y-4 p-5", compact && "p-4")}>
        <div>
          <div style={{ fontFamily: head, fontWeight: 700, fontSize: compact ? 20 : 26, lineHeight: 1.15 }}>{identity.concept ? identity.concept.split(/[.:]/)[0].slice(0, 60) : "Título de exemplo"}</div>
          <p className="mt-1 text-sm opacity-75">{identity.positioning?.slice(0, 120) || "Texto de apoio com a tipografia de corpo escolhida para a interface."}</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button className="px-4 py-2 text-sm font-semibold" style={{ background: p, color: readableOn(p), borderRadius: r }}>Ação principal</button>
          <button className="px-4 py-2 text-sm font-semibold" style={{ background: "transparent", color: fg, borderRadius: r, boxShadow: `inset 0 0 0 1.5px ${p}` }}>Secundária</button>
          <span className="inline-flex items-center gap-1 px-3 py-1 text-xs font-semibold" style={{ background: a, color: readableOn(a), borderRadius: 999 }}><Star className="size-3" /> Destaque</span>
        </div>
        {!compact && (
          <div className="grid grid-cols-2 gap-3">
            {[0, 1].map((i) => (
              <div key={i} className="p-4" style={{ background: surface, color: fgSurface, borderRadius: r, boxShadow: identity.shadowStyle ? "0 12px 30px -16px rgba(0,0,0,0.5)" : undefined }}>
                <div className="mb-2 flex items-center justify-between">
                  <span style={{ fontFamily: head, fontWeight: 600 }}>{i ? "Indicador" : "Cartão"}</span>
                  <Heart className="size-4" style={{ color: i ? a : p }} />
                </div>
                <div className="h-1.5 overflow-hidden" style={{ background: `${fgSurface}22`, borderRadius: 99 }}>
                  <div className="h-full" style={{ width: i ? "72%" : "45%", background: i ? a : p, borderRadius: 99 }} />
                </div>
              </div>
            ))}
          </div>
        )}
        <div className="flex gap-1.5">
          {[...identity.primary, ...identity.secondary, ...identity.accent, ...identity.neutral].slice(0, 10).map((c, i) => (
            <span key={`${c.hex}-${i}`} title={`${c.name} ${c.hex}`} className="h-6 flex-1 ring-1 ring-black/10" style={{ background: c.hex, borderRadius: 6 }} />
          ))}
        </div>
      </div>
    </div>
  );
}

export function IdentityEditor({ value, onChange, disabled }: { value: Identity; onChange: (fn: (i: Identity) => void, summary: string) => void; disabled?: boolean }) {
  const [tab, setTab] = useState<"concept" | "colors" | "type" | "style" | "rules">("concept");
  const issues = useMemo(() => identityContrastIssues(value), [value]);
  const set = <K extends keyof Identity>(k: K, v: Identity[K], label: string) => onChange((i) => { i[k] = v; }, `Identidade: ${label}`);
  const text = (k: keyof Identity, label: string, rows = 2, hint?: string) => (
    <Field label={label} hint={hint}>
      <Textarea rows={rows} value={String(value[k] ?? "")} disabled={disabled} onChange={(e) => set(k, e.target.value as never, label)} />
    </Field>
  );
  const tabs = [["concept", "Conceito"], ["colors", "Cores"], ["type", "Tipografia"], ["style", "Estilo e componentes"], ["rules", "Regras"]] as const;
  return (
    <div>
      <div className="mb-4 flex flex-wrap gap-1">
        {tabs.map(([id, label]) => (
          <button key={id} onClick={() => setTab(id)} className={cx("rounded-xl px-3 py-1.5 text-sm transition", tab === id ? "bg-purple/30 text-white ring-1 ring-purple-bright/40" : "text-fg-2 hover:bg-white/5")}>{label}</button>
        ))}
      </div>
      <fieldset disabled={disabled} className="space-y-4">
        {tab === "concept" && (
          <>
            <Field label="Nome visual">
              <Input value={value.visualName} onChange={(e) => set("visualName", e.target.value, "nome visual")} />
            </Field>
            {text("concept", "Conceito", 3)}
            <Field label="Personalidade">
              <TagInput value={value.personality} onChange={(v) => set("personality", v, "personalidade")} suggestions={personalityOptions} />
            </Field>
            {text("positioning", "Posicionamento")}
            {text("audience", "Público-alvo")}
            {text("graphicStyle", "Estilo gráfico")}
            {text("artDirection", "Direção de arte", 3)}
          </>
        )}
        {tab === "colors" && (
          <>
            <ColorList label="Cores primárias" value={value.primary} onChange={(v) => set("primary", v, "cores primárias")} />
            <ColorList label="Cores secundárias" value={value.secondary} onChange={(v) => set("secondary", v, "cores secundárias")} />
            <ColorList label="Cores de destaque" value={value.accent} onChange={(v) => set("accent", v, "cores de destaque")} />
            <ColorList label="Neutras (a primeira é o fundo, a segunda a superfície)" value={value.neutral} onChange={(v) => set("neutral", v, "cores neutras")} />
            <ColorList label="Semânticas (sucesso, alerta, erro, informação)" value={value.semantic} onChange={(v) => set("semantic", v, "cores semânticas")} />
            {issues.length > 0 && (
              <div className="rounded-2xl bg-warn/10 p-4 text-sm ring-1 ring-warn/30">
                <div className="mb-1 flex items-center gap-2 font-semibold text-warn"><AlertTriangle className="size-4" /> Contraste a revisar (WCAG AA)</div>
                <ul className="list-disc space-y-0.5 pl-5 text-fg-2">{issues.map((x) => <li key={x}>{x}</li>)}</ul>
              </div>
            )}
          </>
        )}
        {tab === "type" && (
          <>
            <div className="grid gap-4 sm:grid-cols-3">
              <Field label="Títulos">
                <Select value={value.headingFont} onChange={(e) => set("headingFont", e.target.value, "fonte de títulos")} options={[...new Set([value.headingFont, ...fontOptions].filter(Boolean))].map((f) => ({ value: f, label: f }))} />
              </Field>
              <Field label="Texto">
                <Select value={value.bodyFont} onChange={(e) => set("bodyFont", e.target.value, "fonte de texto")} options={[...new Set([value.bodyFont, ...fontOptions].filter(Boolean))].map((f) => ({ value: f, label: f }))} />
              </Field>
              <Field label="Monoespaçada">
                <Input value={value.monoFont} onChange={(e) => set("monoFont", e.target.value, "fonte mono")} placeholder="JetBrains Mono" />
              </Field>
            </div>
            {text("typographyNotes", "Observações de tipografia", 3)}
          </>
        )}
        {tab === "style" && (
          <>
            <Field label={`Raio de borda: ${value.radius}px`}>
              <input type="range" min={0} max={40} value={value.radius} onChange={(e) => set("radius", Number(e.target.value), "raio")} className="w-full accent-[#fccf02]" />
            </Field>
            <div className="grid gap-4 md:grid-cols-2">
              {text("iconStyle", "Ícones")}
              {text("illustrationStyle", "Ilustrações")}
              {text("componentStyle", "Componentes")}
              {text("buttonStyle", "Botões")}
              {text("cardStyle", "Cartões")}
              {text("borderStyle", "Bordas")}
              {text("shadowStyle", "Sombras")}
              {text("gradients", "Gradientes")}
              {text("textures", "Texturas")}
              {text("decorativeElements", "Elementos decorativos")}
              {text("motionStyle", "Movimento e animação")}
              {text("backgroundStyle", "Fundos")}
            </div>
          </>
        )}
        {tab === "rules" && (
          <div className="grid gap-5 md:grid-cols-2">
            <Field label="Regras de logotipo"><ListEditor value={value.logoRules} onChange={(v) => set("logoRules", v, "regras de logotipo")} disabled={disabled} /></Field>
            <Field label="Elementos obrigatórios"><ListEditor value={value.mandatoryElements} onChange={(v) => set("mandatoryElements", v, "elementos obrigatórios")} disabled={disabled} /></Field>
            <Field label="Elementos proibidos"><ListEditor value={value.forbiddenElements} onChange={(v) => set("forbiddenElements", v, "elementos proibidos")} disabled={disabled} /></Field>
            <Field label="Exemplos de aplicação"><ListEditor value={value.applicationExamples} onChange={(v) => set("applicationExamples", v, "exemplos de aplicação")} disabled={disabled} /></Field>
            <Field label="Regras de consistência" className="md:col-span-2"><ListEditor value={value.consistencyRules} onChange={(v) => set("consistencyRules", v, "regras de consistência")} disabled={disabled} /></Field>
          </div>
        )}
      </fieldset>
    </div>
  );
}
