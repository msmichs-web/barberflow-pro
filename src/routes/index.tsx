import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect } from "react";
import { ArrowRight, Sparkles, Target, TrendingUp, LayoutGrid, LineChart } from "lucide-react";
import { useAuth } from "@/hooks/use-auth";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "Barbearia Santori" },
      {
        name: "description",
        content: "Sua gestão financeira rumo aos seus objetivos.",
      },
    ],
  }),
  component: Landing,
});

const FEATURES = [
  { icon: Target, title: "Metas" },
  { icon: TrendingUp, title: "Crescimento" },
  { icon: LayoutGrid, title: "Organização" },
  { icon: LineChart, title: "Evolução" },
];

function Landing() {
  const { user, loading } = useAuth();
  const nav = useNavigate();

  useEffect(() => {
    if (!loading && user) nav({ to: "/dashboard" });
  }, [loading, user, nav]);

  return (
    <main className="relative min-h-dvh overflow-hidden bg-white">
      {/* Aurora background */}
      <div aria-hidden className="pointer-events-none absolute inset-0 -z-10">
        <div className="absolute -top-40 -left-40 h-[520px] w-[520px] rounded-full blur-3xl opacity-60"
             style={{ background: "radial-gradient(circle, #7B61FF33, transparent 60%)" }} />
        <div className="absolute -top-20 right-[-160px] h-[480px] w-[480px] rounded-full blur-3xl opacity-60"
             style={{ background: "radial-gradient(circle, #22D3EE33, transparent 60%)" }} />
        <div className="absolute bottom-[-200px] left-1/2 h-[560px] w-[560px] -translate-x-1/2 rounded-full blur-3xl opacity-50"
             style={{ background: "radial-gradient(circle, #3B82F633, transparent 60%)" }} />
      </div>

      {/* Header */}
      <header className="mx-auto flex max-w-6xl items-center justify-between px-6 py-6">
        <div className="flex items-center gap-2.5">
          <div
            className="grid h-9 w-9 place-items-center rounded-2xl shadow-aurora-btn"
            style={{ background: "linear-gradient(135deg, #7B61FF, #3B82F6, #22D3EE)" }}
          >
            <Sparkles className="h-4.5 w-4.5 text-white" />
          </div>
          <span className="font-display text-lg tracking-tight">Barbearia Santori</span>
        </div>
        <Link
          to="/login"
          className="rounded-full px-5 py-2 text-sm font-medium text-slate-700 transition hover:bg-slate-100"
        >
          Entrar
        </Link>
      </header>

      {/* Hero */}
      <section className="mx-auto flex max-w-3xl flex-col items-center px-6 pb-20 pt-12 text-center sm:pt-24">
        <h1 className="font-display text-[2.75rem] leading-[1.05] tracking-tight text-slate-900 sm:text-6xl">
          Organize hoje.
          <br />
          <span className="text-santori">
            Conquiste amanhã.
          </span>
        </h1>

        <p className="mt-6 max-w-md text-base text-slate-500 sm:text-lg">
          Sua gestão financeira rumo aos seus objetivos.
        </p>

        <div className="mt-10 flex w-full flex-col items-center gap-3 sm:w-auto sm:flex-row">
          <Link
            to="/login"
            className="text-santori group inline-flex w-full items-center justify-center gap-2 rounded-full px-7 py-3.5 text-sm font-semibold text-white shadow-aurora-btn transition hover:translate-y-[-1px] sm:w-auto"
          >
            Criar minha conta
            <ArrowRight className="h-4 w-4 transition group-hover:translate-x-0.5" />
          </Link>
          <Link
            to="/login"
            className="inline-flex w-full items-center justify-center rounded-full border border-slate-200 bg-white/70 px-7 py-3.5 text-sm font-semibold text-slate-700 backdrop-blur transition hover:bg-white sm:w-auto"
          >
            Entrar
          </Link>
        </div>

        {/* Feature cards */}
        <div className="mt-20 grid w-full grid-cols-2 gap-4 sm:grid-cols-4 sm:gap-5">
          {FEATURES.map((f) => (
            <div
              key={f.title}
              className="group flex flex-col items-center gap-3 rounded-[24px] border border-slate-100 bg-white/80 p-6 backdrop-blur transition hover:border-slate-200"
              style={{ boxShadow: "0 10px 30px -18px rgba(123, 97, 255, 0.25)" }}
            >
              <div
                className="grid h-11 w-11 place-items-center rounded-2xl"
                style={{ background: "linear-gradient(135deg, #F4F7FA, #ffffff)" }}
              >
                <f.icon className="h-5 w-5" style={{ color: "#7B61FF" }} />
              </div>
              <span className="text-sm font-medium text-slate-700">{f.title}</span>
            </div>
          ))}
        </div>
      </section>

      <footer className="pb-8 text-center text-xs text-slate-400">
        © {new Date().getFullYear()} Aurora
      </footer>
    </main>
  );
}
