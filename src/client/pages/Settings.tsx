import { useCallback, useEffect, useRef, useState } from "react";
import { User as UserIcon, Sparkles, Palette, Crown, Package, Users, Plus, Trash2, Star, PlugZap, CheckCircle2, XCircle, Upload, PlayCircle, RotateCcw, KeyRound } from "lucide-react";
import { api, errorMessage } from "../lib/api";
import { useApp } from "../lib/app-state";
import { fmtDateTime, timeAgo } from "../lib/i18n";
import type { LogoVariant, Settings as SettingsT } from "../lib/types";
import { deliveryTargets } from "../../shared/delivery";
import { agentRoles } from "../../shared/methodology";
import { Badge, Button, Card, EmptyState, Field, Input, Modal, SectionHeader, Select, Spinner, Toggle, cx } from "../components/ui";
import { playOfficialVinheta } from "../components/brand/Vinheta";
import { Page } from "../layout/AppShell";

type Tab = "profile" | "ai" | "appearance" | "brand" | "export" | "users";

interface ProviderView {
  id: string;
  provider: string;
  label: string;
  model: string;
  baseUrl: string;
  isDefault: boolean;
  status: string;
  lastError: string;
  lastTestedAt: string | null;
  keyPreview: string;
  hasKey: boolean;
  origin: "user" | "env";
}

interface Catalog {
  providers: Array<{ id: string; label: string; defaultModel: string; suggestedModels: string[]; keyHint: string; docs: string }>;
}

function ProfileTab() {
  const { user, setUser, toast } = useApp();
  const [name, setName] = useState(user?.name ?? "");
  const [pw, setPw] = useState({ current: "", next: "" });
  const [busy, setBusy] = useState("");
  return (
    <div className="grid gap-6 lg:grid-cols-2">
      <Card className="space-y-4">
        <h2 className="text-lg font-semibold">Perfil</h2>
        <Field label="Nome"><Input value={name} onChange={(e) => setName(e.target.value)} /></Field>
        <Field label="E-mail"><Input value={user?.email ?? ""} disabled /></Field>
        <Button variant="primary" loading={busy === "profile"} disabled={name.trim().length < 2 || name === user?.name} onClick={async () => {
          setBusy("profile");
          try {
            const r = await api.put<{ user: typeof user }>("/api/auth/profile", { name: name.trim() });
            setUser(r.user);
            toast("Perfil atualizado.");
          } catch (e) {
            toast(errorMessage(e), "error");
          } finally {
            setBusy("");
          }
        }}>Salvar perfil</Button>
      </Card>
      <Card className="space-y-4">
        <h2 className="flex items-center gap-2 text-lg font-semibold"><KeyRound className="size-4 text-gold" /> Alterar senha</h2>
        <Field label="Senha atual"><Input type="password" autoComplete="current-password" value={pw.current} onChange={(e) => setPw({ ...pw, current: e.target.value })} /></Field>
        <Field label="Nova senha" hint="Mínimo de 8 caracteres. Outras sessões serão encerradas."><Input type="password" autoComplete="new-password" value={pw.next} onChange={(e) => setPw({ ...pw, next: e.target.value })} /></Field>
        <Button variant="primary" loading={busy === "pw"} disabled={!pw.current || pw.next.length < 8} onClick={async () => {
          setBusy("pw");
          try {
            await api.post("/api/auth/password", pw);
            setPw({ current: "", next: "" });
            toast("Senha alterada.");
          } catch (e) {
            toast(errorMessage(e), "error");
          } finally {
            setBusy("");
          }
        }}>Alterar senha</Button>
      </Card>
    </div>
  );
}

