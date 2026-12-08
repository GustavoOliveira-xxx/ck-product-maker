import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Upload, Image as ImageIcon, Trash2, BadgeCheck, Library, Save, Crown, Wand2, Palette, Sparkles, Info, Star, Moon, Sun } from "lucide-react";
import type { AssetRecord, Character, IdentityMode } from "../../../shared/schema";
import { nextCode } from "../../../shared/ids";
import { identityContrastIssues } from "../../../shared/identity";
import { api, errorMessage, publicUrl } from "../../lib/api";
import { fmtBytes } from "../../lib/i18n";
import { useApp } from "../../lib/app-state";
import { Badge, Button, Card, EmptyState, Field, Input, Modal, Select, Tabs, TagInput, Toggle, cx } from "../../components/ui";
import { CollectionEditor } from "../../components/CollectionEditor";
import { ColorList, IdentityEditor, IdentityPreview, personalityOptions } from "../../components/identity/IdentityEditor";
import { useProject } from "../ProjectContext";
import { GenerateButton, PhaseHeader } from "../common";

const modes: Array<{ id: IdentityMode; title: string; text: string; icon: typeof Palette }> = [
  { id: "own", title: "Identidade própria", text: "Use logotipo, cores, fontes e referências do seu projeto.", icon: Palette },
  { id: "ck", title: "Identidade CK", text: "Aplica a identidade oficial do CK Group: roxo, dourado, Totem e estética premium.", icon: Crown },
  { id: "generated", title: "Gerar nova identidade", text: "Monta uma proposta a partir da personalidade, do público e do contexto do projeto.", icon: Wand2 },
];
const kindLabels: Record<string, string> = { logo: "Logotipo", reference: "Referência", character: "Personagem", mascot: "Mascote", inspiration: "Inspiração", other: "Outro" };

interface LibItem { id: string; name: string; description: string }

