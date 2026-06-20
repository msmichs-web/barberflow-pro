import { Bell, ArrowUpRight, ArrowDownRight, Target, TrendingUp, TrendingDown, Sparkles, Activity, Wallet } from "lucide-react";
import { brl, compactBrl } from "@/lib/format";

type Insight = { id: string; tone: "positive" | "negative" | "info"; icon: React.ReactNode; text: string };

export function DashboardHero({
  greetingName,
  avatarColor,
  monthIn,
  monthOut,
  monthProfit,
  prevMonthProfit,
  todayOperational,
  metaPct,
  metaCurrent,
  metaTarget,
  metaLabel,
  unread,
  onEntrada,
  onSaida,
  onMeta,
  onAvatar,
  onNotifications,
}: {
  greetingName: string;
  avatarColor?: string | null;
  monthIn: number;
  monthOut: number;
  monthProfit: number;
  prevMonthProfit: number;
  todayOperational: number;
  metaPct: number;
  metaCurrent: number;
  metaTarget: number;
  metaLabel: string;
  unread?: number;
  onEntrada: () => void;
  onSaida: () => void;
  onMeta: () => void;
  onAvatar?: () => void;
  onNotifications?: () => void;
}) {
  const hour = new Date().getHours();
  const greet = hour < 5 ? "Boa madrugada" : hour < 12 ? "Bom dia" : hour < 18 ? "Boa tarde" : "Boa noite";
  const firstName = (greetingName || "").trim().split(" ")[0] || "por aí";

  const evolutionPct = prevMonthProfit > 0
    ? ((monthProfit - prevMonthProfit) / Math.abs(prevMonthProfit)) * 100
    : monthProfit > 0 ? 100 : 0;
  const up = evolutionPct >= 0;

  const subtitle =
    monthProfit > 0
      ? "Seu caixa está saudável hoje."
      : monthProfit === 0
      ? "Hora de movimentar o caixa."
      : "Atenção: saídas estão maiores que entradas.";

  const remaining = Math.max(0, metaTarget - metaCurrent);

  // Insights automáticos
  const insights: Insight[] = [];
  if (Math.abs(evolutionPct) >= 5) {
    insights.push({
      id: "evol",
      tone: up ? "positive" : "negative",
      icon: up ? <TrendingUp className="h-4 w-4" /> : <TrendingDown className="h-4 w-4" />,
      text: up
        ? `Seu lucro cresceu ${evolutionPct.toFixed(0)}% vs. mês anterior.`
        : `Seu lucro caiu ${Math.abs(evolutionPct).toFixed(0)}% vs. mês anterior.`,
    });
  }
  if (metaTarget > 0 && remaining > 0 && metaPct < 100) {
    insights.push({
      id: "meta",
      tone: "info",
      icon: <Target className="h-4 w-4" />,
      text: `Faltam ${brl(remaining)} para sua meta do mês.`,
    });
  } else if (metaTarget > 0 && metaPct >= 100) {
    insights.push({
      id: "meta-hit",
      tone: "positive",
      icon: <Sparkles className="h-4 w-4" />,
      text: `Meta do mês batida! ${metaPct.toFixed(0)}% atingidos.`,
    });
  }
  if (monthOut > monthIn && monthIn > 0) {
    insights.push({
      id: "out",
      tone: "negative",
      icon: <ArrowDownRight className="h-4 w-4" />,
      text: `Suas saídas estão acima das entradas neste mês.`,
    });
  }
  if (todayOperational > 0) {
    insights.push({
      id: "op",
      tone: "info",
      icon: <Activity className="h-4 w-4" />,
      text: `Você já lançou ${brl(todayOperational)} em operacional hoje.`,
    });
  }

  const initials = (greetingName || "U").split(" ").filter(Boolean).slice(0, 2).map((s) => s[0]?.toUpperCase()).join("") || "U";

  return (
    <div className="space-y-5">
      {/* TOPO — saudação + avatar + sino */}
      <header className="flex items-center justify-between gap-3">
        <div className="min-w-0">
          <p className="text-[13px] text-muted-foreground">{greet}, <span className="font-semibold text-foreground">{firstName}</span> 👋</p>
          <p className="mt-0.5 truncate text-xs text-muted-foreground/80">{subtitle}</p>
        </div>
        <div className="flex shrink-0 items-center gap-2">
          <button
            type="button"
            onClick={onNotifications}
            className="relative grid h-10 w-10 place-items-center rounded-full border bg-card text-muted-foreground transition hover:text-foreground"
            aria-label="Notificações"
          >
            <Bell className="h-4 w-4" />
            {unread && unread > 0 ? (
              <span className="absolute right-1.5 top-1.5 grid h-4 min-w-4 place-items-center rounded-full bg-destructive px-1 text-[9px] font-bold text-destructive-foreground">
                {unread > 9 ? "9+" : unread}
              </span>
            ) : null}
          </button>
          <button
            type="button"
            onClick={onAvatar}
            className="grid h-10 w-10 place-items-center rounded-full text-[12px] font-semibold text-white shadow-sm"
            style={{ background: avatarColor || "var(--primary)" }}
            aria-label="Perfil"
          >
            {initials}
          </button>
        </div>
      </header>

      {/* CARD PRINCIPAL — saldo */}
      <section
        className="relative overflow-hidden rounded-3xl p-5 text-white shadow-elevated"
        style={{
          background:
            "radial-gradient(120% 120% at 100% 0%, oklch(0.5 0.12 210 / 0.85), transparent 60%), linear-gradient(135deg, oklch(0.32 0.07 230) 0%, oklch(0.24 0.06 220) 55%, oklch(0.18 0.05 215) 100%)",
        }}
      >
        {/* glow */}
        <div className="pointer-events-none absolute -right-12 -top-16 h-48 w-48 rounded-full bg-white/10 blur-3xl" />
        <div className="pointer-events-none absolute -left-10 bottom-0 h-40 w-40 rounded-full bg-cyan-400/10 blur-3xl" />

        <div className="relative flex items-center justify-between">
          <div className="flex items-center gap-2">
            <div className="grid h-8 w-8 place-items-center rounded-xl bg-white/10 backdrop-blur">
              <Wallet className="h-4 w-4" />
            </div>
            <span className="text-[11px] font-medium uppercase tracking-[0.2em] text-white/70">Caixa disponível</span>
          </div>
          <span className={`flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-semibold backdrop-blur ${
            up ? "bg-emerald-400/15 text-emerald-200" : "bg-rose-400/20 text-rose-200"
          }`}>
            {up ? <TrendingUp className="h-3 w-3" /> : <TrendingDown className="h-3 w-3" />}
            {up ? "+" : ""}{evolutionPct.toFixed(0)}% mês
          </span>
        </div>

        <div className="relative mt-4">
          <div className="font-display text-[2.5rem] font-semibold leading-none tracking-tight tabular-nums sm:text-5xl">
            {brl(monthProfit)}
          </div>
          <div className="mt-2 flex items-center gap-3 text-[11px] text-white/70">
            <span className="inline-flex items-center gap-1"><ArrowUpRight className="h-3 w-3 text-emerald-300" /> {compactBrl(monthIn)}</span>
            <span className="text-white/30">·</span>
            <span className="inline-flex items-center gap-1"><ArrowDownRight className="h-3 w-3 text-rose-300" /> {compactBrl(monthOut)}</span>
          </div>
        </div>

        <div className="relative mt-5 grid grid-cols-3 gap-2">
          <HeroAction onClick={onEntrada} icon={<ArrowUpRight className="h-4 w-4" />} label="Entrada" />
          <HeroAction onClick={onSaida} icon={<ArrowDownRight className="h-4 w-4" />} label="Saída" />
          <HeroAction onClick={onMeta} icon={<Target className="h-4 w-4" />} label="Meta" />
        </div>
      </section>

      {/* CARDS SECUNDÁRIOS */}
      <section className="grid grid-cols-2 gap-3">
        <MiniCard
          tone="emerald"
          icon={<ArrowUpRight className="h-3.5 w-3.5" />}
          label="Entradas"
          value={brl(monthIn)}
          hint="mês atual"
        />
        <MiniCard
          tone="rose"
          icon={<ArrowDownRight className="h-3.5 w-3.5" />}
          label="Saídas"
          value={brl(monthOut)}
          hint="mês atual"
        />
        <MiniCard
          tone={monthProfit >= 0 ? "indigo" : "rose"}
          icon={<Wallet className="h-3.5 w-3.5" />}
          label="Lucro"
          value={brl(monthProfit)}
          hint={`${up ? "+" : ""}${evolutionPct.toFixed(0)}% vs mês anterior`}
        />
        <MiniCard
          tone="teal"
          icon={<Activity className="h-3.5 w-3.5" />}
          label="Operacional hoje"
          value={brl(todayOperational)}
          hint="serviços lançados"
        />
      </section>

      {/* META VISUAL */}
      {metaTarget > 0 && (
        <section className="rounded-2xl border bg-card p-5 shadow-sm">
          <div className="flex items-center justify-between gap-3">
            <div className="min-w-0">
              <p className="text-[11px] font-medium uppercase tracking-[0.18em] text-muted-foreground">Meta do mês</p>
              <h3 className="truncate text-base font-semibold">{metaLabel}</h3>
            </div>
            <div className="text-right">
              <div className="font-display text-2xl font-semibold tabular-nums">{metaPct.toFixed(0)}%</div>
              <div className="text-[10px] text-muted-foreground">atingido</div>
            </div>
          </div>
          <div className="mt-4 h-2.5 overflow-hidden rounded-full bg-secondary">
            <div
              className="h-full rounded-full transition-all"
              style={{
                width: `${Math.max(2, Math.min(100, metaPct))}%`,
                background:
                  metaPct >= 100
                    ? "linear-gradient(90deg, oklch(0.7 0.18 165), oklch(0.62 0.18 160))"
                    : "linear-gradient(90deg, oklch(0.62 0.2 277), oklch(0.62 0.16 200))",
              }}
            />
          </div>
          <div className="mt-2.5 flex items-center justify-between text-[11px] tabular-nums text-muted-foreground">
            <span>Atual <span className="font-semibold text-foreground">{compactBrl(metaCurrent)}</span></span>
            <span>Faltam <span className="font-semibold text-foreground">{compactBrl(remaining)}</span></span>
            <span>Meta <span className="font-semibold text-foreground">{compactBrl(metaTarget)}</span></span>
          </div>
        </section>
      )}

      {/* INSIGHTS */}
      {insights.length > 0 && (
        <section className="space-y-2">
          <p className="px-1 text-[11px] font-semibold uppercase tracking-[0.18em] text-muted-foreground">Insights</p>
          <ul className="space-y-2">
            {insights.slice(0, 4).map((it) => (
              <li
                key={it.id}
                className={`flex items-start gap-3 rounded-2xl border p-3.5 text-sm shadow-sm ${
                  it.tone === "positive"
                    ? "border-emerald-200/70 bg-emerald-50/60"
                    : it.tone === "negative"
                    ? "border-rose-200/70 bg-rose-50/60"
                    : "border-indigo-200/60 bg-indigo-50/50"
                }`}
              >
                <span
                  className={`grid h-8 w-8 shrink-0 place-items-center rounded-xl ${
                    it.tone === "positive"
                      ? "bg-emerald-500/15 text-emerald-700"
                      : it.tone === "negative"
                      ? "bg-rose-500/15 text-rose-700"
                      : "bg-primary/15 text-primary"
                  }`}
                >
                  {it.icon}
                </span>
                <p className="pt-1 leading-snug text-foreground/90">{it.text}</p>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}

function HeroAction({ icon, label, onClick }: { icon: React.ReactNode; label: string; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="flex flex-col items-center justify-center gap-1.5 rounded-2xl border border-white/15 bg-white/10 py-3 text-xs font-semibold text-white backdrop-blur transition active:scale-[0.97] hover:bg-white/15"
    >
      <span className="grid h-7 w-7 place-items-center rounded-full bg-white/15">{icon}</span>
      {label}
    </button>
  );
}

function MiniCard({
  tone, icon, label, value, hint,
}: {
  tone: "emerald" | "rose" | "indigo" | "teal";
  icon: React.ReactNode;
  label: string;
  value: string;
  hint?: string;
}) {
  const styles: Record<string, { dot: string; text: string }> = {
    emerald: { dot: "bg-emerald-500/15 text-emerald-700", text: "text-emerald-700" },
    rose: { dot: "bg-rose-500/15 text-rose-700", text: "text-rose-700" },
    indigo: { dot: "bg-primary/15 text-primary", text: "text-foreground" },
    teal: { dot: "bg-teal-500/15 text-teal-700", text: "text-foreground" },
  };
  const s = styles[tone];
  return (
    <div className="rounded-2xl border bg-card p-4 shadow-sm">
      <div className="flex items-center gap-1.5 text-[10px] font-medium uppercase tracking-wider text-muted-foreground">
        <span className={`grid h-5 w-5 place-items-center rounded-md ${s.dot}`}>{icon}</span>
        {label}
      </div>
      <div className={`mt-2 font-display text-lg font-semibold tabular-nums sm:text-xl ${s.text}`}>{value}</div>
      {hint && <div className="mt-0.5 truncate text-[10px] text-muted-foreground">{hint}</div>}
    </div>
  );
}