function AiTab() {
  const { toast } = useApp();
  const [catalog, setCatalog] = useState<Catalog | null>(null);
  const [data, setData] = useState<{ providers: ProviderView[]; env: ProviderView[]; preferences: { enabled: boolean; discovery: boolean; generation: boolean; allowLocalFallback: boolean } } | null>(null);
  const [logs, setLogs] = useState<Array<{ id: string; agent: string; provider: string; model: string; ok: boolean; error: string; durationMs: number; createdAt: string }>>([]);
  const [form, setForm] = useState<{ id?: string; provider: string; label: string; model: string; apiKey: string; baseUrl: string; isDefault: boolean } | null>(null);
  const [testing, setTesting] = useState<string | null>(null);
  const [models, setModels] = useState<string[]>([]);
  const [saving, setSaving] = useState(false);

  const load = useCallback(() => {
    api.get<typeof data>("/api/ai/providers").then(setData).catch((e) => toast(errorMessage(e), "error"));
    api.get<{ logs: typeof logs }>("/api/ai/logs?limit=30").then((r) => setLogs(r.logs)).catch(() => {});
  }, [toast]);
  useEffect(() => {
    api.get<Catalog>("/api/ai/catalog").then(setCatalog).catch(() => {});
    load();
  }, [load]);

  const test = async (id: string) => {
    setTesting(id);
    try {
      const r = await api.post<{ ok: boolean; reply?: string; error?: string; models?: string[] }>(`/api/ai/providers/${encodeURIComponent(id)}/test`);
      if (r.ok) toast(`Conexão funcionando. Resposta do modelo: "${r.reply}"`);
      else toast(r.error ?? "Falha no teste.", "error");
      load();
    } catch (e) {
      toast(errorMessage(e), "error");
    } finally {
      setTesting(null);
    }
  };

  const savePrefs = async (patch: Partial<NonNullable<typeof data>["preferences"]>) => {
    if (!data) return;
    const next = { ...data.preferences, ...patch };
    setData({ ...data, preferences: next });
    try {
      await api.put("/api/ai/preferences", next);
    } catch (e) {
      toast(errorMessage(e), "error");
    }
  };

  if (!data || !catalog) return <Spinner className="size-6" />;
  const cat = (id: string) => catalog.providers.find((p) => p.id === id);
  const all = [...data.providers, ...data.env];

  return (
    <div className="space-y-6">
      <Card>
        <div className="mb-2 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-semibold">Provedores de IA</h2>
            <p className="text-sm text-fg-2">As chaves ficam criptografadas no servidor (AES-256-GCM) e nunca são enviadas ao navegador. O Product Maker funciona por completo sem IA, usando o motor local.</p>
          </div>
          <Button variant="gold" icon={<Plus className="size-4" />} onClick={() => { setModels([]); setForm({ provider: "anthropic", label: "", model: cat("anthropic")?.defaultModel ?? "", apiKey: "", baseUrl: "", isDefault: data.providers.length === 0 }); }}>Adicionar provedor</Button>
        </div>
        {!all.length ? (
          <EmptyState icon={<Sparkles className="size-6" />} title="Nenhum provedor configurado" description="Adicione Anthropic, OpenAI, Gemini ou OpenRouter. Enquanto isso, descoberta e geração usam o motor local." />
        ) : (
          <ul className="mt-4 space-y-2">
            {all.map((p) => (
              <li key={p.id} className="flex flex-wrap items-center gap-3 rounded-2xl bg-white/3 p-3 hairline">
                <div className="flex size-10 items-center justify-center rounded-xl bg-purple/20 text-lilac ring-1 ring-purple/30"><PlugZap className="size-5" /></div>
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2 font-medium text-white">
                    {p.label}
                    {p.isDefault && <Badge tone="gold"><Star className="size-3" /> Padrão</Badge>}
                    {p.origin === "env" && <Badge tone="info">Variável de ambiente</Badge>}
                    {p.status === "ok" && <Badge tone="approved"><CheckCircle2 className="size-3" /> Testado</Badge>}
                    {p.status === "error" && <Badge tone="critical"><XCircle className="size-3" /> Erro</Badge>}
                  </div>
                  <div className="text-xs text-fg-3">{cat(p.provider)?.label} · modelo <span className="font-mono">{p.model}</span> · chave {p.keyPreview || "ausente"}{p.lastTestedAt ? ` · testado ${timeAgo(p.lastTestedAt)}` : ""}</div>
                  {p.lastError && <div className="mt-1 text-xs text-danger">{p.lastError}</div>}
                </div>
                <div className="flex flex-wrap gap-1.5">
                  <Button size="sm" variant="subtle" loading={testing === p.id} onClick={() => test(p.id)}>Testar</Button>
                  {p.origin === "user" && (
                    <>
                      {!p.isDefault && <Button size="sm" variant="subtle" onClick={async () => { await api.post(`/api/ai/providers/${p.id}/default`).catch((e) => toast(errorMessage(e), "error")); load(); }}>Tornar padrão</Button>}
                      <Button size="sm" variant="subtle" onClick={() => { setModels([]); setForm({ id: p.id, provider: p.provider, label: p.label, model: p.model, apiKey: "", baseUrl: p.baseUrl, isDefault: p.isDefault }); }}>Editar</Button>
                      <Button size="sm" variant="danger" icon={<Trash2 className="size-3.5" />} aria-label="Remover provedor" onClick={async () => { await api.del(`/api/ai/providers/${p.id}`).catch((e) => toast(errorMessage(e), "error")); toast("Provedor removido."); load(); }} />
                    </>
                  )}
                </div>
              </li>
            ))}
          </ul>
        )}
      </Card>
      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <h2 className="mb-2 text-lg font-semibold">Uso da IA</h2>
          <Toggle label="Usar IA quando disponível" description="Desligado, tudo roda no motor local determinístico." checked={data.preferences.enabled} onChange={(v) => savePrefs({ enabled: v })} />
          <Toggle label="IA na descoberta" description="Perguntas contextuais, inferências e sugestões pelo Product Analyst." checked={data.preferences.discovery} onChange={(v) => savePrefs({ discovery: v })} disabled={!data.preferences.enabled} />
          <Toggle label="IA na geração de artefatos" description="Arquitetura, modelagem, UX, fluxos, critérios, identidade e auditoria." checked={data.preferences.generation} onChange={(v) => savePrefs({ generation: v })} disabled={!data.preferences.enabled} />
          <Toggle label="Recorrer ao motor local em caso de falha" description="Se o provedor falhar, o motor local conclui a etapa e você é avisado." checked={data.preferences.allowLocalFallback} onChange={(v) => savePrefs({ allowLocalFallback: v })} />
        </Card>
        <Card>
          <h2 className="mb-3 text-lg font-semibold">Agentes especializados</h2>
          <ul className="space-y-2 text-sm">
            {Object.entries(agentRoles).map(([id, r]) => (
              <li key={id} className="flex items-start justify-between gap-3">
                <span className="font-medium text-white">{r.title}</span>
                <span className="text-right text-xs text-fg-3">{r.focus.join(" · ")}</span>
              </li>
            ))}
          </ul>
          <p className="mt-3 text-xs text-fg-3">Cada agente recebe instruções próprias e somente o contexto necessário para a tarefa.</p>
        </Card>
      </div>
      <Card>
        <h2 className="mb-3 text-lg font-semibold">Registro de chamadas</h2>
        {!logs.length ? <p className="text-sm text-fg-3">Nenhuma chamada registrada.</p> : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="text-xs uppercase tracking-wider text-fg-3">
                <tr><th className="py-2 pr-3">Quando</th><th className="pr-3">Agente</th><th className="pr-3">Modelo</th><th className="pr-3">Duração</th><th>Resultado</th></tr>
              </thead>
              <tbody className="divide-y divide-white/6">
                {logs.map((l) => (
                  <tr key={l.id}>
                    <td className="py-2 pr-3 text-fg-2">{fmtDateTime(l.createdAt)}</td>
                    <td className="pr-3">{agentRoles[l.agent as keyof typeof agentRoles]?.title ?? l.agent}</td>
                    <td className="pr-3 font-mono text-xs">{l.model}</td>
                    <td className="pr-3 tabular-nums text-fg-2">{(l.durationMs / 1000).toFixed(1)} s</td>
                    <td>{l.ok ? <Badge tone="approved">Sucesso</Badge> : <span className="text-xs text-danger">{l.error}</span>}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
      <Modal open={!!form} onClose={() => setForm(null)} title={form?.id ? "Editar provedor" : "Adicionar provedor"} footer={<><Button variant="ghost" onClick={() => setForm(null)}>Cancelar</Button><Button variant="gold" loading={saving} disabled={!form || !form.model || (!form.id && form.apiKey.length < 8)} onClick={async () => {
        if (!form) return;
        setSaving(true);
        try {
          if (form.id) await api.patch(`/api/ai/providers/${form.id}`, { label: form.label, model: form.model, baseUrl: form.baseUrl, ...(form.apiKey ? { apiKey: form.apiKey } : {}) });
          else await api.post("/api/ai/providers", form);
          toast("Provedor salvo. Use “Testar” para validar a conexão.");
          setForm(null);
          load();
        } catch (e) {
          toast(errorMessage(e), "error");
        } finally {
          setSaving(false);
        }
      }}>Salvar</Button></>}>
        {form && (
          <div className="space-y-4">
            <Field label="Provedor">
              <Select value={form.provider} disabled={!!form.id} onChange={(e) => setForm({ ...form, provider: e.target.value, model: cat(e.target.value)?.defaultModel ?? "" })} options={catalog.providers.map((p) => ({ value: p.id, label: p.label }))} />
            </Field>
            <Field label="Nome de exibição"><Input value={form.label} onChange={(e) => setForm({ ...form, label: e.target.value })} placeholder={cat(form.provider)?.label} /></Field>
            <Field label={form.id ? "Nova chave de API (deixe em branco para manter)" : "Chave de API"} required={!form.id} hint={`Formato esperado: ${cat(form.provider)?.keyHint}. Obtenha em ${cat(form.provider)?.docs}`}>
              <Input type="password" autoComplete="off" value={form.apiKey} onChange={(e) => setForm({ ...form, apiKey: e.target.value })} />
            </Field>
            <Field label="Modelo" required hint={form.provider === "openai" ? "Informe o identificador do modelo da sua conta OpenAI." : undefined}>
              <Input value={form.model} onChange={(e) => setForm({ ...form, model: e.target.value })} list="model-suggestions" />
              <datalist id="model-suggestions">{[...new Set([...(cat(form.provider)?.suggestedModels ?? []), ...models])].map((m) => <option key={m} value={m} />)}</datalist>
            </Field>
            {form.id && <Button size="sm" variant="subtle" onClick={async () => { try { const r = await api.get<{ models: string[] }>(`/api/ai/providers/${form.id}/models`); setModels(r.models); toast(`${r.models.length} modelos disponíveis na sua conta.`, "info"); } catch (e) { toast(errorMessage(e), "error"); } }}>Listar modelos da conta</Button>}
            <Field label="URL base (opcional)" hint="Para gateways compatíveis. Use HTTPS."><Input value={form.baseUrl} onChange={(e) => setForm({ ...form, baseUrl: e.target.value })} placeholder="https://..." /></Field>
            {!form.id && <Toggle label="Definir como padrão" checked={form.isDefault} onChange={(v) => setForm({ ...form, isDefault: v })} />}
          </div>
        )}
      </Modal>
    </div>
  );
}

function AppearanceTab() {
  const { settings, saveSettings, toast } = useApp();
  const ui = settings.ui;
  const set = (patch: Partial<SettingsT["ui"]>) => saveSettings({ ui: { ...ui, ...patch } }).catch((e) => toast(errorMessage(e), "error"));
  const opt = <T extends string>(value: T, options: Array<[T, string, string]>, onPick: (v: T) => void) => (
    <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
      {options.map(([v, label, desc]) => (
        <button key={v} onClick={() => onPick(v)} className={cx("rounded-2xl p-3 text-left hairline transition", value === v ? "bg-gold/10 ring-1 ring-gold" : "hover:bg-white/5")}>
          <div className="text-sm font-medium text-white">{label}</div>
          <div className="text-xs text-fg-3">{desc}</div>
        </button>
      ))}
    </div>
  );
  return (
    <div className="space-y-6">
      <Card className="space-y-3">
        <h2 className="text-lg font-semibold">Animações</h2>
        {opt(ui.motion, [["full", "Completas", "Transições, 3D e fundos animados"], ["reduced", "Reduzidas", "Sem movimentos contínuos"], ["off", "Desligadas", "Interface estática"]], (v) => set({ motion: v }))}
        <p className="text-xs text-fg-3">A preferência “reduzir movimento” do seu sistema operacional é sempre respeitada.</p>
      </Card>
      <Card className="space-y-3">
        <h2 className="text-lg font-semibold">Fundo</h2>
        {opt(ui.background, [["aurora", "Aurora", "Clarões roxos e dourados em movimento"], ["particles", "Constelação", "Partículas conectadas que reagem ao ponteiro"], ["grid", "Piso em perspectiva", "Grade 3D da identidade CK"], ["minimal", "Mínimo", "Gradiente estático, mais leve"]], (v) => set({ background: v }))}
      </Card>
      <Card>
        <Toggle label="Elementos 3D" description="Emblema CK em 3D e órbita das fases. Carregados sob demanda." checked={ui.three} onChange={(v) => set({ three: v })} />
        <Toggle label="Modo compacto" description="Reduz espaçamentos nas listas e editores." checked={ui.density === "compact"} onChange={(v) => set({ density: v ? "compact" : "comfortable" })} />
      </Card>
    </div>
  );
}

const logoVariants: Array<[LogoVariant, string, string]> = [["principal", "Principal", "Versão completa, usada na tela de acesso e materiais"], ["symbol", "Símbolo", "Usada na barra lateral e no favicon da interface"], ["mono", "Monocromática", "Aplicações em uma cor"], ["light", "Clara", "Para fundos escuros"], ["dark", "Escura", "Para fundos claros"], ["transparent", "Fundo transparente", "PNG ou SVG sem fundo"]];

function BrandTab() {
  const { settings, saveSettings, brand, refreshBrand, toast } = useApp();
  const [uploading, setUploading] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const target = useRef<string>("");
  const v = settings.vinheta;

  const pick = (key: string) => {
    target.current = key;
    fileRef.current?.click();
  };
  const onFile = async (f: File | undefined) => {
    if (!f) return;
    const key = target.current;
    setUploading(key);
    try {
      const kind = key === "vinheta" ? "brand-vinheta" : `brand-${key}`;
      const r = await api.upload<{ asset: { id: string } }>({ kind, label: key === "vinheta" ? "Vinheta CK" : `Logo CK (${key})` }, f);
      if (key === "vinheta") await saveSettings({ brand: { ...settings.brand, vinhetaAssetId: r.asset.id }, vinheta: { ...v, source: "custom" } });
      else await saveSettings({ brand: { ...settings.brand, logos: { ...settings.brand.logos, [key]: r.asset.id } } });
      await refreshBrand();
      toast("Arquivo importado.");
    } catch (e) {
      toast(errorMessage(e), "error");
    } finally {
      setUploading(null);
      if (fileRef.current) fileRef.current.value = "";
    }
  };
  const reset = async (key: string) => {
    if (key === "vinheta") await saveSettings({ brand: { ...settings.brand, vinhetaAssetId: null }, vinheta: { ...v, source: "official" } });
    else await saveSettings({ brand: { ...settings.brand, logos: { ...settings.brand.logos, [key]: null } } });
    await refreshBrand();
    toast("Restaurado para o arquivo oficial.");
  };
  const setV = (patch: Partial<SettingsT["vinheta"]>) => saveSettings({ vinheta: { ...v, ...patch } }).catch((e) => toast(errorMessage(e), "error"));
  const official: Partial<Record<LogoVariant, string>> = { principal: "/brand/logo-ck-origem.webp", symbol: "/brand/ck-logo.svg", transparent: "/brand/logo-ck-origem.webp", dark: "/brand/ck-logo.svg" };

  return (
    <div className="space-y-6">
      <input ref={fileRef} type="file" hidden accept={target.current === "vinheta" ? "video/mp4,video/webm,image/png,image/webp,image/gif,image/jpeg" : "image/png,image/svg+xml,image/webp,image/jpeg"} onChange={(e) => onFile(e.target.files?.[0])} />
      <Card>
        <h2 className="text-lg font-semibold">Logotipos da CK</h2>
        <p className="mb-4 text-sm text-fg-2">As versões principal e símbolo usam os arquivos oficiais do repositório de marca da CK. As variações monocromática, clara e escura não existem nos materiais oficiais disponíveis e não foram criadas: importe os arquivos oficiais quando estiverem prontos.</p>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {logoVariants.map(([key, label, desc]) => {
            const custom = brand?.logos?.[key];
            const src = custom?.url ?? official[key];
            return (
              <div key={key} className="rounded-2xl bg-white/3 p-4 hairline">
                <div className="mb-3 flex h-24 items-center justify-center rounded-xl bg-[repeating-conic-gradient(rgba(255,255,255,0.05)_0%_25%,transparent_0%_50%)] bg-[length:16px_16px]">
                  {src ? <img src={src} alt={label} className="max-h-20 max-w-[80%] object-contain" /> : <span className="text-xs text-fg-3">Aguardando arquivo oficial</span>}
                </div>
                <div className="flex items-center gap-2 text-sm font-medium text-white">{label} {custom ? <Badge tone="info">Importado</Badge> : src ? <Badge tone="gold">Oficial</Badge> : null}</div>
                <div className="mb-3 text-xs text-fg-3">{desc}</div>
                <div className="flex gap-1.5">
                  <Button size="sm" variant="subtle" loading={uploading === key} icon={<Upload className="size-3.5" />} onClick={() => pick(key)}>Importar</Button>
                  {custom && <Button size="sm" variant="ghost" icon={<RotateCcw className="size-3.5" />} onClick={() => reset(key)}>Oficial</Button>}
                </div>
              </div>
            );
          })}
        </div>
      </Card>
      <Card className="space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="text-lg font-semibold">Vinheta de abertura</h2>
            <p className="text-sm text-fg-2">Por padrão é usada a vinheta oficial da CK (Aurora), do repositório de marca. Você pode importar outra versão em vídeo ou imagem.</p>
          </div>
          <div className="flex gap-2">
            <Button size="sm" variant="subtle" icon={<PlayCircle className="size-4" />} onClick={() => (v.source === "official" || brand?.vinheta.source !== "custom" ? playOfficialVinheta(v.durationMs).catch(() => toast("Não foi possível carregar a vinheta.", "error")) : window.open(brand.vinheta.url, "_blank"))}>Pré-visualizar</Button>
            <Button size="sm" variant="subtle" loading={uploading === "vinheta"} icon={<Upload className="size-4" />} onClick={() => pick("vinheta")}>Importar vinheta</Button>
            {settings.brand.vinhetaAssetId && <Button size="sm" variant="ghost" icon={<RotateCcw className="size-4" />} onClick={() => reset("vinheta")}>Usar oficial</Button>}
          </div>
        </div>
        <Toggle label="Exibir vinheta" checked={v.enabled} onChange={(x) => setV({ enabled: x })} />
        <div className="grid gap-4 sm:grid-cols-3">
          <Field label="Origem">
            <Select value={v.source} onChange={(e) => setV({ source: e.target.value as "official" | "custom" })} options={[{ value: "official", label: "Oficial CK (Aurora)" }, ...(settings.brand.vinhetaAssetId ? [{ value: "custom", label: "Arquivo importado" }] : [])]} />
          </Field>
          <Field label="Frequência">
            <Select value={v.frequency} onChange={(e) => setV({ frequency: e.target.value as SettingsT["vinheta"]["frequency"] })} options={[{ value: "session", label: "Uma vez por sessão" }, { value: "daily", label: "Uma vez por dia" }, { value: "always", label: "Sempre ao abrir" }, { value: "never", label: "Nunca" }]} />
          </Field>
          <Field label={`Duração máxima: ${(v.durationMs / 1000).toFixed(1)} s`} hint="Abaixo de 3 s usa a versão curta da vinheta oficial.">
            <input type="range" min={1500} max={12000} step={500} value={v.durationMs} onChange={(e) => setV({ durationMs: Number(e.target.value) })} className="mt-3 w-full accent-[#fccf02]" />
          </Field>
        </div>
        {v.source === "custom" && <Toggle label="Som do vídeo" description="Navegadores podem bloquear som automático." checked={v.sound} onChange={(x) => setV({ sound: x })} />}
      </Card>
    </div>
  );
}

function ExportTab() {
  const { settings, saveSettings, toast } = useApp();
  const e = settings.export;
  const set = (patch: Partial<SettingsT["export"]>) => saveSettings({ export: { ...e, ...patch } }).then(() => toast("Preferências de exportação salvas.")).catch((x) => toast(errorMessage(x), "error"));
  return (
    <Card className="space-y-4">
      <h2 className="text-lg font-semibold">Padrões de exportação</h2>
      <p className="text-sm text-fg-2">Aplicados a novos projetos. Cada projeto pode ajustar os seus na seção Entrega para IA.</p>
      <Toggle label="Incluir imagens de referência no ZIP" description="Logos, personagens e referências enviados vão para identity/references/." checked={e.includeReferences} onChange={(v) => set({ includeReferences: v })} />
      <div>
        <div className="mb-2 text-xs font-medium uppercase tracking-[0.08em] text-fg-2">Prompts incluídos</div>
        <div className="flex flex-wrap gap-2">
          {deliveryTargets.map((d) => {
            const on = e.targets.includes(d.id);
            return <button key={d.id} onClick={() => set({ targets: on ? e.targets.filter((x) => x !== d.id) : [...e.targets, d.id] })} className={cx("rounded-full px-3 py-1.5 text-sm hairline transition", on ? "bg-gold/10 text-gold ring-1 ring-gold/50" : "text-fg-2 hover:bg-white/5")}>{d.label}</button>;
          })}
        </div>
      </div>
    </Card>
  );
}

function UsersTab() {
  const { toast, user } = useApp();
  const [users, setUsers] = useState<Array<{ id: string; name: string; email: string; role: string; createdAt: string; lastLoginAt: string | null }> | null>(null);
  const [form, setForm] = useState({ name: "", email: "", password: "", role: "member" });
  const load = useCallback(() => api.get<{ users: NonNullable<typeof users> }>("/api/users").then((r) => setUsers(r.users)).catch((e) => toast(errorMessage(e), "error")), [toast]);
  useEffect(() => {
    load();
  }, [load]);
  return (
    <div className="grid gap-6 lg:grid-cols-[1.3fr_1fr]">
      <Card>
        <h2 className="mb-3 text-lg font-semibold">Usuários</h2>
        {!users ? <Spinner /> : (
          <ul className="divide-y divide-white/6">
            {users.map((u) => (
              <li key={u.id} className="flex items-center gap-3 py-3">
                <div className="min-w-0 flex-1">
                  <div className="truncate font-medium text-white">{u.name} {u.role === "admin" && <Badge tone="gold">Admin</Badge>}</div>
                  <div className="truncate text-xs text-fg-3">{u.email} · último acesso {u.lastLoginAt ? timeAgo(u.lastLoginAt) : "nunca"}</div>
                </div>
                {u.id !== user?.id && <Button size="sm" variant="danger" icon={<Trash2 className="size-3.5" />} aria-label="Remover usuário" onClick={async () => { if (!confirm(`Remover ${u.email} e todos os projetos dessa conta?`)) return; await api.del(`/api/users/${u.id}`).catch((e) => toast(errorMessage(e), "error")); load(); }} />}
              </li>
            ))}
          </ul>
        )}
      </Card>
      <Card className="space-y-3">
        <h2 className="text-lg font-semibold">Criar usuário</h2>
        <Field label="Nome"><Input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} /></Field>
        <Field label="E-mail"><Input type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} /></Field>
        <Field label="Senha inicial"><Input type="password" value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} /></Field>
        <Field label="Perfil"><Select value={form.role} onChange={(e) => setForm({ ...form, role: e.target.value })} options={[{ value: "member", label: "Membro" }, { value: "admin", label: "Administrador" }]} /></Field>
        <Button variant="primary" disabled={form.name.length < 2 || !form.email || form.password.length < 8} onClick={async () => {
          try {
            await api.post("/api/users", form);
            toast("Usuário criado.");
            setForm({ name: "", email: "", password: "", role: "member" });
            load();
          } catch (e) {
            toast(errorMessage(e), "error");
          }
        }}>Criar usuário</Button>
        <p className="text-xs text-fg-3">Cada usuário vê apenas os próprios projetos, arquivos e provedores de IA.</p>
      </Card>
    </div>
  );
}

export function SettingsPage() {
  const { user } = useApp();
  const [tab, setTab] = useState<Tab>("profile");
  const tabs: Array<[Tab, string, typeof UserIcon]> = [["profile", "Perfil", UserIcon], ["ai", "Inteligência artificial", Sparkles], ["appearance", "Aparência", Palette], ["brand", "Marca e vinheta", Crown], ["export", "Exportação", Package], ...(user?.role === "admin" ? [["users", "Usuários", Users] as [Tab, string, typeof UserIcon]] : [])];
  return (
    <Page wide>
      <SectionHeader eyebrow="Configurações" title="Configurações globais" description="Perfil, provedores de IA, aparência, materiais da marca CK e padrões de exportação." />
      <div className="grid gap-6 lg:grid-cols-[220px_1fr]">
        <nav className="flex gap-1 overflow-x-auto lg:flex-col" aria-label="Seções de configuração">
          {tabs.map(([id, label, I]) => (
            <button key={id} onClick={() => setTab(id)} className={cx("flex items-center gap-2.5 whitespace-nowrap rounded-2xl px-3 py-2.5 text-left text-sm transition", tab === id ? "bg-purple/25 text-white ring-1 ring-purple-bright/35" : "text-fg-2 hover:bg-white/5")}>
              <I className={cx("size-4", tab === id ? "text-gold" : "text-fg-3")} /> {label}
            </button>
          ))}
        </nav>
        <div>
          {tab === "profile" && <ProfileTab />}
          {tab === "ai" && <AiTab />}
          {tab === "appearance" && <AppearanceTab />}
          {tab === "brand" && <BrandTab />}
          {tab === "export" && <ExportTab />}
          {tab === "users" && <UsersTab />}
        </div>
      </div>
    </Page>
  );
}