export default function IdentityStudio() {
  const { project, spec, update, readOnly, action, busy, flush } = useProject();
  const { toast } = useApp();
  const id = spec.identity;
  const [tab, setTab] = useState<"identity" | "assets" | "characters">("identity");
  const [assets, setAssets] = useState<AssetRecord[] | null>(null);
  const [uploadKind, setUploadKind] = useState("logo");
  const [uploading, setUploading] = useState(false);
  const [personality, setPersonality] = useState<string[]>(id.personality.length ? id.personality : []);
  const [dark, setDark] = useState<boolean | null>(null);
  const [library, setLibrary] = useState<LibItem[]>([]);
  const [applyOpen, setApplyOpen] = useState(false);
  const [applyId, setApplyId] = useState("ck");
  const [keepChars, setKeepChars] = useState(true);
  const [saveOpen, setSaveOpen] = useState(false);
  const [libName, setLibName] = useState("");
  const [savingLib, setSavingLib] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  const loadAssets = useCallback(() => api.get<{ assets: AssetRecord[] }>(`/api/assets?projectId=${project.id}`).then((r) => setAssets(r.assets)).catch((e) => toast(errorMessage(e), "error")), [project.id, toast]);
  useEffect(() => { loadAssets(); }, [loadAssets]);
  useEffect(() => { api.get<{ identities: LibItem[] }>("/api/identities").then((r) => setLibrary(r.identities)).catch(() => {}); }, [saveOpen]);

  const logo = useMemo(() => {
    const a = assets?.find((x) => id.logoAssetIds.includes(x.id));
    if (a) return a.url;
    return id.mode === "ck" ? publicUrl("brand/ck-logo.svg") : null;
  }, [assets, id.logoAssetIds, id.mode]);
  const contrast = useMemo(() => identityContrastIssues(id), [id]);
  const refAssets = (assets ?? []).filter((a) => a.kind !== "logo");
  const charRefOptions = refAssets.map((a) => ({ value: a.id, label: a.label || a.name }));

  const upload = async (files: FileList | null) => {
    if (!files?.length) return;
    setUploading(true);
    try {
      for (const f of Array.from(files)) {
        const r = await api.upload<{ asset: AssetRecord }>({ kind: uploadKind, projectId: project.id, label: f.name.replace(/\.[^.]+$/, "") }, f);
        update((d) => {
          if (r.asset.kind === "logo") { if (!d.identity.logoAssetIds.includes(r.asset.id)) d.identity.logoAssetIds.push(r.asset.id); }
          else if (!d.identity.referenceAssetIds.includes(r.asset.id)) d.identity.referenceAssetIds.push(r.asset.id);
        }, `Arquivo enviado: ${r.asset.name}`);
      }
      toast("Arquivo(s) enviado(s). Eles entram no pacote em identity/references/.");
      loadAssets();
    } catch (e) {
      toast(errorMessage(e), "error");
    } finally {
      setUploading(false);
      if (fileRef.current) fileRef.current.value = "";
    }
  };

  const removeAsset = async (a: AssetRecord) => {
    try {
      await api.del(`/api/assets/${a.id}`);
      update((d) => {
        d.identity.logoAssetIds = d.identity.logoAssetIds.filter((x) => x !== a.id);
        d.identity.referenceAssetIds = d.identity.referenceAssetIds.filter((x) => x !== a.id);
        for (const c of d.identity.characters) c.referenceAssetIds = c.referenceAssetIds.filter((x) => x !== a.id);
      }, `Arquivo removido: ${a.name}`);
      setAssets((list) => (list ?? []).filter((x) => x.id !== a.id));
    } catch (e) {
      toast(errorMessage(e), "error");
    }
  };

  const patchAsset = async (a: AssetRecord, patch: { label?: string; notes?: string }) => {
    setAssets((list) => (list ?? []).map((x) => (x.id === a.id ? { ...x, ...patch } : x)));
    try {
      await api.patch(`/api/assets/${a.id}`, patch);
    } catch (e) {
      toast(errorMessage(e), "error");
    }
  };

  const saveToLibrary = async () => {
    setSavingLib(true);
    try {
      await flush();
      await api.post("/api/identities", { name: libName.trim(), description: id.concept.slice(0, 900), projectId: project.id });
      toast("Identidade salva na biblioteca.");
      setSaveOpen(false);
    } catch (e) {
      toast(errorMessage(e), "error");
    } finally {
      setSavingLib(false);
    }
  };

  return (
    <div>
      <PhaseHeader title="Identidade visual" agent="brand_designer" description="Direção visual completa do produto: cores, tipografia, estilo, regras, logotipos, referências e personagens. O Product Maker não gera imagens; ele produz briefings e prompts para ferramentas especializadas." actions={
        <>
          <Button variant="outline" icon={<Library className="size-4" />} disabled={readOnly} onClick={() => setApplyOpen(true)}>Aplicar da biblioteca</Button>
          <Button variant="outline" icon={<Save className="size-4" />} disabled={!id.primary.length} onClick={() => { setLibName(id.visualName || project.name); setSaveOpen(true); }}>Salvar na biblioteca</Button>
          <Button variant={id.approved ? "subtle" : "gold"} disabled={readOnly || !id.primary.length} icon={<BadgeCheck className="size-4" />} onClick={() => update((d) => { d.identity.approved = !d.identity.approved; }, id.approved ? "Identidade desaprovada" : "Identidade aprovada")}>{id.approved ? "Aprovada (desaprovar)" : "Aprovar identidade"}</Button>
        </>
      } />
      <div className="mb-6 grid gap-3 md:grid-cols-3">
        {modes.map((m) => {
          const on = id.mode === m.id;
          return (
            <button key={m.id} disabled={readOnly || id.approved} onClick={async () => {
              if (m.id === "ck") { await action("identity/apply", { identityId: "ck", keepCharacters: true }); return; }
              update((d) => { d.identity.mode = m.id; }, `Modo de identidade: ${m.title}`);
            }} className={cx("glass group flex items-start gap-3 rounded-2xl p-4 text-left transition hover:ring-1 hover:ring-purple-bright/40 disabled:cursor-not-allowed disabled:opacity-60", on && "ring-1 ring-gold/50 shadow-[0_0_40px_-12px_rgba(252,207,2,0.5)]")}>
              <span className={cx("grid size-10 shrink-0 place-items-center rounded-xl", on ? "bg-gold/15 text-gold" : "bg-purple/20 text-lilac")}><m.icon className="size-5" /></span>
              <span>
                <span className="flex items-center gap-2 font-semibold text-white">{m.title}{on && <Badge tone="gold">ativo</Badge>}</span>
                <span className="mt-0.5 block text-xs text-fg-2">{m.text}</span>
              </span>
            </button>
          );
        })}
      </div>
      {id.mode === "generated" && !readOnly && (
        <Card className="mb-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="font-semibold text-white">Gerar proposta de identidade</h3>
            <GenerateButton label="Gerar identidade" path="generate/identity" disabled={id.approved} body={{ personality, dark, overwrite: true }} confirm="A proposta substitui cores, tipografia e direção visual atuais desta identidade. Personagens, logotipos e referências são mantidos. A versão anterior fica no histórico." />
          </div>
          <Field label="Personalidade da marca" hint="Escolha até 6. Sem escolha, o motor deduz pelo contexto do projeto.">
            <div className="flex flex-wrap gap-1.5">
              {personalityOptions.map((p) => {
                const sel = personality.includes(p);
                return <button key={p} type="button" onClick={() => setPersonality((cur) => (sel ? cur.filter((x) => x !== p) : cur.length >= 6 ? cur : [...cur, p]))} className={cx("rounded-full px-3 py-1.5 text-xs transition", sel ? "bg-gold/15 text-gold ring-1 ring-gold/40" : "text-fg-2 hairline hover:bg-white/5")}>{p}</button>;
              })}
            </div>
          </Field>
          <div className="flex flex-wrap gap-2">
            {[{ v: null, label: "Tema automático", icon: Sparkles }, { v: true, label: "Escuro", icon: Moon }, { v: false, label: "Claro", icon: Sun }].map((o) => (
              <button key={String(o.v)} onClick={() => setDark(o.v)} className={cx("inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs transition", dark === o.v ? "bg-purple/25 text-white ring-1 ring-purple-bright/40" : "text-fg-2 hairline hover:bg-white/5")}><o.icon className="size-3.5" /> {o.label}</button>
            ))}
          </div>
        </Card>
      )}
      {id.approved && <Card className="mb-6 flex items-center gap-2 border-ok/30 bg-ok/5 text-sm text-ok"><BadgeCheck className="size-4" /> Identidade aprovada. Alterações pedem um motivo e ficam registradas no histórico.</Card>}
      {contrast.length > 0 && (
        <Card className="mb-6 border-warn/30 bg-warn/5 text-sm text-warn">
          <div className="mb-1 font-semibold">Contraste insuficiente (WCAG AA)</div>
          <ul className="list-disc space-y-0.5 pl-5 text-xs">{contrast.map((c) => <li key={c}>{c}</li>)}</ul>
        </Card>
      )}
      <Tabs className="mb-5" value={tab} onChange={setTab} tabs={[{ id: "identity", label: "Identidade" }, { id: "assets", label: "Logos e referências", count: assets?.length }, { id: "characters", label: "Personagens e mascotes", count: id.characters.length }]} />
      {tab === "identity" && (
        <div className="grid gap-6 xl:grid-cols-[1fr_420px]">
          <Card><IdentityEditor value={id} disabled={readOnly} onChange={(fn, s) => update((d) => fn(d.identity), `Identidade: ${s}`)} /></Card>
          <div className="space-y-3 xl:sticky xl:top-20 xl:self-start">
            <div className="text-xs uppercase tracking-[0.2em] text-fg-3">Pré-visualização ao vivo</div>
            <IdentityPreview identity={id} logoUrl={logo} />
          </div>
        </div>
      )}
      {tab === "assets" && (
        <div className="space-y-4">
          {!readOnly && (
            <Card className="flex flex-wrap items-end gap-3">
              <Field label="Tipo do arquivo"><Select value={uploadKind} onChange={(e) => setUploadKind(e.target.value)} options={Object.entries(kindLabels).map(([value, label]) => ({ value, label }))} /></Field>
              <input ref={fileRef} type="file" multiple accept="image/png,image/jpeg,image/webp,image/svg+xml,image/gif,application/pdf" className="hidden" onChange={(e) => upload(e.target.files)} />
              <Button variant="gold" loading={uploading} icon={<Upload className="size-4" />} onClick={() => fileRef.current?.click()}>Enviar arquivos</Button>
              <p className="flex flex-1 items-start gap-1.5 text-xs text-fg-3"><Info className="mt-0.5 size-3.5 shrink-0" /> PNG, JPG, WEBP, SVG, GIF ou PDF. O tipo real é verificado pelo conteúdo do arquivo. SVG com scripts é recusado.</p>
            </Card>
          )}
          {!assets ? null : !assets.length ? (
            <EmptyState icon={<ImageIcon className="size-8 text-lilac" />} title="Nenhum arquivo" description="Envie logotipos, referências visuais e imagens de personagens. Eles serão incluídos no pacote para orientar ferramentas de design e imagem." />
          ) : (
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4">
              {assets.map((a) => {
                const isLogo = id.logoAssetIds.includes(a.id);
                return (
                  <Card key={a.id} className="flex flex-col gap-3 p-3">
                    <div className="grid aspect-video place-items-center overflow-hidden rounded-xl bg-[repeating-conic-gradient(#ffffff0d_0%_25%,transparent_0%_50%)] bg-[length:16px_16px]">
                      {a.mimeType.startsWith("image/") ? <img src={a.url} alt={a.label || a.name} className="max-h-full max-w-full object-contain" loading="lazy" /> : <span className="text-xs text-fg-3">{a.mimeType}</span>}
                    </div>
                    <div className="flex items-center gap-2">
                      <Badge>{kindLabels[a.kind] ?? a.kind}</Badge>
                      {isLogo && <Badge tone="gold"><Star className="size-2.5" /> logo principal</Badge>}
                      <span className="ml-auto text-[11px] text-fg-3">{fmtBytes(a.size)}</span>
                    </div>
                    <fieldset disabled={readOnly} className="space-y-2">
                      <Input className="py-1.5 text-sm" value={a.label} placeholder="Rótulo" aria-label="Rótulo" onChange={(e) => setAssets((l) => (l ?? []).map((x) => (x.id === a.id ? { ...x, label: e.target.value } : x)))} onBlur={(e) => patchAsset(a, { label: e.target.value })} />
                      <Input className="py-1.5 text-xs" value={a.notes} placeholder="Como usar esta referência" aria-label="Notas" onChange={(e) => setAssets((l) => (l ?? []).map((x) => (x.id === a.id ? { ...x, notes: e.target.value } : x)))} onBlur={(e) => patchAsset(a, { notes: e.target.value })} />
                    </fieldset>
                    {!readOnly && (
                      <div className="flex justify-between gap-2">
                        {a.kind === "logo" && a.mimeType.startsWith("image/") ? <Button size="sm" variant="subtle" onClick={() => update((d) => { d.identity.logoAssetIds = [a.id, ...d.identity.logoAssetIds.filter((x) => x !== a.id)]; }, "Logo principal")}>Definir como principal</Button> : <span />}
                        <Button size="sm" variant="ghost" aria-label="Remover arquivo" icon={<Trash2 className="size-3.5" />} onClick={() => removeAsset(a)} />
                      </div>
                    )}
                  </Card>
                );
              })}
            </div>
          )}
        </div>
      )}
      {tab === "characters" && (
        <div className="space-y-4">
          <Card className="flex items-start gap-2 text-xs text-fg-2"><Info className="mt-0.5 size-4 shrink-0 text-lilac" /> Fichas técnicas servem para manter a consistência do personagem em ferramentas externas de imagem. Envie imagens de referência na aba "Logos e referências" e vincule aqui.</Card>
          <CollectionEditor<Character>
            items={id.characters}
            noun="personagem"
            statusless
            disabled={readOnly}
            mutate={(fn, s) => update((d) => fn(d.identity.characters), s)}
            create={() => ({ id: nextCode("CHR", id.characters.map((c) => c.id), 2), name: "Novo personagem", kind: "character", role: "", description: "", personality: [], traits: [], expressions: [], poses: [], outfits: [], accessories: [], artStyle: "", colors: [], proportions: "", silhouette: "", allowedUses: [], forbiddenUses: [], usageAreas: [], referenceAssetIds: [], consistencyRules: [] })}
            title={(c) => c.name}
            subtitle={(c) => `${c.kind === "mascot" ? "Mascote" : "Personagem"} · ${c.referenceAssetIds.length} referência(s)`}
            emptyTitle="Nenhum personagem ou mascote"
            fields={[
              { key: "name", label: "Nome", type: "text" },
              { key: "kind", label: "Tipo", type: "select", options: [{ value: "character", label: "Personagem" }, { value: "mascot", label: "Mascote" }] },
              { key: "role", label: "Papel no produto", type: "textarea" },
              { key: "description", label: "Descrição", type: "textarea", rows: 3 },
              { key: "personality", label: "Personalidade", type: "custom", full: true, render: (c, set) => <Field label="Personalidade"><TagInput value={c.personality} suggestions={personalityOptions} onChange={(v) => set((x) => { x.personality = v; }, `Personalidade de ${c.id}`)} /></Field> },
              { key: "artStyle", label: "Estilo artístico", type: "textarea" },
              { key: "proportions", label: "Proporções", type: "text" },
              { key: "silhouette", label: "Silhueta", type: "text" },
              { key: "colors", label: "Cores", type: "custom", full: true, render: (c, set) => <ColorList label="Paleta do personagem" value={c.colors} onChange={(v) => set((x) => { x.colors = v; }, `Cores de ${c.id}`)} /> },
              { key: "traits", label: "Características físicas", type: "list" },
              { key: "expressions", label: "Expressões", type: "list" },
              { key: "poses", label: "Poses", type: "list" },
              { key: "outfits", label: "Roupas", type: "list" },
              { key: "accessories", label: "Acessórios", type: "list" },
              { key: "usageAreas", label: "Onde aparece", type: "list" },
              { key: "allowedUses", label: "Usos permitidos", type: "list" },
              { key: "forbiddenUses", label: "Usos proibidos", type: "list" },
              { key: "consistencyRules", label: "Regras de consistência", type: "list" },
              { key: "referenceAssetIds", label: "Imagens de referência", type: "refs", options: charRefOptions },
              {
                key: "complete", label: "Completar", type: "custom", full: true, render: (c) => (
                  <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-purple/10 p-3 ring-1 ring-purple-bright/20">
                    <span className="text-xs text-fg-2">Completa a ficha técnica com base no projeto, na identidade e nas notas das referências vinculadas. Campos preenchidos por você são mantidos.</span>
                    <GenerateButton label="Completar ficha" variant="primary" path="generate/character" body={{ characterId: c.id, referenceNotes: (assets ?? []).filter((a) => c.referenceAssetIds.includes(a.id)).map((a) => `${a.label || a.name}: ${a.notes}`.trim()) }} />
                  </div>
                ),
              },
            ]}
          />
        </div>
      )}
      <Modal open={applyOpen} onClose={() => setApplyOpen(false)} title="Aplicar identidade da biblioteca" footer={<><Button variant="ghost" onClick={() => setApplyOpen(false)}>Cancelar</Button><Button variant="gold" loading={busy === "identity/apply"} onClick={async () => { const r = await action("identity/apply", { identityId: applyId, keepCharacters: keepChars }); if (r) { setApplyOpen(false); toast("Identidade aplicada. Revise e aprove quando estiver pronta."); } }}>Aplicar</Button></>}>
        <div className="space-y-4">
          <p className="text-sm text-fg-2">A identidade atual é substituída e fica salva no histórico de versões.</p>
          <Field label="Identidade"><Select value={applyId} onChange={(e) => setApplyId(e.target.value)} options={[{ value: "ck", label: "CK Group (oficial)" }, ...library.map((l) => ({ value: l.id, label: l.name }))]} /></Field>
          <Toggle checked={keepChars} onChange={setKeepChars} label="Manter personagens atuais" description="Personagens da identidade escolhida são somados aos existentes." />
        </div>
      </Modal>
      <Modal open={saveOpen} onClose={() => setSaveOpen(false)} title="Salvar na biblioteca" size="sm" footer={<><Button variant="ghost" onClick={() => setSaveOpen(false)}>Cancelar</Button><Button variant="gold" loading={savingLib} disabled={libName.trim().length < 2} onClick={saveToLibrary}>Salvar</Button></>}>
        <Field label="Nome na biblioteca"><Input value={libName} onChange={(e) => setLibName(e.target.value)} /></Field>
      </Modal>
    </div>
  );
}
