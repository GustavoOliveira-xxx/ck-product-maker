import { useEffect, useState, type FormEvent } from "react";
import { useNavigate } from "react-router-dom";
import { motion } from "motion/react";
import { ArrowRight, ShieldCheck } from "lucide-react";
import { api, errorMessage } from "../lib/api";
import { useApp } from "../lib/app-state";
import type { User } from "../lib/types";
import { Button, Field, Input } from "../components/ui";
import { Background } from "../components/brand/Background";
import { VinhetaGate } from "../components/brand/Vinheta";
import { Emblem } from "../layout/AppShell";

export function AuthPage() {
  const { setUser, reducedMotion } = useApp();
  const navigate = useNavigate();
  const [state, setState] = useState<{ hasUsers: boolean; canRegister: boolean } | null>(null);
  const [mode, setMode] = useState<"login" | "register">("login");
  const [form, setForm] = useState({ name: "", email: "", password: "" });
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    api.get<{ hasUsers: boolean; canRegister: boolean }>("/api/auth/state").then((s) => {
      setState(s);
      if (!s.hasUsers) setMode("register");
    }).catch((e) => setError(errorMessage(e)));
  }, []);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setError("");
    setLoading(true);
    try {
      const r = await api.post<{ user: User }>(mode === "login" ? "/api/auth/login" : "/api/auth/register", mode === "login" ? { email: form.email, password: form.password } : form);
      setUser(r.user);
      navigate("/", { replace: true });
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setLoading(false);
    }
  };

  const first = state && !state.hasUsers;
  return (
    <div className="relative grid min-h-dvh lg:grid-cols-[1.1fr_0.9fr]">
      <Background mode="aurora" reduced={reducedMotion} />
      <VinhetaGate />
      <section className="relative hidden overflow-hidden lg:flex lg:flex-col lg:justify-between lg:p-12">
        <div className="floor">
          <i />
        </div>
        <div className="relative z-10 flex items-center gap-3">
          <span className="pulse-dot" />
          <span className="font-display text-sm tracking-wide text-fg-2">CK Product Engineering Framework</span>
        </div>
        <div className="relative z-10 grid grid-cols-[1fr_auto] items-center gap-6">
          <div>
            <div className="font-brand text-xs uppercase tracking-[0.35em] text-lilac">Conscious Knowledge</div>
            <h1 className="mt-4 text-5xl font-bold leading-[1.02] text-white xl:text-6xl">
              Da ideia ao projeto
              <span className="block text-gradient-gold">pronto para IA.</span>
            </h1>
            <p className="mt-5 max-w-lg text-base text-fg-2">Descoberta guiada, requisitos rastreáveis, arquitetura, modelagem, UX, identidade visual e um pacote completo para agentes como o Claude Code. Especificação antes da implementação.</p>
          </div>
        </div>
        <div className="relative z-10 flex flex-wrap gap-2 text-xs text-fg-3">
          {["10 fases", "19 documentos", "IA opcional", "Versionamento", "Exportação ZIP"].map((x) => (
            <span key={x} className="rounded-full bg-white/5 px-3 py-1 hairline">{x}</span>
          ))}
        </div>
        <div className="pointer-events-none absolute right-[-6%] top-1/2 aspect-square w-[62%] -translate-y-1/2">
          <div className="glow-purple absolute inset-[8%] rounded-full" />
          <Emblem className="relative h-full w-full" />
        </div>
      </section>
      <section className="relative flex items-center justify-center p-5 sm:p-10">
        <motion.div initial={reducedMotion ? false : { opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.6, ease: [0.22, 0.8, 0.2, 1] }} className="glass-strong w-full max-w-md p-7 sm:p-9">
          <div className="mb-6 flex items-center gap-3">
            <img src="/brand/logo-ck-origem-360.webp" alt="Conscious Knowledge" className="h-16 w-auto" />
            <div>
              <div className="font-brand text-lg tracking-wide text-white">CK <span className="text-gold">PRODUCT</span> MAKER</div>
              <div className="text-xs text-fg-3">Uma plataforma CK Group</div>
            </div>
          </div>
          <h2 className="text-xl font-semibold text-white">{first ? "Configure o primeiro acesso" : mode === "login" ? "Entrar" : "Criar conta"}</h2>
          <p className="mt-1 text-sm text-fg-2">{first ? "A primeira conta criada será a de administrador desta instalação." : mode === "login" ? "Acesse seus projetos e especificações." : "Crie sua conta para começar a especificar projetos."}</p>
          <form onSubmit={submit} className="mt-6 space-y-4">
            {mode === "register" && (
              <Field label="Nome" required>
                <Input autoComplete="name" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} required minLength={2} />
              </Field>
            )}
            <Field label="E-mail" required>
              <Input type="email" autoComplete="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} required />
            </Field>
            <Field label="Senha" required hint={mode === "register" ? "Mínimo de 8 caracteres." : undefined}>
              <Input type="password" autoComplete={mode === "login" ? "current-password" : "new-password"} value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} required minLength={mode === "register" ? 8 : 1} />
            </Field>
            {error && <div className="rounded-xl bg-danger/10 px-3 py-2 text-sm text-danger ring-1 ring-danger/30" role="alert">{error}</div>}
            <Button type="submit" variant="gold" size="lg" className="w-full" loading={loading} icon={!loading ? <ArrowRight className="size-4" /> : undefined}>
              {mode === "login" ? "Entrar" : first ? "Criar administrador" : "Criar conta"}
            </Button>
          </form>
          {state?.hasUsers && state.canRegister && (
            <button onClick={() => { setMode(mode === "login" ? "register" : "login"); setError(""); }} className="mt-5 w-full text-center text-sm text-fg-2 hover:text-gold">
              {mode === "login" ? "Não tem conta? Criar conta" : "Já tem conta? Entrar"}
            </button>
          )}
          {state?.hasUsers && !state.canRegister && mode === "login" && <p className="mt-5 text-center text-xs text-fg-3">Novas contas são criadas por um administrador.</p>}
          <div className="mt-6 flex items-center gap-2 border-t border-white/8 pt-4 text-[11px] text-fg-3">
            <ShieldCheck className="size-3.5 text-ok" /> Sessão protegida, senha com hash scrypt e chaves de IA criptografadas no servidor.
          </div>
        </motion.div>
      </section>
    </div>
  );
}
