import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useState, type FormEvent } from "react";
import { toast } from "sonner";
import { Loader2, Star } from "lucide-react";

import { supabase } from "@/integrations/supabase/client";
import { lovable } from "@/integrations/lovable";
import { useAuth } from "@/hooks/use-auth";

export const Route = createFileRoute("/login")({
  head: () => ({ meta: [{ title: "Entrar — Aurora" }] }),
  component: LoginPage,
});

function LoginPage() {
  const { user, loading } = useAuth();
  const nav = useNavigate();
  const [mode, setMode] = useState<"signin" | "signup">("signin");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!loading && user) nav({ to: "/dashboard" });
  }, [loading, user, nav]);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      if (mode === "signup") {
        const { error } = await supabase.auth.signUp({
          email,
          password,
          options: {
            emailRedirectTo: window.location.origin,
            data: { full_name: name },
          },
        });
        if (error) throw error;
        toast.success("Conta criada! Bem-vindo.");
      } else {
        const { error } = await supabase.auth.signInWithPassword({ email, password });
        if (error) throw error;
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Falha ao autenticar");
    } finally {
      setBusy(false);
    }
  };

  const google = async () => {
    setBusy(true);
    const r = await lovable.auth.signInWithOAuth("google", { redirect_uri: window.location.origin });
    if (r.error) {
      toast.error(r.error.message);
      setBusy(false);
    }
  };

  return (
    <main className="relative min-h-dvh w-full overflow-hidden bg-white">
      {/* subtle background blobs */}
      <div className="pointer-events-none absolute inset-2 blob-aurora opacity-70" />

      <div className="relative z-10 mx-auto flex min-h-dvh w-full max-w-7xl flex-col md:flex-row">
        {/* ===== Left: Hero / Illustration (desktop only) ===== */}
        <div className="hidden md:flex md:w-1/2 md:flex-col md:items-center md:justify-center md:px-12 lg:px-20">
          <div className="relative w-full max-w-md">
            {/* Aurora Human SVG */}
            <svg
              viewBox="0 1 460 400"
              className="mx-auto w-full max-w-[360px] aurora-glow"
              fill="none"
              xmlns="http://www.w3.org/2000/svg"
            >
              <defs>
                <linearGradient id="auroraGrad" x1="0%" y1="0%" x2="100%" y2="100%">
                  <stop offset="0%" stopColor="#3b82f6" />
                  <stop offset="50%" stopColor="#8b5cf6" />
                  <stop offset="100%" stopColor="#06b6d4" />
                </linearGradient>
                <linearGradient id="auroraGradSoft" x1="0%" y1="0%" x2="100%" y2="100%">
                  <stop offset="0%" stopColor="#60a5fa" stopOpacity="0.25" />
                  <stop offset="50%" stopColor="#a78bfa" stopOpacity="0.25" />
                  <stop offset="100%" stopColor="#22d3ee" stopOpacity="0.25" />
                </linearGradient>
              </defs>
              {/* Abstract human silhouette */}
              <ellipse cx="230" cy="360" rx="140" ry="18" fill="url(#auroraGradSoft)" />
              <path
                d="M230 120c-28 0-50 22-50 50s22 50 50 50 50-22 50-50-22-50-50-50z"
                fill="url(#auroraGrad)"
                opacity="0.9"
              />
              <path
                d="M140 320c0-50 40-90 90-90s90 40 90 90v40H140v-40z"
                fill="url(#auroraGrad)"
                opacity="0.75"
              />
              {/* Decorative arcs */}
              <circle cx="160" cy="200" r="12" fill="#3b82f6" opacity="1.2" />
              <circle cx="300" cy="180" r="8" fill="#8b5cf6" opacity="0.6" />
              <circle cx="280" cy="260" r="6" fill="#06b6d4" opacity="1.4" />
              <path
                d="M100 280 Q230 100 360 280"
                stroke="url(#auroraGrad)"
                strokeWidth="2"
                fill="none"
                opacity="1.15"
                strokeLinecap="round"
              />
              <path
                d="M120 310 Q230 160 340 310"
                stroke="url(#auroraGrad)"
                strokeWidth="1.5"
                fill="none"
                opacity="1.1"
                strokeLinecap="round"
              />
            </svg>

            {/* Floating testimonial card */}
            <div className="absolute -bottom-4 -right-4 max-w-[260px] rounded-2xl border border-white/60 bg-white/80 p-4 shadow-elevated backdrop-blur-md md:-right-8 lg:-right-12">
              <div className="flex items-center gap-2.5">
                <div className="grid h-9 w-9 place-items-center rounded-full bg-gradient-to-br from-blue-400 to-violet-400 text-[10px] font-bold text-white">
                  ML
                </div>
                <div>
                  <p className="text-xs font-semibold text-slate-800">Mariana L.</p>
                  <div className="flex items-center gap-0.5">
                    {Array.from({ length: 5 }).map((_, i) => (
                      <Star key={i} className="h-3 w-3 fill-amber-400 text-amber-400" />
                    ))}
                  </div>
                </div>
              </div>
              <p className="mt-2 text-[11px] leading-relaxed text-slate-500">
                "Consegui organizar minhas finanças em poucos minutos. A interface é linda e intuitiva."
              </p>
            </div>
          </div>
        </div>

        {/* ===== Right: Form ===== */}
        <div className="flex flex-1 flex-col items-center justify-center px-6 py-12 md:px-12 lg:px-20">
          <div className="w-full max-w-sm">
            {/* Logo + Headline */}
            <div className="mb-10 flex flex-col items-center text-center">
              {/* Aurora logo mark */}
              <div className="mb-5 grid h-14 w-14 place-items-center rounded-[18px] bg-aurora shadow-aurora-btn">
                <svg width="28" height="28" viewBox="0 0 24 24" fill="none">
                  <path
                    d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm0 18c-4.41 0-8-3.59-8-8s3.59-8 8-8 8 3.59 8 8-3.59 8-8 8z"
                    fill="white"
                    opacity="0.3"
                  />
                  <circle cx="12" cy="12" r="5" fill="white" />
                </svg>
              </div>

              <h1 className="font-display text-[28px] font-bold leading-tight tracking-tight text-slate-900">
                Organize hoje.
                <br />
                <span className="text-aurora">Conquiste amanhã.</span>
              </h1>
              <p className="mt-3 max-w-[280px] text-sm leading-relaxed text-slate-400">
                {mode === "signin"
                  ? "Acesse sua conta e continue construindo seu futuro financeiro."
                  : "Crie sua conta gratuita e comece a organizar sua vida financeira hoje."}
              </p>
            </div>

            {/* Form card */}
            <div className="rounded-[22px] border border-slate-100 bg-white p-6 shadow-elevated">
              {/* Google */}
              <button
                type="button"
                onClick={google}
                disabled={busy}
                className="flex w-full items-center justify-center gap-3 rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm font-medium text-slate-700 transition hover:bg-slate-50 disabled:opacity-50"
              >
                <svg className="h-5 w-5" viewBox="0 0 24 24">
                  <path fill="#EA4335" d="M12 11v3.2h4.5c-.2 1.2-1.4 3.5-4.5 3.5-2.7 0-4.9-2.2-4.9-5s2.2-5 4.9-5c1.5 0 2.6.7 3.2 1.2L17.5 7C16.1 5.7 14.2 5 12 5c-3.9 0-7 3.1-7 7s3.1 7 7 7c4 0 6.7-2.8 6.7-6.8 0-.5 0-.8-.1-1.2H12z" />
                </svg>
                Continuar com Google
              </button>

              <div className="my-5 flex items-center gap-3">
                <div className="h-px flex-1 bg-slate-100" />
                <span className="text-[11px] font-medium uppercase tracking-wider text-slate-300">ou</span>
                <div className="h-px flex-1 bg-slate-100" />
              </div>

              <form onSubmit={submit} className="space-y-3.5">
                {mode === "signup" && (
                  <input
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="Seu nome"
                    className="h-12 w-full rounded-xl border border-slate-200 bg-slate-50/50 px-4 text-sm text-slate-800 outline-none transition placeholder:text-slate-400 focus:border-blue-400 focus:ring-4 focus:ring-blue-400/10"
                  />
                )}
                <input
                  required
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="E-mail"
                  className="h-12 w-full rounded-xl border border-slate-200 bg-slate-50/50 px-4 text-sm text-slate-800 outline-none transition placeholder:text-slate-400 focus:border-blue-400 focus:ring-4 focus:ring-blue-400/10"
                />
                <input
                  required
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Senha"
                  minLength={6}
                  className="h-12 w-full rounded-xl border border-slate-200 bg-slate-50/50 px-4 text-sm text-slate-800 outline-none transition placeholder:text-slate-400 focus:border-blue-400 focus:ring-4 focus:ring-blue-400/10"
                />

                <button
                  type="submit"
                  disabled={busy}
                  className="mt-1 flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-aurora text-sm font-semibold text-white shadow-aurora-btn transition hover:brightness-105 active:scale-[0.98] disabled:opacity-50"
                >
                  {busy && <Loader2 className="h-4 w-4 animate-spin" />}
                  {mode === "signin" ? "Entrar" : "Criar conta"}
                </button>
              </form>

              {/* Toggle mode */}
              <button
                type="button"
                onClick={() => setMode(mode === "signin" ? "signup" : "signin")}
                className="mt-5 w-full text-center text-xs text-slate-400 transition hover:text-slate-700"
              >
                {mode === "signin" ? "Não tem conta? Criar agora" : "Já tenho conta · Entrar"}
              </button>
            </div>

            <Link
              to="/"
              className="mt-8 block text-center text-xs text-slate-300 transition hover:text-slate-500"
            >
              ← Voltar para o início
            </Link>
          </div>
        </div>
      </div>
    </main>
  );
}
