import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { AnimatePresence, motion } from "motion/react";
import { Sparkles, Cloud, Boxes, Handshake, GraduationCap, CalendarCheck, Wallet, Smartphone, Webhook, LayoutDashboard, ArrowLeft, ArrowRight, Check, Lightbulb, Palette, Wand2, Library, Crown, Rocket, PiggyBank } from "lucide-react";
import { api, errorMessage } from "../lib/api";
import { useApp } from "../lib/app-state";
import type { Identity, ProjectRecord } from "../lib/types";
import { templates } from "../../shared/templates";
import { Button, Card, Field, Input, SectionHeader, Textarea, cx } from "../components/ui";
import { kindLabels, profileConstraints } from "../../shared/academic";
import type { ProjectProfile } from "../../shared/schema";
import { Page } from "../layout/AppShell";
import { Markdown } from "../components/ui/Markdown";

const icons: Record<string, typeof Sparkles> = { Sparkles, Cloud, Boxes, Handshake, GraduationCap, CalendarCheck, Wallet, Smartphone, Webhook, LayoutDashboard };

const steps = ["Ideia", "Template", "Identidade visual", "Revisão"];

export function TemplateIcon({ name, className }: { name: string; className?: string }) {
  const I = icons[name] ?? Sparkles;
  return <I className={className} />;
}

