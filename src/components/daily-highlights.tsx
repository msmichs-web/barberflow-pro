import { Crown, Trophy, Users, Target } from "lucide-react";
import { compactBrl, brl } from "@/lib/format";

type Highlight = {
  topToday?: { name: string; avatar_color: string | null; revenue: number } | null;
  topMonth?: { name: string; avatar_color: string | null; revenue: number } | null;
  teamAvgPct: number;
  shopGoalPct: number;
  shopRevenue: number;
  shopTarget: number;
};

function initials(name: string) {
  return name.split(" ").filter(Boolean).slice(0, 2).map((w) => w[0]?.toUpperCase()).join("");
}

export function DailyHighlights(props: Highlight) {
  const { topToday, topMonth, teamAvgPct, shopGoalPct, shopRevenue, shopTarget } = props;

  const items = [
    {
      key: "today",
      tone: "from-amber-400/20 to-orange-500/10 border-amber-200/60",
      icon: <Trophy className="h-4 w-4 text-amber-600" />,
      label: "Top do dia",
      body: topToday ? (
        <PersonRow name={topToday.name} color={topToday.avatar_color} value={brl(topToday.revenue)} />
      ) : <Empty hint="Sem vendas ainda" />,
    },
    {
      key: "month",
      tone: "from-violet-400/20 to-indigo-500/10 border-violet-200/60",
      icon: <Crown className="h-4 w-4 text-violet-600" />,
      label: "Top do mês",
      body: topMonth ? (
        <PersonRow name={topMonth.name} color={topMonth.avatar_color} value={compactBrl(topMonth.revenue)} />
      ) : <Empty hint="—" />,
    },
    {
      key: "team",
      tone: "from-sky-400/20 to-blue-500/10 border-sky-200/60",
      icon: <Users className="h-4 w-4 text-sky-600" />,
      label: "Progresso equipe",
      body: (
        <div>
          <div className="font-num text-lg font-bold tabular-nums">{teamAvgPct.toFixed(0)}%</div>
          <ProgressBar pct={teamAvgPct} tone="sky" />
        </div>
      ),
    },
    {
      key: "shop",
      tone: "from-emerald-400/20 to-emerald-500/10 border-emerald-200/60",
      icon: <Target className="h-4 w-4 text-emerald-600" />,
      label: "Meta empresa",
      body: (
        <div>
          <div className="font-num text-lg font-bold tabular-nums">{shopGoalPct.toFixed(0)}%</div>
          <ProgressBar pct={shopGoalPct} tone="emerald" />
          {shopTarget > 0 && (
            <div className="mt-1 text-[10px] text-muted-foreground tabular-nums">
              {compactBrl(shopRevenue)} / {compactBrl(shopTarget)}
            </div>
          )}
        </div>
      ),
    },
  ];

  return (
    <section>
      <div className="mb-2 flex items-center justify-between">
        <h2 className="text-sm font-semibold">Destaques do dia</h2>
      </div>
      <div className="-mx-1 flex snap-x snap-mandatory gap-3 overflow-x-auto px-1 pb-1 [&::-webkit-scrollbar]:hidden md:grid md:grid-cols-4 md:overflow-visible">
        {items.map((it) => (
          <article
            key={it.key}
            className={`snap-start shrink-0 w-[78%] sm:w-[48%] md:w-auto rounded-2xl border bg-gradient-to-br ${it.tone} p-3.5 shadow-soft`}
          >
            <div className="mb-2 flex items-center gap-2">
              <span className="grid h-7 w-7 place-items-center rounded-lg bg-background/70 shadow-soft">{it.icon}</span>
              <span className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">{it.label}</span>
            </div>
            {it.body}
          </article>
        ))}
      </div>
    </section>
  );
}

function PersonRow({ name, color, value }: { name: string; color: string | null; value: string }) {
  return (
    <div className="flex items-center gap-2">
      <span
        className="grid h-9 w-9 shrink-0 place-items-center rounded-xl text-[11px] font-bold text-white shadow-soft"
        style={{ background: color || "var(--muted-foreground)" }}
      >
        {initials(name)}
      </span>
      <div className="min-w-0 flex-1">
        <div className="truncate text-sm font-semibold">{name}</div>
        <div className="font-num text-sm font-bold tabular-nums text-foreground">{value}</div>
      </div>
    </div>
  );
}

function Empty({ hint }: { hint: string }) {
  return <div className="py-2 text-xs text-muted-foreground">{hint}</div>;
}

function ProgressBar({ pct, tone }: { pct: number; tone: "sky" | "emerald" }) {
  const cls = tone === "sky" ? "from-sky-400 to-indigo-500" : "from-emerald-400 to-emerald-600";
  return (
    <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-background/60">
      <div className={`h-full bg-gradient-to-r ${cls} transition-all`} style={{ width: `${Math.max(2, Math.min(100, pct))}%` }} />
    </div>
  );
}
