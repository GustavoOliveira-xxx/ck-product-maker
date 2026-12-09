import { Link } from "react-router-dom";
import { AlertTriangle, GraduationCap, PiggyBank, Rocket, User } from "lucide-react";
import { kindLabels, paidServices, profileConstraints } from "../../shared/academic";
import type { ProjectProfile } from "../../shared/schema";
import { Card, Field, Input, Textarea, cx } from "../components/ui";
import { useProject } from "./ProjectContext";

export function ProfileEditor() {
  const { spec, update, readOnly, project } = useProject();
  const paid = spec.profile.zeroCost ? paidServices(spec) : [];
  const p = spec.profile;
  const set = (patch: Partial<ProjectProfile>, summary = "Tipo de projeto") => update((d) => { Object.assign(d.profile, patch); }, summary);
  const toggle = (label: string, icon: typeof Rocket, on: boolean, text: string, onChange: (v: boolean) => void) => {
    const I = icon;
    return (
      <label className={cx("flex cursor-pointer items-start gap-3 rounded-2xl p-3 hairline", !readOnly && "hover:bg-white/5")}>
        <input type="checkbox" disabled={readOnly} className="mt-0.5 size-4 accent-[#fccf02]" checked={on} onChange={(e) => onChange(e.target.checked)} />
        <span><span className="flex items-center gap-1.5 text-sm font-medium text-white"><I className="size-4 text-gold" /> {label}</span><span className="block text-xs text-fg-3">{text}</span></span>
      </label>
    );
  };
  return (
    <div className="grid gap-6 lg:grid-cols-[1.2fr_1fr]">
      <Card className="space-y-4">
        <div className="grid gap-3 sm:grid-cols-2" role="radiogroup" aria-label="Tipo de projeto">
          {([{ id: "product", icon: Rocket, text: "Produto para o mercado ou para uma empresa." }, { id: "academic", icon: GraduationCap, text: "TCC, projeto integrador ou trabalho de faculdade." }] as const).map((o) => (
            <button key={o.id} type="button" role="radio" aria-checked={p.kind === o.id} disabled={readOnly} onClick={() => set({ kind: o.id, zeroCost: o.id === "academic" ? true : p.zeroCost }, `Tipo de projeto: ${kindLabels[o.id]}`)} className={cx("rounded-2xl p-4 text-left transition hairline", p.kind === o.id ? "bg-gold/8 ring-2 ring-gold" : "hover:bg-white/5")}>
              <o.icon className="mb-2 size-5 text-lilac" />
              <div className="font-semibold text-white">{kindLabels[o.id]}</div>
              <p className="mt-1 text-xs text-fg-2">{o.text}</p>
            </button>
          ))}
        </div>
        {toggle("Custo zero", PiggyBank, p.zeroCost, "Só ferramentas de código aberto e planos gratuitos, sem cartão de crédito. Serviços pagos são simulados ou usados em modo de teste.", (v) => set({ zeroCost: v }))}
        {toggle("Feito por uma pessoa", User, p.solo, "Prioriza soluções com pouca configuração e pouca operação.", (v) => set({ solo: v }))}
        {p.kind === "academic" && (
          <fieldset disabled={readOnly} className="grid gap-3 sm:grid-cols-2">
            <Field label="Instituição"><Input value={p.institution} onChange={(e) => set({ institution: e.target.value })} /></Field>
            <Field label="Curso"><Input value={p.course} onChange={(e) => set({ course: e.target.value })} /></Field>
            <Field label="Orientador(a)"><Input value={p.advisor} onChange={(e) => set({ advisor: e.target.value })} /></Field>
            <Field label="Prazo ou data da banca"><Input value={p.deadline} onChange={(e) => set({ deadline: e.target.value })} /></Field>
            <Field label="Exigências do curso ou do orientador" className="sm:col-span-2"><Textarea rows={3} value={p.notes} placeholder="Ex.: diagramas UML, casos de uso, artigo no formato da SBC" onChange={(e) => set({ notes: e.target.value })} /></Field>
          </fieldset>
        )}
      </Card>
      <Card>
        <h3 className="mb-2 font-semibold text-white">O que muda</h3>
        {profileConstraints(p).length ? (
          <ul className="list-disc space-y-1.5 pl-5 text-sm text-fg-2">{profileConstraints(p).map((c) => <li key={c}>{c}</li>)}</ul>
        ) : <p className="text-sm text-fg-3">Perfil padrão de produto. Marque Custo zero ou TCC para adaptar as recomendações.</p>}
        {paid.length > 0 && (
          <div className="mt-4 flex items-start gap-2 rounded-2xl bg-warn/10 p-3 text-sm text-fg-2 ring-1 ring-warn/30">
            <AlertTriangle className="mt-0.5 size-4 shrink-0 text-warn" />
            <span>A arquitetura atual cita serviços que costumam ser pagos: <strong className="text-white">{paid.join(", ")}</strong>. <Link className="text-gold underline" to={`/projetos/${project.id}/arquitetura`}>Revise a arquitetura</Link>; campos que você esvaziar são preenchidos de novo com opções gratuitas ao gerar a proposta.</span>
          </div>
        )}
        <p className="mt-4 text-xs text-fg-3">Vale para as próximas gerações de arquitetura, roadmap e requisitos, para as perguntas da descoberta, para a auditoria e para os documentos e prompts entregues ao agente. O que você já preencheu ou aprovou não é sobrescrito.</p>
      </Card>
    </div>
  );
}