export function NewProject() {
  const { toast, reducedMotion } = useApp();
  const navigate = useNavigate();
  const [step, setStep] = useState(0);
  const [form, setForm] = useState({ name: "", idea: "", description: "", templateId: "blank", identityMode: "own" as "own" | "ck" | "generated", libraryIdentityId: "" });
  const [profile, setProfile] = useState<ProjectProfile>({ kind: "product", zeroCost: false, solo: false, institution: "", course: "", advisor: "", deadline: "", notes: "" });
  const [kindTouched, setKindTouched] = useState(false);
  const chooseKind = (kind: ProjectProfile["kind"]) => { setKindTouched(true); setProfile((p) => ({ ...p, kind, zeroCost: kind === "academic" ? true : p.zeroCost })); };
  const looksAcademic = /\btcc\b|trabalho de conclus|monografia|projeto acad[eê]mico|projeto integrador/i.test(`${form.idea} ${form.description}`);
  const [library, setLibrary] = useState<Array<{ id: string; name: string; description: string; identity: Identity }>>([]);
  const [creating, setCreating] = useState(false);

  useEffect(() => {
    api.get<{ identities: Array<{ id: string; name: string; description: string; identity: Identity }> }>("/api/identities").then((r) => setLibrary(r.identities)).catch(() => {});
  }, []);

  const canNext = step === 0 ? form.name.trim().length >= 2 && form.idea.trim().length >= 10 : true;
  const tpl = templates.find((t) => t.id === form.templateId)!;

  const create = async () => {
    setCreating(true);
    try {
      const r = await api.post<{ project: ProjectRecord }>("/api/projects", { name: form.name.trim(), idea: form.idea.trim(), description: form.description.trim(), templateId: form.templateId, identityMode: form.identityMode, libraryIdentityId: form.libraryIdentityId || undefined, profile });
      toast("Projeto criado. Vamos à descoberta.");
      navigate(`/projetos/${r.project.id}/descoberta`);
    } catch (e) {
      toast(errorMessage(e), "error");
      setCreating(false);
    }
  };

  const identityOptions = [
    { id: "own", icon: Palette, title: "Identidade própria", text: "Você já tem logotipo, cores ou personagens. Envie e configure tudo no Visual Identity Studio." },
    { id: "ck", icon: Crown, title: "Base CK Group", text: "Parte da identidade oficial da CK: roxo, dourado, Space Grotesk, Manrope e Russo One." },
    { id: "generated", icon: Wand2, title: "Gerar uma identidade", text: "O Product Maker propõe conceito, paleta, tipografia e regras a partir do projeto." },
  ] as const;

  return (
    <Page>
      <SectionHeader eyebrow="Novo projeto" title="Do conceito à especificação" description="Quatro passos rápidos. Depois, o motor de descoberta conduz a conversa para completar o que falta." />
      <ol className="mb-8 grid grid-cols-4 gap-2">
        {steps.map((s, i) => (
          <li key={s} className="flex flex-col gap-2">
            <div className={cx("h-1 rounded-full transition-colors", i <= step ? "bg-gradient-to-r from-gold-deep to-gold" : "bg-white/10")} />
            <span className={cx("hidden text-xs sm:block", i === step ? "text-gold" : i < step ? "text-fg-2" : "text-fg-3")}>{i + 1}. {s}</span>
          </li>
        ))}
      </ol>
      <AnimatePresence mode="wait">
        <motion.div key={step} initial={reducedMotion ? false : { opacity: 0, x: 24 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -24 }} transition={{ duration: 0.3 }}>
          {step === 0 && (
            <Card className="space-y-5">
              <Field label="Nome do projeto" required>
                <Input autoFocus value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="Ex.: Agenda Clínica, Escola Digital" maxLength={120} />
              </Field>
              <Field label="Descreva a ideia" required hint="Escreva como contaria a alguém: o que é, para quem e por quê. Mínimo de 10 caracteres.">
                <Textarea value={form.idea} onChange={(e) => setForm({ ...form, idea: e.target.value })} rows={5} placeholder="Ex.: Quero um sistema para pequenas clínicas agendarem consultas, enviarem lembretes por WhatsApp e controlarem pagamentos." />
              </Field>
              <Field label="Contexto adicional" hint="Opcional: mercado, prazos, equipe, orçamento.">
                <Textarea value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} rows={2} />
              </Field>
              <div>
                <div className="mb-1.5 text-xs font-medium uppercase tracking-[0.08em] text-fg-2">Tipo de projeto</div>
                <div className="grid gap-3 sm:grid-cols-2" role="radiogroup" aria-label="Tipo de projeto">
                  {([
                    { id: "product", icon: Rocket, title: kindLabels.product, text: "Produto para o mercado ou para uma empresa. A arquitetura considera equipe, operação e crescimento." },
                    { id: "academic", icon: GraduationCap, title: kindLabels.academic, text: "TCC, projeto integrador ou trabalho de faculdade. Escala de demonstração, ferramentas gratuitas e foco na banca." },
                  ] as const).map((o) => (
                    <button key={o.id} type="button" role="radio" aria-checked={profile.kind === o.id} onClick={() => chooseKind(o.id)} className={cx("relative rounded-2xl p-4 text-left transition hairline", profile.kind === o.id ? "bg-gold/8 ring-2 ring-gold" : "hover:bg-white/5")}>
                      {profile.kind === o.id && <Check className="absolute right-3 top-3 size-4 text-gold" />}
                      <o.icon className="mb-2 size-5 text-lilac" />
                      <div className="font-semibold text-white">{o.title}</div>
                      <p className="mt-1 text-xs text-fg-2">{o.text}</p>
                    </button>
                  ))}
                </div>
                {looksAcademic && profile.kind === "product" && !kindTouched && (
                  <button type="button" onClick={() => chooseKind("academic")} className="mt-2 flex items-center gap-2 rounded-xl bg-purple/15 px-3 py-2 text-left text-xs text-fg-2 ring-1 ring-purple/30 hover:bg-purple/25">
                    <GraduationCap className="size-4 text-gold" /> Sua ideia fala em TCC. Usar o modo TCC / acadêmico com custo zero?
                  </button>
                )}
                <label className="mt-3 flex cursor-pointer items-start gap-3 rounded-2xl p-3 hairline hover:bg-white/5">
                  <input type="checkbox" className="mt-0.5 size-4 accent-[#fccf02]" checked={profile.zeroCost} onChange={(e) => setProfile({ ...profile, zeroCost: e.target.checked })} />
                  <span><span className="flex items-center gap-1.5 text-sm font-medium text-white"><PiggyBank className="size-4 text-gold" /> Custo zero</span><span className="block text-xs text-fg-3">Recomenda só ferramentas de código aberto e planos gratuitos, sem cartão de crédito. Pagamento, WhatsApp e outros serviços pagos são simulados ou usados em modo de teste.</span></span>
                </label>
                {profile.kind === "academic" && (
                  <div className="mt-3 grid gap-3 sm:grid-cols-2">
                    <Field label="Instituição"><Input value={profile.institution} onChange={(e) => setProfile({ ...profile, institution: e.target.value })} placeholder="Opcional" /></Field>
                    <Field label="Curso"><Input value={profile.course} onChange={(e) => setProfile({ ...profile, course: e.target.value })} placeholder="Ex.: Sistemas de Informação" /></Field>
                    <Field label="Prazo ou data da banca"><Input value={profile.deadline} onChange={(e) => setProfile({ ...profile, deadline: e.target.value })} placeholder="Ex.: banca em novembro de 2027" /></Field>
                    <label className="flex cursor-pointer items-center gap-3 self-end rounded-2xl p-3 hairline hover:bg-white/5">
                      <input type="checkbox" className="size-4 accent-[#fccf02]" checked={profile.solo} onChange={(e) => setProfile({ ...profile, solo: e.target.checked })} />
                      <span className="text-sm text-white">Faço sozinho</span>
                    </label>
                  </div>
                )}
              </div>
              <div className="flex items-start gap-3 rounded-2xl bg-gold/8 p-4 text-sm text-fg-2 ring-1 ring-gold/20">
                <Lightbulb className="mt-0.5 size-4 shrink-0 text-gold" />
                Nada será tratado como requisito aprovado sem a sua confirmação. Sugestões do sistema e da IA ficam marcadas até você validar.
              </div>
            </Card>
          )}
          {step === 1 && (
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {templates.map((t) => (
                <button key={t.id} onClick={() => setForm({ ...form, templateId: t.id })} className={cx("glass spotlight relative p-5 text-left transition", form.templateId === t.id ? "ring-2 ring-gold" : "hover:ring-1 hover:ring-purple-bright/50")}>
                  {form.templateId === t.id && <Check className="absolute right-4 top-4 size-4 text-gold" />}
                  <div className="mb-3 flex size-10 items-center justify-center rounded-xl bg-purple/20 text-lilac ring-1 ring-purple/40">
                    <TemplateIcon name={t.icon} className="size-5" />
                  </div>
                  <div className="font-semibold text-white">{t.name}</div>
                  <div className="text-xs text-gold">{t.tagline}</div>
                  <p className="mt-2 text-sm text-fg-2">{t.description}</p>
                  {t.modules.length > 0 && <div className="mt-3 text-xs text-fg-3">{t.modules.length} módulos · {t.features.length} funcionalidades · {t.entities.length} entidades</div>}
                </button>
              ))}
            </div>
          )}
          {step === 2 && (
            <div className="space-y-4">
              <div className="grid gap-3 md:grid-cols-3">
                {identityOptions.map((o) => (
                  <button key={o.id} onClick={() => setForm({ ...form, identityMode: o.id, libraryIdentityId: "" })} className={cx("glass spotlight relative p-5 text-left transition", form.identityMode === o.id && !form.libraryIdentityId ? "ring-2 ring-gold" : "hover:ring-1 hover:ring-purple-bright/50")}>
                    <o.icon className="mb-3 size-6 text-gold" />
                    <div className="font-semibold text-white">{o.title}</div>
                    <p className="mt-1.5 text-sm text-fg-2">{o.text}</p>
                  </button>
                ))}
              </div>
              {library.length > 0 && (
                <Card>
                  <div className="mb-3 flex items-center gap-2 text-sm font-semibold"><Library className="size-4 text-lilac" /> Ou use uma identidade da sua biblioteca</div>
                  <div className="flex flex-wrap gap-2">
                    {library.map((l) => (
                      <button key={l.id} onClick={() => setForm({ ...form, libraryIdentityId: l.id, identityMode: l.identity.mode })} className={cx("flex items-center gap-2 rounded-2xl px-3 py-2 text-sm hairline transition", form.libraryIdentityId === l.id ? "bg-gold/10 ring-1 ring-gold" : "hover:bg-white/5")}>
                        <span className="flex">{[...l.identity.primary, ...l.identity.accent].slice(0, 3).map((c) => <span key={c.hex} className="-ml-1 size-4 rounded-full ring-2 ring-night first:ml-0" style={{ background: c.hex }} />)}</span>
                        {l.name}
                      </button>
                    ))}
                  </div>
                </Card>
              )}
            </div>
          )}
          {step === 3 && (
            <Card className="space-y-4">
              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <div className="text-xs uppercase tracking-wider text-fg-3">Projeto</div>
                  <div className="mt-1 text-lg font-semibold text-white">{form.name}</div>
                </div>
                <div>
                  <div className="text-xs uppercase tracking-wider text-fg-3">Template</div>
                  <div className="mt-1 flex items-center gap-2 text-white"><TemplateIcon name={tpl.icon} className="size-4 text-lilac" /> {tpl.name}</div>
                </div>
              </div>
              <div>
                <div className="text-xs uppercase tracking-wider text-fg-3">Ideia</div>
                <div className="mt-1 max-h-[28rem] overflow-y-auto rounded-2xl bg-white/3 p-4 text-sm hairline">
                  <Markdown content={form.idea} />
                </div>
                <p className="mt-1 text-right text-[11px] text-fg-3">{form.idea.length.toLocaleString("pt-BR")} caracteres</p>
              </div>
              <div>
                <div className="text-xs uppercase tracking-wider text-fg-3">Tipo de projeto</div>
                <p className="mt-1 text-sm text-white">{kindLabels[profile.kind]}{profile.zeroCost ? ", custo zero" : ""}{profile.solo ? ", feito por uma pessoa" : ""}</p>
                {profileConstraints(profile).length > 0 && <ul className="mt-1 list-disc space-y-0.5 pl-5 text-xs text-fg-3">{profileConstraints(profile).map((c) => <li key={c}>{c}</li>)}</ul>}
              </div>
              <div>
                <div className="text-xs uppercase tracking-wider text-fg-3">Identidade visual</div>
                <p className="mt-1 text-sm text-fg-2">{form.libraryIdentityId ? `Da biblioteca: ${library.find((l) => l.id === form.libraryIdentityId)?.name}` : identityOptions.find((o) => o.id === form.identityMode)?.title}</p>
              </div>
              <p className="rounded-2xl bg-purple/10 p-4 text-sm text-fg-2 ring-1 ring-purple/30">Ao criar, o template preenche uma base de módulos, perfis e entidades marcados como sugestão, e a descoberta começa com perguntas sobre o que ainda está em aberto.</p>
            </Card>
          )}
        </motion.div>
      </AnimatePresence>
      <div className="mt-6 flex items-center justify-between">
        <Button variant="ghost" icon={<ArrowLeft className="size-4" />} onClick={() => (step ? setStep(step - 1) : navigate(-1))}>Voltar</Button>
        {step < 3 ? (
          <Button variant="primary" disabled={!canNext} onClick={() => setStep(step + 1)}>
            Avançar <ArrowRight className="size-4" />
          </Button>
        ) : (
          <Button variant="gold" size="lg" loading={creating} onClick={create} icon={<Sparkles className="size-4" />}>Criar e iniciar descoberta</Button>
        )}
      </div>
    </Page>
  );
}
