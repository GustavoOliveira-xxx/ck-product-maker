import { useCallback, useEffect, useRef, useState } from "react";
import { Plus, Trash2, Pencil, Crown, Palette } from "lucide-react";
import { api, errorMessage, publicUrl } from "../lib/api";
import { useApp } from "../lib/app-state";
import { fmtDate } from "../lib/i18n";
import type { Identity } from "../lib/types";
import { identitySchema } from "../../shared/schema";
import { Badge, Button, Card, EmptyState, Field, Input, Modal, PageSkeleton, SectionHeader, Textarea } from "../components/ui";
import { IdentityEditor, IdentityPreview } from "../components/identity/IdentityEditor";
import { Page } from "../layout/AppShell";

interface LibItem {
  id: string;
  name: string;
  description: string;
  identity: Identity;
  createdAt?: string;
  updatedAt?: string;
}

export function IdentityLibrary() {
  const { toast } = useApp();
  const [items, setItems] = useState<LibItem[] | null>(null);
  const [builtin, setBuiltin] = useState<LibItem[]>([]);
  const [editing, setEditing] = useState<LibItem | null>(null);
  const [creating, setCreating] = useState<{ name: string; description: string; base: string } | null>(null);
  const [del, setDel] = useState<LibItem | null>(null);
  const [saving, setSaving] = useState(false);
  const editRef = useRef<LibItem | null>(null);
  editRef.current = editing;

  const load = useCallback(() => api.get<{ identities: LibItem[]; builtin: LibItem[] }>("/api/identities").then((r) => { setItems(r.identities); setBuiltin(r.builtin); }).catch((e) => toast(errorMessage(e), "error")), [toast]);
  useEffect(() => {
    load();
  }, [load]);

  const save = async () => {
    const e = editRef.current;
    if (!e) return;
    setSaving(true);
    try {
      await api.put(`/api/identities/${e.id}`, { name: e.name, description: e.description, identity: e.identity });
      toast("Identidade salva na biblioteca.");
      setEditing(null);
      load();
    } catch (err) {
      toast(errorMessage(err), "error");
    } finally {
      setSaving(false);
    }
  };

  if (!items) return <Page><PageSkeleton /></Page>;

  return (
    <Page wide>
      <SectionHeader eyebrow="Visual Identity Studio" title="Biblioteca de identidades" description="Identidades reutilizáveis entre projetos. Salve a identidade de um projeto aqui ou crie uma do zero, e aplique em novos projetos." actions={<Button variant="gold" icon={<Plus className="size-4" />} onClick={() => setCreating({ name: "", description: "", base: "blank" })}>Nova identidade</Button>} />
      <div className="grid gap-5 md:grid-cols-2 xl:grid-cols-3">
        {builtin.map((b) => (
          <Card key={b.id} spotlight className="flex flex-col gap-4">
            <IdentityPreview identity={b.identity} logoUrl={publicUrl("brand/ck-logo.svg")} compact />
            <div>
              <div className="flex items-center gap-2 font-semibold text-white"><Crown className="size-4 text-gold" /> {b.name}</div>
              <p className="mt-1 text-sm text-fg-2">{b.description}</p>
              <Badge tone="gold" className="mt-2">Identidade oficial</Badge>
            </div>
          </Card>
        ))}
        {items.map((it) => (
          <Card key={it.id} spotlight className="flex flex-col gap-4">
            <IdentityPreview identity={it.identity} compact />
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <div className="truncate font-semibold text-white">{it.name}</div>
                <p className="mt-1 line-clamp-2 text-sm text-fg-2">{it.description || it.identity.concept || "Sem descrição."}</p>
                <div className="mt-2 text-xs text-fg-3">Atualizada em {fmtDate(it.updatedAt)}</div>
              </div>
              <div className="flex shrink-0 gap-1">
                <Button size="sm" variant="subtle" icon={<Pencil className="size-3.5" />} onClick={() => setEditing(structuredClone(it))}>Editar</Button>
                <Button size="sm" variant="danger" icon={<Trash2 className="size-3.5" />} onClick={() => setDel(it)} aria-label="Excluir" />
              </div>
            </div>
          </Card>
        ))}
      </div>
      {!items.length && <div className="mt-6"><EmptyState icon={<Palette className="size-6" />} title="Sua biblioteca está vazia" description="No Visual Identity Studio de um projeto, use “Salvar na biblioteca”, ou crie uma identidade aqui." /></div>}

      <Modal open={!!editing} onClose={() => setEditing(null)} title="Editar identidade" size="xl" footer={<><Button variant="ghost" onClick={() => setEditing(null)}>Cancelar</Button><Button variant="gold" loading={saving} onClick={save}>Salvar</Button></>}>
        {editing && (
          <div className="grid gap-6 lg:grid-cols-[1fr_380px]">
            <div className="space-y-4">
              <div className="grid gap-3 sm:grid-cols-2">
                <Field label="Nome"><Input value={editing.name} onChange={(e) => setEditing({ ...editing, name: e.target.value })} /></Field>
                <Field label="Descrição"><Input value={editing.description} onChange={(e) => setEditing({ ...editing, description: e.target.value })} /></Field>
              </div>
              <IdentityEditor value={editing.identity} onChange={(fn) => setEditing((cur) => { if (!cur) return cur; const next = structuredClone(cur); fn(next.identity); return next; })} />
            </div>
            <div className="lg:sticky lg:top-0 lg:self-start"><IdentityPreview identity={editing.identity} /></div>
          </div>
        )}
      </Modal>

      <Modal open={!!creating} onClose={() => setCreating(null)} title="Nova identidade" size="sm" footer={<><Button variant="ghost" onClick={() => setCreating(null)}>Cancelar</Button><Button variant="gold" loading={saving} disabled={!creating || creating.name.trim().length < 2} onClick={async () => {
        if (!creating) return;
        setSaving(true);
        try {
          const base = creating.base === "ck" ? builtin[0]?.identity : identitySchema.parse({ mode: "own", primary: [{ name: "Primária", hex: "#4f46e5", role: "Ação principal" }], neutral: [{ name: "Fundo", hex: "#ffffff", role: "Fundo" }, { name: "Superfície", hex: "#f4f4f7", role: "Cartões" }] });
          await api.post("/api/identities", { name: creating.name.trim(), description: creating.description, identity: base });
          setCreating(null);
          toast("Identidade criada.");
          load();
        } catch (e) {
          toast(errorMessage(e), "error");
        } finally {
          setSaving(false);
        }
      }}>Criar</Button></>}>
        {creating && (
          <div className="space-y-4">
            <Field label="Nome" required><Input autoFocus value={creating.name} onChange={(e) => setCreating({ ...creating, name: e.target.value })} /></Field>
            <Field label="Descrição"><Textarea rows={2} value={creating.description} onChange={(e) => setCreating({ ...creating, description: e.target.value })} /></Field>
            <Field label="Começar de">
              <div className="flex gap-2">
                {[["blank", "Em branco"], ["ck", "Base CK Group"]].map(([id, label]) => (
                  <button key={id} onClick={() => setCreating({ ...creating, base: id })} className={`flex-1 rounded-2xl px-3 py-2 text-sm hairline ${creating.base === id ? "bg-gold/10 ring-1 ring-gold" : "hover:bg-white/5"}`}>{label}</button>
                ))}
              </div>
            </Field>
          </div>
        )}
      </Modal>

      <Modal open={!!del} onClose={() => setDel(null)} title="Excluir identidade?" size="sm" footer={<><Button variant="ghost" onClick={() => setDel(null)}>Cancelar</Button><Button variant="danger" onClick={async () => {
        if (!del) return;
        try {
          await api.del(`/api/identities/${del.id}`);
          toast("Identidade excluída da biblioteca.");
          setDel(null);
          load();
        } catch (e) {
          toast(errorMessage(e), "error");
        }
      }}>Excluir</Button></>}>
        <p className="text-sm text-fg-2">"{del?.name}" será removida da biblioteca. Projetos que já usam esta identidade mantêm a sua cópia.</p>
      </Modal>
    </Page>
  );
}
