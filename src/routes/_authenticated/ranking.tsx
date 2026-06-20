import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Crown, Medal, Sparkles, Trophy, Shield, TrendingUp, Target, Gift, LineChart,
} from "lucide-react";

import { supabase } from "@/integrations/supabase/client";
import { useCurrentShop } from "@/hooks/use-current-shop";
import { compactBrl, brl, startOfWeek, monthRange } from "@/lib/format";

export const Route = createFileRoute("/_authenticated/ranking")({
  component: RankingPage,
});

type Period = "weekly" | "monthly";
type BarberRow = { id: string; name: string; avatar_color: string | null };
type GoalRow = {
  barber_id: string | null;
  target_amount: number;
  period_start: string;
  period_end: string;
};

function initials(name: string) {
  return name.split(" ").filter(Boolean).slice(0, 2).map((w) => w[0]?.toUpperCase()).join("");
}

function tierFor(pos: number, total: number) {
  if (pos === 1) return { label: "Lenda", icon: Crown, cls: "from-amber-400 to-orange-500", text: "text-amber-700" };
  if (pos === 2) return { label: "Mestre", icon: Trophy, cls: "from-slate-300 to-slate-500", text: "text-slate-700" };
  if (pos === 3) return { label: "Veterano", icon: Medal, cls: "from-orange-300 to-orange-600", text: "text-orange-700" };
  if (pos <= Math.max(3, Math.ceil(total / 2))) return { label: "Em ascensão", icon: Sparkles, cls: "from-sky-300 to-indigo-500", text: "text-sky-700" };
  return { label: "Desafiante", icon: Shield, cls: "from-zinc-300 to-zinc-500", text: "text-zinc-700" };
}

