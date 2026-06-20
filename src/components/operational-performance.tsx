import { useMemo } from "react";
import { Target, Trophy, BarChart3 } from "lucide-react";
import { compactBrl } from "@/lib/format";
import { GoalsEvolutionChart } from "./goals-evolution-chart";
import { TeamRankingList, type TeamRankRow } from "./team-ranking-list";

type Tx = { barber_id: string; amount: number; occurred_at: string };
type Barber = { id: string; name: string; avatar_color: string | null };
type Goal = {
  id: string;
  barber_id: string | null;
  metric_type_id: string | null;
  target_amount: number;
  current_value: number;
  period_start: string;
};

export function OperationalPerformance({
  monthTx,
  barbers,
  activeGoals,
  periodStart,
  revenueMetricId,
  monthTarget,
  monthRevenue,
}: {
  monthTx: Tx[];
  barbers: Barber[];
  activeGoals: Goal[];
  periodStart: string;
  revenueMetricId: string | null;
  monthTarget: number;
  monthRevenue: number;
}) {
  const monthGoals = useMemo(
    () => activeGoals.filter((g) => g.period_start === periodStart),
    [activeGoals, periodStart],
  );

  const reached = useMemo(() => {
    const list = monthGoals.filter((g) => Number(g.target_amount) > 0);
    const hit = list.filter(
      (g) => Number(g.current_value) >= Number(g.target_amount),
    ).length;
    return { hit, total: list.length };
  }, [monthGoals]);

  const avgPct = useMemo(() => {
    const list = monthGoals.filter((g) => Number(g.target_amount) > 0);
    if (list.length === 0) return 0;
    return (
      list.reduce(
        (s, g) =>
          s +
          Math.min(
            100,
            (Number(g.current_value) / Number(g.target_amount)) * 100,
          ),
        0,
      ) / list.length
    );
  }, [monthGoals]);

  const rankingRows: TeamRankRow[] = useMemo(() => {
    const targetByBarber = new Map<string, number>();
    for (const g of monthGoals) {
      if (!g.barber_id) continue;
      if (
        revenueMetricId &&
        g.metric_type_id !== null &&
        g.metric_type_id !== revenueMetricId
      )
        continue;
      targetByBarber.set(
        g.barber_id,
        (targetByBarber.get(g.barber_id) ?? 0) + Number(g.target_amount || 0),
      );
    }
    const revByBarber = new Map<string, number>();
    const apptByBarber = new Map<string, number>();
    for (const t of monthTx) {
      revByBarber.set(
        t.barber_id,
        (revByBarber.get(t.barber_id) ?? 0) + Number(t.amount || 0),
      );
      apptByBarber.set(
        t.barber_id,
        (apptByBarber.get(t.barber_id) ?? 0) + 1,
      );
    }
    return barbers
      .map((b) => ({
        id: b.id,
        name: b.name,
        avatar_color: b.avatar_color,
        revenue: revByBarber.get(b.id) ?? 0,
        target: targetByBarber.get(b.id) ?? 0,
        appointments: apptByBarber.get(b.id) ?? 0,
      }))
      .filter((r) => r.revenue > 0 || r.target > 0);
  }, [monthGoals, monthTx, barbers, revenueMetricId]);

  const chartTx = useMemo(
    () => monthTx.map((t) => ({ amount: t.amount, occurred_at: t.occurred_at })),
    [monthTx],
  );

  return (
    <section className="space-y-3">
      <div className="flex items-end justify-between gap-3">
        <div className="min-w-0">
          <p className="text-[11px] font-medium uppercase tracking-[0.18em] text-muted-foreground">
            Operacional
          </p>
          <h2 className="text-base font-semibold">Performance</h2>
        </div>
        <span className="shrink-0 text-[10px] uppercase tracking-wider text-muted-foreground">
          Conta nas metas
        </span>
      </div>

      <div className="grid grid-cols-3 gap-2.5">
        <MiniStat
          icon={<Trophy className="h-3.5 w-3.5" />}
          label="Metas batidas"
          value={`${reached.hit}/${reached.total}`}
        />
        <MiniStat
          icon={<BarChart3 className="h-3.5 w-3.5" />}
          label="Evolução média"
          value={`${avgPct.toFixed(0)}%`}
        />
        <MiniStat
          icon={<Target className="h-3.5 w-3.5" />}
          label="Faturamento"
          value={compactBrl(monthRevenue)}
          hint={monthTarget > 0 ? `meta ${compactBrl(monthTarget)}` : undefined}
        />
      </div>

      <GoalsEvolutionChart
        transactions={chartTx}
        monthTarget={monthTarget}
        monthRevenue={monthRevenue}
      />

      {rankingRows.length > 0 && (
        <div>
          <div className="mb-2 px-1 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
            Ranking do mês
          </div>
          <TeamRankingList rows={rankingRows} />
        </div>
      )}
    </section>
  );
}

function MiniStat({
  icon,
  label,
  value,
  hint,
}: {
  icon: React.ReactNode;
  label: string;
  value: string;
  hint?: string;
}) {
  return (
    <div className="rounded-2xl border bg-card p-3 shadow-sm">
      <div className="flex items-center gap-1 text-[9px] font-medium uppercase tracking-wider text-muted-foreground">
        <span className="grid h-4 w-4 place-items-center rounded-md bg-secondary text-foreground/70">
          {icon}
        </span>
        <span className="truncate">{label}</span>
      </div>
      <div className="mt-1.5 font-display text-base font-semibold tabular-nums md:text-lg">
        {value}
      </div>
      {hint && (
        <div className="mt-0.5 truncate text-[10px] text-muted-foreground">
          {hint}
        </div>
      )}
    </div>
  );
}