function RankingPage() {
  const { data: shop } = useCurrentShop();
  const qc = useQueryClient();
  const [period, setPeriod] = useState<Period>("weekly");

  const { data: barbers = [] } = useQuery({
    queryKey: ["barbers_full", shop?.id],
    enabled: !!shop,
    queryFn: async (): Promise<BarberRow[]> => {
      const { data, error } = await supabase
        .from("barbers").select("id, name, avatar_color")
        .eq("barbershop_id", shop!.id).eq("active", true);
      if (error) throw error;
      return (data as BarberRow[]) ?? [];
    },
  });

  const { since, until, daysElapsed, daysTotal } = useMemo(() => {
    const now = new Date();
    if (period === "weekly") {
      const start = startOfWeek(now);
      const end = new Date(start); end.setDate(end.getDate() + 7);
      const elapsed = Math.min(7, Math.max(1, Math.floor((now.getTime() - start.getTime()) / 86400000) + 1));
      return { since: start, until: end, daysElapsed: elapsed, daysTotal: 7 };
    }
    const { start, end } = monthRange(now);
    const totalDays = Math.round((end.getTime() - start.getTime()) / 86400000);
    const elapsed = Math.min(totalDays, Math.max(1, now.getDate()));
    return { since: start, until: end, daysElapsed: elapsed, daysTotal: totalDays };
  }, [period]);

  const { data: tx = [] } = useQuery({
    queryKey: ["ranking", shop?.id, period],
    enabled: !!shop,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("transactions")
        .select("barber_id, amount, occurred_at")
        .eq("barbershop_id", shop!.id)
        .gte("occurred_at", since.toISOString())
        .lt("occurred_at", until.toISOString());
      if (error) throw error;
      return data;
    },
  });

  const { data: goals = [] } = useQuery({
    queryKey: ["ranking_goals", shop?.id, since.toISOString()],
    enabled: !!shop,
    queryFn: async (): Promise<GoalRow[]> => {
      const today = new Date().toISOString().slice(0, 10);
      const { data, error } = await supabase
        .from("goals")
        .select("barber_id, target_amount, period_start, period_end")
        .eq("barbershop_id", shop!.id)
        .lte("period_start", today)
        .gte("period_end", today);
      if (error) throw error;
      return (data as GoalRow[]) ?? [];
    },
  });

  // Bônus reais por conquistas no período selecionado
  const { data: achRows = [] } = useQuery({
    queryKey: ["ranking_ach", shop?.id, since.toISOString(), until.toISOString()],
    enabled: !!shop,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("achievements")
        .select("barber_id, prize_amount, earned_at")
        .eq("barbershop_id", shop!.id)
        .gte("earned_at", since.toISOString())
        .lt("earned_at", until.toISOString());
      if (error) throw error;
      return data as { barber_id: string; prize_amount: number | null; earned_at: string }[];
    },
  });

  useEffect(() => {
    if (!shop) return;
    const ch = supabase
      .channel(`tx-${shop.id}`)
      .on("postgres_changes",
        { event: "*", schema: "public", table: "transactions", filter: `barbershop_id=eq.${shop.id}` },
        () => {
          qc.invalidateQueries({ queryKey: ["ranking"] });
          qc.invalidateQueries({ queryKey: ["ranking_goals"] });
          qc.invalidateQueries({ queryKey: ["ranking_ach"] });
        })
      .on("postgres_changes",
        { event: "*", schema: "public", table: "goals", filter: `barbershop_id=eq.${shop.id}` },
        () => { qc.invalidateQueries({ queryKey: ["ranking_goals"] }); })
      .on("postgres_changes",
        { event: "*", schema: "public", table: "achievements", filter: `barbershop_id=eq.${shop.id}` },
        () => { qc.invalidateQueries({ queryKey: ["ranking_ach"] }); })
      .subscribe();
    return () => { supabase.removeChannel(ch); };
  }, [shop, qc]);

  const ranking = useMemo(() => {
    const rev = new Map<string, number>();
    for (const t of tx) rev.set(t.barber_id, (rev.get(t.barber_id) || 0) + Number(t.amount));

    // soma metas por barbeiro (caso haja mais de uma ativa)
    const goalMap = new Map<string, number>();
    for (const g of goals) {
      if (!g.barber_id) continue;
      goalMap.set(g.barber_id, (goalMap.get(g.barber_id) || 0) + Number(g.target_amount || 0));
    }

    // bônus real por conquistas no período
    const bonusMap = new Map<string, number>();
    for (const a of achRows) {
      bonusMap.set(a.barber_id, (bonusMap.get(a.barber_id) || 0) + Number(a.prize_amount || 0));
    }

    return barbers
      .map((b) => {
        const total = rev.get(b.id) || 0;
        const target = goalMap.get(b.id) || 0;
        const pct = target > 0 ? (total / target) * 100 : 0;
        const remaining = Math.max(0, target - total);
        const projection = daysElapsed > 0 ? (total / daysElapsed) * daysTotal : 0;
        const bonus = bonusMap.get(b.id) || 0;
        return { ...b, total, target, pct, remaining, projection, bonus };
      })
      .sort((a, b) => b.total - a.total);
  }, [tx, goals, achRows, barbers, daysElapsed, daysTotal]);

  const [first, second, third] = ranking;
  const rest = ranking.slice(3);
  const topRevenue = first?.total ?? 0;

  return (
    <div className="space-y-6">
      <header className="flex items-start justify-between gap-4">
        <div>
          <p className="text-[11px] font-medium uppercase tracking-[0.18em] text-muted-foreground">Arena</p>
          <h1 className="font-display text-2xl font-semibold tracking-tight md:text-3xl">
            Ranking {period === "weekly" ? "Semanal" : "Mensal"}
          </h1>
        </div>
        <div className="flex shrink-0 rounded-full border bg-card p-1 text-[11px] font-semibold">
          {(["weekly", "monthly"] as const).map((p) => (
            <button
              key={p}
              onClick={() => setPeriod(p)}
              className={`rounded-full px-4 py-1.5 uppercase tracking-wide transition ${
                period === p ? "bg-primary text-primary-foreground" : "text-muted-foreground"
              }`}
            >
              {p === "weekly" ? "Semanal" : "Mensal"}
            </button>
          ))}
        </div>
      </header>

      {ranking.length === 0 ? (
        <div className="rounded-2xl border border-dashed p-8 text-center text-sm text-muted-foreground">
          Sem profissionais ativos ainda.
        </div>
      ) : (
        <>
          {/* MVP card */}
          {first && (
            <section className="relative overflow-hidden rounded-2xl border bg-gradient-to-br from-amber-500/15 via-orange-500/10 to-rose-500/10 p-5 shadow-elevated animate-fade-in">
              <div className="absolute -right-8 -top-8 grid h-32 w-32 place-items-center rounded-full bg-amber-400/20">
                <Crown className="h-16 w-16 text-amber-500/30" />
              </div>
              <div className="relative flex items-center gap-4">
                <div className="relative">
                  <div
                    className="grid h-16 w-16 place-items-center rounded-2xl font-display text-lg font-bold text-white shadow-elevated"
                    style={{ background: first.avatar_color || "var(--gold)" }}
                  >
                    {initials(first.name)}
                  </div>
                  <span className="absolute -top-1.5 -right-1.5 grid h-6 w-6 place-items-center rounded-full bg-gradient-to-br from-amber-400 to-orange-500 text-white shadow">
                    <Crown className="h-3.5 w-3.5" />
                  </span>
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2">
                    <span className="rounded-full bg-amber-500/20 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-amber-700">
                      MVP {period === "weekly" ? "da semana" : "do mês"}
                    </span>
                  </div>
                  <div className="mt-1 truncate font-display text-xl font-semibold">{first.name}</div>
                  <div className="text-xs text-muted-foreground">
                    Meta: {brl(first.target)} · Atual: {brl(first.total)} · {first.pct.toFixed(0)}% atingido
                  </div>
                </div>
                <div className="text-right">
                  <div className="font-display text-2xl font-bold tabular-nums">{compactBrl(first.total)}</div>
                  <div className="text-[10px] uppercase tracking-wider text-muted-foreground">Faturamento</div>
                </div>
              </div>

              {/* Barra de meta */}
              <div className="relative mt-4">
                <div className="mb-1 flex items-center justify-between text-[11px] text-muted-foreground">
                  <span className="flex items-center gap-1"><Target className="h-3 w-3 text-amber-500" /> Meta atingida</span>
                  <span className="tabular-nums">{first.pct.toFixed(0)}%</span>
                </div>
                <div className="h-2 overflow-hidden rounded-full bg-background/60">
                  <div
                    className="h-full bg-gradient-to-r from-amber-400 to-orange-500 transition-all"
                    style={{ width: `${Math.min(100, first.pct)}%` }}
                  />
                </div>
                <div className="mt-2 flex items-center justify-between text-[11px]">
                  <span className="text-muted-foreground">Faltam <span className="font-semibold tabular-nums text-foreground">{brl(first.remaining)}</span></span>
                  <span className="flex items-center gap-1 text-emerald-700">
                    <Gift className="h-3 w-3" /> Bônus atual: <span className="font-semibold tabular-nums">{brl(first.bonus)}</span>
                  </span>
                </div>
                <div className="mt-1 flex items-center gap-1 text-[10px] text-muted-foreground">
                  <LineChart className="h-3 w-3" /> Previsão de fechamento: <span className="tabular-nums">{brl(first.projection)}</span>
                </div>
              </div>
            </section>
          )}

          {/* Podium */}
          <div className="grid grid-cols-3 items-end gap-2 pt-2">
            <PodiumItem barber={second} place={2} />
            <PodiumItem barber={first} place={1} />
            <PodiumItem barber={third} place={3} />
          </div>

          {/* Demais competidores */}
          {rest.length > 0 && (
            <ul className="space-y-2">
              {rest.map((b, idx) => {
                const pos = idx + 4;
                const tier = tierFor(pos, ranking.length);
                const gap = topRevenue > 0 ? (b.total / topRevenue) * 100 : 0;
                return (
                  <li
                    key={b.id}
                    className="group rounded-2xl border bg-card p-3 transition hover:border-gold/50 hover:shadow-sm animate-fade-in"
                  >
                    <div className="flex items-center gap-3">
                      <span className="grid h-7 w-7 shrink-0 place-items-center rounded-lg bg-secondary text-xs font-bold tabular-nums">
                        {pos}
                      </span>
                      <div
                        className="grid h-11 w-11 shrink-0 place-items-center rounded-xl text-xs font-bold text-white"
                        style={{ background: b.avatar_color || "var(--muted-foreground)" }}
                      >
                        {initials(b.name)}
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-1.5">
                          <span className="truncate text-sm font-semibold">{b.name}</span>
                          <span className={`hidden items-center gap-0.5 rounded-full bg-gradient-to-r ${tier.cls} px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wider text-white sm:inline-flex`}>
                            <tier.icon className="h-2.5 w-2.5" /> {tier.label}
                          </span>
                        </div>
                        <div className="mt-0.5 flex items-center gap-2.5 text-[10px] text-muted-foreground">
                          <span className="flex items-center gap-0.5"><Target className="h-2.5 w-2.5 text-amber-500" /> {brl(b.target)}</span>
                          <span className="tabular-nums">{b.pct.toFixed(0)}%</span>
                          {b.bonus > 0 && (
                            <span className="flex items-center gap-0.5 text-emerald-600"><Gift className="h-2.5 w-2.5" /> {brl(b.bonus)}</span>
                          )}
                        </div>
                      </div>
                      <div className="text-right">
                        <div className="text-sm font-bold tabular-nums">{compactBrl(b.total)}</div>
                        {gap > 0 && gap < 100 && (
                          <div className="flex items-center justify-end gap-0.5 text-[10px] text-muted-foreground">
                            <TrendingUp className="h-2.5 w-2.5" /> {gap.toFixed(0)}% do líder
                          </div>
                        )}
                      </div>
                    </div>
                    {/* Barra de progresso da meta */}
                    <div className="mt-2.5 h-1 overflow-hidden rounded-full bg-secondary">
                      <div
                        className="h-full bg-gradient-to-r from-sky-400 to-indigo-500 transition-all"
                        style={{ width: `${Math.min(100, b.pct)}%` }}
                      />
                    </div>
                    <div className="mt-1 flex items-center justify-between text-[10px] text-muted-foreground">
                      <span>Faltam <span className="tabular-nums text-foreground">{brl(b.remaining)}</span></span>
                      <span className="flex items-center gap-0.5"><LineChart className="h-2.5 w-2.5" /> Prev. {compactBrl(b.projection)}</span>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}

          {/* Resumo da equipe */}
          <section className="rounded-2xl border bg-card p-4">
            <div className="mb-3 flex items-center justify-between">
              <span className="text-[11px] font-medium uppercase tracking-wider text-muted-foreground">Performance da equipe</span>
              <span className="flex items-center gap-1 text-sm font-bold text-amber-600">
                <Target className="h-4 w-4" /> {(() => {
                  const totalTarget = ranking.reduce((s, b) => s + b.target, 0);
                  const totalRev = ranking.reduce((s, b) => s + b.total, 0);
                  const pct = totalTarget > 0 ? (totalRev / totalTarget) * 100 : 0;
                  return `${pct.toFixed(0)}%`;
                })()}
              </span>
            </div>
            <div className="grid grid-cols-3 gap-2 text-center">
              <Stat label="Faturado" value={compactBrl(ranking.reduce((s, b) => s + b.total, 0))} icon={TrendingUp} color="text-emerald-500" />
              <Stat label="Meta total" value={compactBrl(ranking.reduce((s, b) => s + b.target, 0))} icon={Target} color="text-amber-500" />
              <Stat label="Bônus total" value={compactBrl(ranking.reduce((s, b) => s + b.bonus, 0))} icon={Gift} color="text-violet-500" />
            </div>
          </section>
        </>
      )}
    </div>
  );
}

function Stat({ label, value, icon: Icon, color }: {
  label: string; value: string | number; icon: React.ComponentType<{ className?: string }>; color: string;
}) {
  return (
    <div className="rounded-xl border bg-background/40 p-3">
      <Icon className={`mx-auto h-4 w-4 ${color}`} />
      <div className="mt-1 font-display text-base font-semibold tabular-nums">{value}</div>
      <div className="text-[10px] uppercase tracking-wider text-muted-foreground">{label}</div>
    </div>
  );
}

function PodiumItem({
  barber, place,
}: {
  barber: { id: string; name: string; total: number; pct: number; target: number; avatar_color: string | null } | undefined;
  place: 1 | 2 | 3;
}) {
  if (!barber) return <div />;
  const isFirst = place === 1;
  const ringCls = place === 1 ? "ring-4 ring-amber-400" : place === 2 ? "ring-2 ring-slate-300" : "ring-2 ring-orange-400";
  const badgeBg = place === 1 ? "bg-gradient-to-br from-amber-400 to-orange-500" : place === 2 ? "bg-gradient-to-br from-slate-300 to-slate-500" : "bg-gradient-to-br from-orange-300 to-orange-600";
  return (
    <div className={`flex flex-col items-center ${isFirst ? "-mt-4" : ""} animate-fade-in`}>
      <div className="relative">
        {isFirst && (
          <Crown className="absolute left-1/2 -top-5 z-10 h-6 w-6 -translate-x-1/2 text-amber-500" fill="currentColor" />
        )}
        <div
          className={`grid place-items-center rounded-full font-display font-bold text-white ${ringCls} ${
            isFirst ? "h-24 w-24 text-xl" : "h-16 w-16 text-sm"
          }`}
          style={{ background: barber.avatar_color || "var(--gold)" }}
        >
          {initials(barber.name)}
        </div>
        <span
          className={`absolute -bottom-1 right-0 grid h-7 w-7 place-items-center rounded-full text-[11px] font-bold text-white shadow ${badgeBg}`}
        >
          {place}
        </span>
      </div>
      <div className="mt-3 truncate text-center text-sm font-semibold">{barber.name.split(" ")[0]}</div>
      <div className={`font-display font-bold tabular-nums ${isFirst ? "text-lg" : "text-sm"}`}>
        {compactBrl(barber.total)}
      </div>
      <div className="mt-0.5 flex items-center gap-1.5 text-[10px] text-muted-foreground">
        <span className="flex items-center gap-0.5"><Target className="h-2.5 w-2.5 text-amber-500" /> {barber.pct.toFixed(0)}%</span>
      </div>
    </div>
  );
}
