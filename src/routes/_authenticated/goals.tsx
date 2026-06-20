import { createFileRoute } from "@tanstack/react-router";
import { useMemo, useState, lazy, Suspense } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import {
  Plus, Target, Trophy, Flame, Zap, Crown, Users,
  Trash2, Sparkles, Gift, Pencil, ChevronRight,
  TrendingUp, TrendingDown, CheckCircle2, AlertTriangle,
  ChevronDown, Wallet, Info, X, ArrowLeft, Bell,
  ShoppingBag, Tag, BarChart3,
} from "lucide-react";

import { supabase } from "@/integrations/supabase/client";
import { useCurrentShop } from "@/hooks/use-current-shop";
import { useAuth } from "@/hooks/use-auth";
import { brl, compactBrl, monthRange, businessDaysBetween } from "@/lib/format";
import type { MetricType, Barber, Goal } from "./-goals/types";
import { todayISO } from "./-goals/types";
import { GoalsEvolutionChart } from "@/components/goals-evolution-chart";
import { TeamRankingList } from "@/components/team-ranking-list";
import { useRealtimeSync } from "@/hooks/use-realtime-sync";

const GoalModal = lazy(() => import("./-goals/goal-modal"));
const EditGoalModal = lazy(() => import("./-goals/edit-goal-modal"));
const CampaignsSelector = lazy(() => import("./-goals/campaigns"));

export const Route = createFileRoute("/_authenticated/goals")({
  component: GoalsPage,
});




const fmt = (n: number, unit: MetricType["unit"]) =>
  unit === "count" ? `${Math.round(n)}` : brl(n);


function tierFor(pct: number) {
  if (pct >= 100) return { label: "Lendário", color: "from-amber-400 to-amber-600", icon: Crown };
  if (pct >= 75)  return { label: "Mestre",   color: "from-emerald-400 to-emerald-600", icon: Trophy };
  if (pct >= 50)  return { label: "Avançado", color: "from-sky-400 to-sky-600", icon: Zap };
  if (pct >= 25)  return { label: "Em ritmo", color: "from-violet-400 to-violet-600", icon: Flame };
  return { label: "Começando", color: "from-zinc-400 to-zinc-600", icon: Sparkles };
}

function GoalsPage() {
  const { data: shop } = useCurrentShop();
  const { user } = useAuth();
  const qc = useQueryClient();
  const [selected, setSelected] = useState<"shop" | string>("shop");
  const [modalOpen, setModalOpen] = useState(false);
  const [editGoal, setEditGoal] = useState<Goal | null>(null);
  const [showCampaigns, setShowCampaigns] = useState(false);
  const [salaryDetailOpen, setSalaryDetailOpen] = useState(false);

  const { start } = useMemo(() => monthRange(), []);
  const monthLabel = start.toLocaleDateString("pt-BR", { month: "long", year: "numeric" });

  const isOwner = !!shop && !!user && shop.owner_id === user.id;
  useRealtimeSync(shop?.id);

  const { data: metricTypes = [] } = useQuery({
    queryKey: ["metric_types_active", shop?.id],
    enabled: !!shop,
    queryFn: async (): Promise<MetricType[]> => {
      const { data, error } = await supabase
        .from("metric_types").select("id, key, name, unit")
        .eq("barbershop_id", shop!.id).eq("active", true).order("sort_order");
      if (error) throw error;
      return data as MetricType[];
    },
  });

  const { data: allBarbers = [] } = useQuery({
    queryKey: ["barbers", shop?.id],
    enabled: !!shop,
    queryFn: async (): Promise<Barber[]> => {
      const { data, error } = await supabase
        .from("barbers").select("id, name, avatar_color, commission_pct, commission_rates, profile_id")
        .eq("barbershop_id", shop!.id).eq("active", true).order("name");
      if (error) throw error;
      return data as Barber[];
    },
  });

  const myBarber = useMemo(() => allBarbers.find((b) => b.profile_id === user?.id) ?? null, [allBarbers, user?.id]);
  const barbers = useMemo(() => (isOwner ? allBarbers : myBarber ? [myBarber] : []), [isOwner, allBarbers, myBarber]);

  // Force barber-only view for non-owners
  useMemo(() => {
    if (!isOwner && myBarber && selected !== myBarber.id) {
      setSelected(myBarber.id);
    }
  }, [isOwner, myBarber, selected]);

  const { data: allGoals = [] } = useQuery({
    queryKey: ["goals_all", shop?.id],
    enabled: !!shop,
    queryFn: async (): Promise<Goal[]> => {
      const { data, error } = await supabase
        .from("goals")
        .select("id, barber_id, metric_type_id, target_amount, current_value, period_start, period_end, type, title, bonus_amount")
        .eq("barbershop_id", shop!.id)
        .order("period_start", { ascending: false });
      if (error) throw error;
      return (data as Goal[]) ?? [];
    },
  });

  const { start: monthStart } = useMemo(() => monthRange(), []);
  const monthStartISO = monthStart.toISOString().slice(0, 10);
  const monthEndISO = new Date(monthStart.getFullYear(), monthStart.getMonth() + 1, 0).toISOString().slice(0, 10);

  const { data: monthTx = [] } = useQuery({
    queryKey: ["tx_month_by_barber", shop?.id, monthStartISO],
    enabled: !!shop,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("transactions")
        .select("barber_id, amount, metric_type_id, occurred_at")
        .eq("barbershop_id", shop!.id)
        .gte("occurred_at", monthStart.toISOString())
        .lte("occurred_at", monthEndISO + "T23:59:59");
      if (error) throw error;
      return (data ?? []) as { barber_id: string; amount: number; metric_type_id: string | null; occurred_at: string }[];
    },
  });

  // Série para o gráfico de evolução (últimos 6 meses)
  const chartSince = useMemo(() => {
    const d = new Date(); d.setMonth(d.getMonth() - 5); d.setDate(1); d.setHours(0, 0, 0, 0);
    return d.toISOString();
  }, []);
  const { data: chartTx = [] } = useQuery({
    queryKey: ["goals_chart_tx", shop?.id, chartSince],
    enabled: !!shop,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("transactions")
        .select("amount, occurred_at, barber_id")
        .eq("barbershop_id", shop!.id)
        .gte("occurred_at", chartSince);
      if (error) throw error;
      return (data ?? []) as { amount: number; occurred_at: string; barber_id: string }[];
    },
  });


  const { data: monthAch = [] } = useQuery({
    queryKey: ["goals_month_ach", shop?.id, monthStartISO],
    enabled: !!shop,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("achievements")
        .select("id, badge_key, badge_name, prize_amount, barber_id, paid_at")
        .eq("barbershop_id", shop!.id)
        .gte("earned_at", monthStart.toISOString())
        .lt("earned_at", new Date(monthStart.getFullYear(), monthStart.getMonth() + 1, 1).toISOString());
      if (error) throw error;
      const rows = (data ?? []) as { id: string; badge_key: string; badge_name: string; prize_amount: number | null; barber_id: string; paid_at: string | null }[];
      return rows.filter((a) => a.badge_key !== "goal_100" && a.badge_key !== "goal_120");
    },
  });

  const today = todayISO();
  const shopGoals = allGoals.filter((g) => g.barber_id === null && g.type !== "campaign");
  const teamGoals = allGoals.filter((g) => g.barber_id !== null && g.type !== "campaign");
  const campaigns = allGoals.filter((g) => g.type === "campaign");

  const salaries = useMemo(() => {
    const revMt = metricTypes.find((m) => m.key === "revenue");
    const revenueByBarber = new Map<string, number>();
    // Faturamento p/ comissão = transações sem categoria específica OU marcadas como "revenue".
    // Transações marcadas para outras métricas BRL (ex.: Produtos) entram só na comissão daquela métrica.
    for (const t of monthTx) {
      const isRevenueTx = !t.metric_type_id || t.metric_type_id === revMt?.id;
      if (!isRevenueTx) continue;
      revenueByBarber.set(t.barber_id, (revenueByBarber.get(t.barber_id) ?? 0) + Number(t.amount || 0));
    }


    return barbers.map((b) => {
      const revenue = revenueByBarber.get(b.id) ?? 0;

      const rates = (b.commission_rates ?? {}) as Record<string, number>;
      const pctRevenue = rates.revenue ?? b.commission_pct ?? 50;
      const commissionRows: { label: string; value: number; pct: number; base: number }[] = [
        { label: revMt?.name ?? "Faturamento", value: (revenue * pctRevenue) / 100, pct: pctRevenue, base: revenue },
      ];
      for (const mt of metricTypes) {
        if (mt.key === "revenue" || mt.unit !== "BRL") continue;
        const pct = rates[mt.key] ?? b.commission_pct ?? 50;
        const g = teamGoals.find((x) => x.barber_id === b.id && x.metric_type_id === mt.id);
        const base = Number(g?.current_value ?? 0);
        if (base <= 0) continue;
        commissionRows.push({ label: mt.name, value: (base * pct) / 100, pct, base });
      }
      const commissionTotal = commissionRows.reduce((s, r) => s + r.value, 0);

      const myGoals = teamGoals.filter((g) => g.barber_id === b.id && g.period_start <= today && g.period_end >= today);
      const metaBonusGoals = myGoals.filter((g) => Number(g.target_amount) > 0 && Number(g.current_value || 0) >= Number(g.target_amount));
      const metaBonus = metaBonusGoals.reduce((s, g) => s + Number(g.bonus_amount || 0), 0);

      const myAch = monthAch.filter((a) => a.barber_id === b.id);
      const pendingAch = myAch.filter((a) => !a.paid_at);
      const prizesPending = pendingAch.reduce((s, a) => s + Number(a.prize_amount || 0), 0);
      const prizesPaid = myAch.filter((a) => a.paid_at).reduce((s, a) => s + Number(a.prize_amount || 0), 0);

      // Projeção se bater 100% de todas as metas ativas.
      // Parte da comissão atual e soma o delta até o alvo de cada meta,
      // garantindo que nunca fique abaixo do que já foi realizado.
      let commissionAt100 = commissionTotal;
      const revenueGoal = myGoals.find((g) => metricTypes.find((m) => m.id === g.metric_type_id)?.key === "revenue");
      if (revenueGoal) {
        const tgt = Number(revenueGoal.target_amount) || 0;
        if (tgt > revenue) commissionAt100 += ((tgt - revenue) * pctRevenue) / 100;
      }
      for (const g of myGoals) {
        const mt = metricTypes.find((m) => m.id === g.metric_type_id);
        if (!mt || mt.key === "revenue" || mt.unit !== "BRL") continue;
        const pct = rates[mt.key] ?? b.commission_pct ?? 50;
        const cur = Number(g.current_value || 0);
        const tgt = Number(g.target_amount) || 0;
        if (tgt > cur) commissionAt100 += ((tgt - cur) * pct) / 100;
      }
      const totalBonusAt100 = myGoals.reduce((s, g) => s + Number(g.bonus_amount || 0), 0);
      const salaryAt100 = commissionAt100 + totalBonusAt100 + prizesPending;

      const total = commissionTotal + metaBonus + prizesPending;
      return { barber: b, revenue, commissionRows, commissionTotal, commissionAt100, totalBonusAt100, metaBonus, metaBonusGoals, prizesPending, prizesPaid, pendingAchIds: pendingAch.map((a) => a.id), total, salaryAt100, hasActiveGoals: myGoals.length > 0 };
    });
  }, [barbers, monthTx, metricTypes, teamGoals, today, monthAch]);

  const paySalary = useMutation({
    mutationFn: async (input: { s: typeof salaries[number]; amount: number }) => {
      const { s, amount } = input;
      if (amount <= 0) throw new Error("Valor inválido");
      const desc = `${s.barber.name} · Salário (comissão ${brl(s.commissionTotal)}${s.metaBonus > 0 ? ` + meta ${brl(s.metaBonus)}` : ""}${s.prizesPending > 0 ? ` + premiações ${brl(s.prizesPending)}` : ""})`;
      const { data: cf, error: e1 } = await supabase.from("cash_flow").insert({
        barbershop_id: shop!.id,
        type: "out",
        category: "Salário",
        amount,
        description: desc,
        date: today,
      }).select("id").single();
      if (e1) throw e1;
      if (s.pendingAchIds.length > 0) {
        const { error: e2 } = await supabase.from("achievements")
          .update({ paid_at: new Date().toISOString(), paid_cash_flow_id: cf.id })
          .in("id", s.pendingAchIds);
        if (e2) throw e2;
      }
    },
    onSuccess: () => {
      toast.success("Salário pago");
      qc.invalidateQueries({ queryKey: ["goals_month_ach"] });
      qc.invalidateQueries({ queryKey: ["month_ach"] });
      qc.invalidateQueries({ queryKey: ["cash_today"] });
      qc.invalidateQueries({ queryKey: ["cash_month"] });
    },
    onError: (e) => toast.error(e instanceof Error ? e.message : "Erro"),
  });

  const handlePay = (s: typeof salaries[number]) => {
    const suggested = s.total.toFixed(2).replace(".", ",");
    const input = window.prompt(`Confirme o valor a pagar para ${s.barber.name} (sugerido):`, suggested);
    if (input == null) return;
    const amount = Number(input.replace(/\./g, "").replace(",", "."));
    if (!Number.isFinite(amount) || amount <= 0) {
      toast.error("Valor inválido");
      return;
    }
    paySalary.mutate({ s, amount });
  };

  const remove = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from("goals").delete().eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => { toast.success("Meta removida"); qc.invalidateQueries({ queryKey: ["goals_all"] }); qc.invalidateQueries({ queryKey: ["goals"] }); },
  });

  const isShopView = selected === "shop";
  const selectedBarber = !isShopView ? barbers.find((b) => b.id === selected) ?? null : null;
  const selectedSalary = !isShopView ? salaries.find((s) => s.barber.id === selected) ?? null : null;

  const activeShopGoals = shopGoals.filter((g) => g.period_start <= today && g.period_end >= today);
  const activeAllTeam = teamGoals.filter((g) => g.period_start <= today && g.period_end >= today);

  const visibleGoals = isShopView
    ? activeShopGoals
    : activeAllTeam.filter((g) => g.barber_id === selected);

  // Shop-wide indicators
  const shopRevenue = monthTx.reduce((s, t) => s + Number(t.amount || 0), 0);
  const totalSalary = salaries.reduce((s, x) => s + x.total, 0);
  const totalActive = [...activeShopGoals, ...activeAllTeam].length;
  const totalDone = [...activeShopGoals, ...activeAllTeam].filter(
    (g) => Number(g.target_amount) > 0 && Number(g.current_value || 0) >= Number(g.target_amount),
  ).length;
  // Ranking by active goals progress (avg % across barber's active goals)
  const topBarbers = barbers
    .map((b) => {
      const gs = activeAllTeam.filter((g) => g.barber_id === b.id);
      let sumPct = 0;
      let count = 0;
      let achieved = 0;
      for (const g of gs) {
        const tgt = Number(g.target_amount) || 0;
        const cur = Number(g.current_value || 0);
        if (tgt > 0) {
          sumPct += Math.min(100, (cur / tgt) * 100);
          count++;
        }
        const mt = metricTypes.find((m) => m.id === g.metric_type_id);
        if (mt?.unit === "BRL") achieved += cur;
      }
      const avgPct = count > 0 ? sumPct / count : 0;
      return { barber: b, pct: avgPct, achieved, goals: gs.length };
    })
    .filter((t) => t.goals > 0)
    .sort((a, b) => b.pct - a.pct)
    .slice(0, 3);

  // Métricas para o Hero compacto
  const heroData = useMemo(() => {
    const revMtId = metricTypes.find((m) => m.key === "revenue")?.id;
    const now = new Date();
    const monthEnd = new Date(monthStart.getFullYear(), monthStart.getMonth() + 1, 0);
    const daysInMonth = monthEnd.getDate();
    const dayOfMonth = Math.max(1, now.getDate());
    const daysLeft = Math.max(0, daysInMonth - dayOfMonth);

    const prevStart = new Date(monthStart); prevStart.setMonth(prevStart.getMonth() - 1);
    const prevEnd = new Date(monthStart.getFullYear(), monthStart.getMonth(), 0);
    const prevStartISO = prevStart.toISOString();
    const prevEndISO = prevEnd.toISOString().slice(0, 10) + "T23:59:59";

    if (isShopView) {
      const revenue = monthTx.reduce((s, t) => s + Number(t.amount || 0), 0);
      // Meta empresa: usa meta da loja se houver; senão soma das metas individuais de faturamento
      const shopGoal = activeShopGoals.find((g) => g.metric_type_id === revMtId || g.metric_type_id === null);
      let target = Number(shopGoal?.target_amount ?? 0);
      if (target === 0) {
        target = activeAllTeam
          .filter((g) => g.metric_type_id === revMtId || g.metric_type_id === null)
          .reduce((s, g) => s + Number(g.target_amount || 0), 0);
      }
      const prev = chartTx
        .filter((t) => t.occurred_at >= prevStartISO && t.occurred_at <= prevEndISO)
        .reduce((s, t) => s + Number(t.amount || 0), 0);
      const trend = prev > 0 ? ((revenue - prev) / prev) * 100 : 0;
      const forecast = (revenue / dayOfMonth) * daysInMonth;
      return { revenue, target, trend, rank: null as number | null, totalTeam: 0, forecast, daysLeft };
    }
    const tx = monthTx.filter((t) => t.barber_id === selected);
    const revenue = tx.reduce((s, t) => s + Number(t.amount || 0), 0);
    const goal = teamGoals.find((g) => g.barber_id === selected && (g.metric_type_id === revMtId || g.metric_type_id === null) && g.period_start <= today && g.period_end >= today);
    const target = Number(goal?.target_amount ?? 0);
    const prev = chartTx
      .filter((t) => t.barber_id === selected && t.occurred_at >= prevStartISO && t.occurred_at <= prevEndISO)
      .reduce((s, t) => s + Number(t.amount || 0), 0);
    const trend = prev > 0 ? ((revenue - prev) / prev) * 100 : 0;
    const forecast = (revenue / dayOfMonth) * daysInMonth;
    // posição
    const revByBarber = new Map<string, number>();
    for (const t of monthTx) revByBarber.set(t.barber_id, (revByBarber.get(t.barber_id) ?? 0) + Number(t.amount || 0));
    const sorted = allBarbers.map((b) => ({ id: b.id, r: revByBarber.get(b.id) ?? 0 })).sort((a, b) => b.r - a.r);
    const rank = sorted.findIndex((x) => x.id === selected) + 1;
    return { revenue, target, trend, rank: rank || null, totalTeam: allBarbers.length, forecast, daysLeft };
  }, [isShopView, monthTx, chartTx, activeShopGoals, activeAllTeam, teamGoals, selected, allBarbers, metricTypes, monthStart, today]);

  // Pré-cálculo do gráfico de evolução (evita IIFE no JSX)
  const evolutionData = useMemo(() => {
    const revMtId = metricTypes.find((m) => m.key === "revenue")?.id;
    const monthRevGoal = activeShopGoals.find((g) => g.metric_type_id === revMtId);
    const monthTarget = Number(monthRevGoal?.target_amount ?? 0) || heroData.target;
    const monthEndISOLocal = new Date(monthStart.getFullYear(), monthStart.getMonth() + 1, 0).toISOString().slice(0, 10);
    const monthRevenue = chartTx
      .filter((t) => t.occurred_at >= monthStart.toISOString() && t.occurred_at <= monthEndISOLocal + "T23:59:59")
      .reduce((s, t) => s + Number(t.amount || 0), 0);
    return { monthTarget, monthRevenue };
  }, [metricTypes, activeShopGoals, chartTx, monthStart, heroData.target]);

  // Pré-cálculo do ranking (evita IIFE no JSX)
  const rankingRows = useMemo(() => {
    const revMtId = metricTypes.find((m) => m.key === "revenue")?.id;
    const now = new Date();
    const daysInMonth = new Date(monthStart.getFullYear(), monthStart.getMonth() + 1, 0).getDate();
    const dayOfMonth = Math.max(1, now.getDate());
    const prevStart = new Date(monthStart); prevStart.setMonth(prevStart.getMonth() - 1);
    const prevEnd = new Date(monthStart.getFullYear(), monthStart.getMonth(), 0);
    const prevStartISO = prevStart.toISOString();
    const prevEndISO = prevEnd.toISOString().slice(0, 10) + "T23:59:59";
    const prevByBarber = new Map<string, number>();
    for (const t of chartTx) {
      if (t.occurred_at >= prevStartISO && t.occurred_at <= prevEndISO) {
        prevByBarber.set(t.barber_id, (prevByBarber.get(t.barber_id) ?? 0) + Number(t.amount || 0));
      }
    }
    return allBarbers.map((b) => {
      const tx = monthTx.filter((t) => t.barber_id === b.id);
      const revenue = tx.reduce((s, t) => s + Number(t.amount || 0), 0);
      const goal = teamGoals.find((g) => g.barber_id === b.id && (g.metric_type_id === revMtId || g.metric_type_id === null) && g.period_start <= today && g.period_end >= today);
      const target = Number(goal?.target_amount ?? 0);
      return {
        id: b.id,
        name: b.name,
        avatar_color: b.avatar_color,
        revenue,
        target,
        appointments: tx.length,
        prevRevenue: prevByBarber.get(b.id) ?? 0,
        forecast: (revenue / dayOfMonth) * daysInMonth,
      };
    });
  }, [metricTypes, monthStart, chartTx, allBarbers, monthTx, teamGoals, today]);

  if (!shop) return <div className="grid min-h-[50vh] place-items-center text-sm text-muted-foreground">Carregando…</div>;

  const greetingName = (selectedBarber?.name ?? user?.user_metadata?.full_name ?? user?.email?.split("@")[0] ?? "você").split(" ")[0];
  const hour = new Date().getHours();
  const greeting = hour < 12 ? "Bom dia" : hour < 18 ? "Boa tarde" : "Boa noite";

  return (
    <div className="relative mx-auto w-full max-w-3xl space-y-5 pb-28">
      {/* Aurora ambient background */}
      <div aria-hidden className="pointer-events-none fixed inset-x-0 top-0 -z-10 h-[420px] blob-aurora opacity-70" />

      {/* Header — Aurora */}
      <header className="space-y-4 pt-1">
        <div className="flex items-center justify-between gap-3">
          <div className="flex min-w-0 items-center gap-3">
            {isOwner && !isShopView ? (
              <button
                onClick={() => setSelected("shop")}
                className="grid h-11 w-11 shrink-0 place-items-center rounded-2xl border border-white/60 bg-white/80 text-foreground/70 shadow-soft backdrop-blur transition hover:text-foreground"
                aria-label="Voltar"
              >
                <ArrowLeft className="h-4 w-4" />
              </button>
            ) : (
              <div className="grid h-11 w-11 shrink-0 place-items-center rounded-2xl bg-aurora shadow-aurora-btn">
                <Sparkles className="h-5 w-5 text-white" />
              </div>
            )}
            <div className="min-w-0">
              <h1 className="truncate text-[17px] font-semibold tracking-tight">
                Olá, <span>{greetingName}</span>! <span aria-hidden>👋</span>
              </h1>
              <p className="truncate text-[12px] text-muted-foreground">Acompanhe suas metas</p>
            </div>
          </div>
          <button
            type="button"
            className="grid h-11 w-11 shrink-0 place-items-center rounded-2xl text-foreground/70 transition hover:bg-white/70 hover:text-foreground"
            aria-label="Notificações"
          >
            <Bell className="h-5 w-5" />
          </button>
        </div>

        <div className="flex items-center justify-between gap-3">
          <h2 className="font-display text-[34px] font-bold leading-none tracking-tight">Metas</h2>
          <button
            onClick={() => setModalOpen(true)}
            className="grid h-12 w-12 shrink-0 place-items-center rounded-2xl bg-aurora text-white shadow-aurora-btn transition hover:brightness-110 active:scale-95"
            aria-label="Nova meta"
          >
            <Plus className="h-5 w-5" />
          </button>
        </div>
        <p className="sr-only">{monthLabel}</p>
      </header>


      {/* Hero compacto: tudo importante numa olhada */}
      <HeroSummary
        revenue={heroData.revenue}
        target={heroData.target}
        trend={heroData.trend}
        rank={heroData.rank}
        totalTeam={heroData.totalTeam}
        forecast={heroData.forecast}
        daysLeft={heroData.daysLeft}
      />

      {/* Salário compacto (apenas barbeiro + permitido) */}
      {!isShopView && selectedBarber && selectedSalary && (isOwner || selectedBarber.profile_id === user?.id) && (
        <SalaryStrip
          salary={selectedSalary}
          onPay={isOwner ? () => handlePay(selectedSalary) : undefined}
          paying={paySalary.isPending}
          onShowDetails={() => setSalaryDetailOpen(true)}
        />
      )}

      {/* Gráfico de evolução — colapsado (menos poluição visual) */}
      {isOwner && (
        <details className="group rounded-2xl border bg-card">
          <summary className="flex cursor-pointer list-none items-center justify-between gap-3 px-4 py-3 text-sm font-semibold">
            <span className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">Evolução</span>
            <ChevronDown className="h-4 w-4 text-muted-foreground transition group-open:rotate-180" />
          </summary>
          <div className="border-t p-3">
            <GoalsEvolutionChart
              transactions={chartTx.map((t) => ({ amount: Number(t.amount), occurred_at: t.occurred_at }))}
              monthTarget={evolutionData.monthTarget}
              monthRevenue={evolutionData.monthRevenue}
            />
          </div>
        </details>
      )}








      {/* Top performance — horizontal cards */}
      {isOwner && rankingRows.length > 0 && (
        <TopPerformance
          rows={rankingRows.slice().sort((a, b) => b.revenue - a.revenue).slice(0, 3)}
          onSelect={(id) => setSelected(id)}
        />
      )}

      {/* Goals list */}
      <section>
        <div className="mb-3 flex items-baseline justify-between">
          <h2 className="text-[15px] font-semibold tracking-tight">Metas ativas</h2>
          <span className="text-[12px] tabular-nums text-muted-foreground">{visibleGoals.length} meta{visibleGoals.length === 1 ? "" : "s"}</span>
        </div>
        {metricTypes.length === 0 ? (
          <EmptyPanel icon={<Target className="h-5 w-5" />} title="Nenhum tipo de meta ativo" hint="Configure em Tipos de meta para começar." />
        ) : visibleGoals.length === 0 ? (
          <EmptyPanel
            icon={<Target className="h-5 w-5" />}
            title="Nenhuma meta ativa"
            hint={isShopView ? "Toque no + para criar uma meta da empresa." : "Toque no + para criar uma meta para este profissional."}
          />
        ) : (
          <ul className="space-y-3">
            {visibleGoals.map((g, idx) => {
              const mt = metricTypes.find((m) => m.id === g.metric_type_id);
              if (!mt) return null;
              return (
                <GoalCard key={g.id} goal={g} metric={mt} index={idx} onRemove={() => remove.mutate(g.id)} onEdit={() => setEditGoal(g)} />
              );
            })}
          </ul>
        )}
      </section>

      {/* Campaigns collapsible */}
      {campaigns.length > 0 && (
        <section>
          <button
            onClick={() => setShowCampaigns((s) => !s)}
            className="flex w-full items-center justify-between rounded-2xl border bg-card px-4 py-3 text-sm font-semibold transition hover:bg-muted/50"
          >
            <span className="flex items-center gap-2">
              <Gift className="h-4 w-4 text-gold" /> Campanhas
              <span className="text-[11px] font-normal text-muted-foreground">({campaigns.length})</span>
            </span>
            <ChevronDown className={`h-4 w-4 transition ${showCampaigns ? "rotate-180" : ""}`} />
          </button>
          {showCampaigns && (
            <div className="mt-3">
              <Suspense fallback={<div className="rounded-2xl border bg-card/40 p-6 text-center text-xs text-muted-foreground">Carregando campanhas…</div>}>
                <CampaignsSelector
                  campaigns={campaigns}
                  metricTypes={metricTypes}
                  barbers={barbers}
                  onRemove={(id) => remove.mutate(id)}
                />
              </Suspense>
            </div>
          )}
        </section>
      )}

      {modalOpen && (
        <Suspense fallback={null}>
          <GoalModal
            shopId={shop.id}
            presetScope={isShopView ? "shop" : "barber"}
            presetBarberId={isShopView ? undefined : (selected as string)}
            metricTypes={metricTypes}
            barbers={barbers}
            monthTx={monthTx}
            isOwner={isOwner}
            onClose={() => setModalOpen(false)}
            onSaved={() => {
              qc.invalidateQueries({ queryKey: ["goals_all"] });
              qc.invalidateQueries({ queryKey: ["goals"] });
              setModalOpen(false);
            }}
          />
        </Suspense>
      )}

      {editGoal && (
        <Suspense fallback={null}>
          <EditGoalModal
            goal={editGoal}
            metric={metricTypes.find((m) => m.id === editGoal.metric_type_id)}
            onClose={() => setEditGoal(null)}
            onSaved={() => {
              qc.invalidateQueries({ queryKey: ["goals_all"] });
              qc.invalidateQueries({ queryKey: ["goals"] });
              setEditGoal(null);
            }}
          />
        </Suspense>
      )}

      {salaryDetailOpen && selectedSalary && (
        <SalaryDetailModal
          open={salaryDetailOpen}
          onClose={() => setSalaryDetailOpen(false)}
          salary={selectedSalary}
        />
      )}

      {/* Floating + */}
      <button
        onClick={() => setModalOpen(true)}
        className="fixed bottom-24 right-5 z-30 grid h-14 w-14 place-items-center rounded-2xl bg-aurora text-white shadow-aurora-btn transition hover:brightness-110 active:scale-95 sm:bottom-8"
        aria-label="Nova meta"
      >
        <Plus className="h-6 w-6" />
      </button>
    </div>
  );
}


function ScopeChip({
  active, onClick, icon, avatar, label,
}: {
  active: boolean;
  onClick: () => void;
  icon?: React.ReactNode;
  avatar?: { color: string; initials: string };
  label: string;
}) {
  return (
    <button
      onClick={onClick}
      className={`flex shrink-0 items-center gap-2 rounded-full border px-3 py-1.5 text-xs font-semibold transition ${
        active
          ? "border-transparent bg-primary text-primary-foreground shadow-elevated"
          : "border-border bg-card text-muted-foreground hover:bg-muted hover:text-foreground"
      }`}
    >
      {icon ?? (avatar && (
        <span
          className="grid h-5 w-5 place-items-center rounded-full text-[9px] font-semibold text-white"
          style={{ background: avatar.color }}
        >
          {avatar.initials}
        </span>
      ))}
      <span className="max-w-[8rem] truncate">{label}</span>
    </button>
  );
}

function KpiCard({ label, value, hint, accent, icon }: { label: string; value: string; hint?: string; accent?: "gold" | "emerald" | "default"; icon?: React.ReactNode }) {
  const accentText =
    accent === "gold" ? "text-amber-600"
    : accent === "emerald" ? "text-emerald-600"
    : "text-foreground";
  const iconWrap =
    accent === "gold" ? "bg-amber-100 text-amber-600"
    : accent === "emerald" ? "bg-emerald-100 text-emerald-600"
    : "bg-primary/10 text-primary";
  const shadowCls =
    accent === "gold" ? "shadow-kpi-gold"
    : accent === "emerald" ? "shadow-kpi-emerald"
    : "shadow-kpi";
  return (
    <div className={`relative overflow-hidden rounded-2xl border bg-card p-4 sm:p-5 ${shadowCls}`}>
      <div className="flex items-start justify-between gap-3">
        <span className="text-[10px] sm:text-[11px] font-semibold uppercase tracking-[0.14em] text-muted-foreground">{label}</span>
        {icon && (
          <span className={`grid h-8 w-8 sm:h-9 sm:w-9 shrink-0 place-items-center rounded-xl ${iconWrap} [&>svg]:h-4 [&>svg]:w-4 sm:[&>svg]:h-[18px] sm:[&>svg]:w-[18px]`}>{icon}</span>
        )}
      </div>
      <div className={`mt-2 font-num text-[22px] sm:text-2xl font-bold leading-none ${accentText}`}>{value}</div>
      {hint && <div className="mt-1.5 text-[10px] sm:text-[11px] text-muted-foreground">{hint}</div>}
    </div>
  );
}

/** Lightweight circular progress ring. pct 0..100 */
function Gauge({ pct, size = 96, children }: { pct: number; tone?: string; size?: number; children?: React.ReactNode }) {
  const clamped = Math.max(0, Math.min(100, pct));
  const stroke = 6;
  const r = (50 - stroke / 2);
  const c = 2 * Math.PI * r;
  const offset = c * (1 - clamped / 100);
  return (
    <div className="relative" style={{ width: size, height: size }}>
      <svg viewBox="0 0 100 100" className="h-full w-full -rotate-90">
        <circle cx="50" cy="50" r={r} fill="none" stroke="currentColor" strokeOpacity="0.12" strokeWidth={stroke} />
        <circle
          cx="50" cy="50" r={r}
          fill="none"
          stroke="currentColor"
          strokeWidth={stroke}
          strokeLinecap="round"
          strokeDasharray={c}
          strokeDashoffset={offset}
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
        {children}
      </div>
    </div>
  );
}


function ShopIndicators({
  revenue, totalSalary, active, done,
}: {
  revenue: number; totalSalary: number; active: number; done: number;
}) {
  return (
    <div className="grid grid-cols-2 gap-3">
      <KpiCard label="Faturamento" value={brl(revenue)} hint="No mês" icon={<Wallet className="h-3.5 w-3.5" />} />
      <KpiCard label="Folha prevista" value={brl(totalSalary)} hint="Equipe" accent="gold" icon={<Users className="h-3.5 w-3.5" />} />
      <KpiCard label="Metas ativas" value={String(active)} hint={`${done} batida${done === 1 ? "" : "s"}`} icon={<Target className="h-3.5 w-3.5" />} />
      <KpiCard label="Conversão" value={active > 0 ? `${Math.round((done / active) * 100)}%` : "—"} hint="Meta / batidas" accent="emerald" icon={<CheckCircle2 className="h-3.5 w-3.5" />} />
    </div>
  );
}

function BarberIndicators({
  barber, salary, goalsCount, onPay, paying, canSeeSalary = true, onShowDetails,
}: {
  barber: Barber;
  salary: { revenue: number; commissionTotal: number; commissionAt100: number; totalBonusAt100: number; metaBonus: number; metaBonusGoals: Goal[]; prizesPending: number; prizesPaid: number; total: number; salaryAt100: number; hasActiveGoals: boolean; commissionRows: { label: string; value: number; pct: number; base: number }[] };
  goalsCount: number;
  onPay?: () => void;
  paying: boolean;
  canSeeSalary?: boolean;
  onShowDetails?: () => void;
}) {
  return (
    <div className="space-y-3">
      <div className="grid grid-cols-2 gap-3">
        {canSeeSalary ? (
          <KpiCard label="Comissionamento" value={brl(salary.commissionTotal)} hint={`Sobre ${brl(salary.revenue)}`} icon={<TrendingUp className="h-3.5 w-3.5" />} />
        ) : (
          <KpiCard label="Faturamento" value={brl(salary.revenue)} hint="No mês" icon={<Wallet className="h-3.5 w-3.5" />} />
        )}
        {canSeeSalary && salary.hasActiveGoals && (
          <KpiCard label="Se bater 100%" value={brl(salary.salaryAt100)} hint="Salário potencial" accent="emerald" icon={<Crown className="h-3.5 w-3.5" />} />
        )}
        <KpiCard label="Bônus de meta" value={brl(salary.metaBonus)} accent="emerald" icon={<Zap className="h-3.5 w-3.5" />} />
        <KpiCard label="Premiações" value={brl(salary.prizesPending)} hint={salary.prizesPaid > 0 ? `${brl(salary.prizesPaid)} pagas` : "Pendentes"} accent="gold" icon={<Trophy className="h-3.5 w-3.5" />} />
      </div>

      {canSeeSalary && (
        <div className="relative overflow-hidden rounded-2xl border border-amber-200/60 bg-gradient-to-br from-amber-50 to-amber-100/40 p-4 shadow-kpi-gold">
          <div className="flex items-center justify-between gap-3">
            <div className="min-w-0">
              <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-amber-900/80">Salário previsto</p>
              <p className="text-[11px] text-amber-900/70">Comissão + bônus + premiações</p>
              {onShowDetails && (
                <button onClick={onShowDetails} className="mt-0.5 inline-flex items-center gap-1 text-[10px] font-semibold text-amber-700 hover:underline">
                  <Info className="h-3 w-3" /> Ver detalhes
                </button>
              )}
            </div>
            <div className="text-right">
              <div className="font-num text-3xl font-bold text-amber-700" style={{ filter: "drop-shadow(0 6px 16px rgb(217 119 6 / 0.35))" }}>{brl(salary.total)}</div>
              {onPay && (
                <button
                  onClick={onPay}
                  disabled={salary.total <= 0 || paying}
                  className="mt-1 inline-flex items-center gap-1 rounded-lg bg-amber-500 px-3 py-1 text-[11px] font-semibold text-white shadow-md transition hover:bg-amber-600 disabled:opacity-50"
                >
                  <Wallet className="h-3 w-3" /> Pagar
                </button>
              )}
            </div>
          </div>
          {salary.commissionRows.length > 0 && (
            <div className="mt-3 space-y-1 rounded-xl bg-background/70 p-2.5 text-[11px]">
              {salary.commissionRows.map((r, i) => (
                <div key={i} className="flex justify-between">
                  <span className="text-muted-foreground">{r.label} · {r.pct}% de {brl(r.base)}</span>
                  <span className="font-semibold tabular-nums">{brl(r.value)}</span>
                </div>
              ))}
            </div>
          )}
          {/* Projeção de salário até o fim do mês — só úteis */}
          {(() => {
            const now = new Date();
            const monthEnd = new Date(now.getFullYear(), now.getMonth() + 1, 0);
            const monthStart = new Date(now.getFullYear(), now.getMonth(), 1);
            const elapsedBiz = Math.max(1, businessDaysBetween(monthStart, now));
            const totalBiz = Math.max(1, businessDaysBetween(monthStart, monthEnd));
            const remainBiz = Math.max(0, totalBiz - elapsedBiz);
            const dailyCommission = salary.commissionTotal / elapsedBiz;
            const projectedCommission = salary.commissionTotal + dailyCommission * remainBiz;
            const projectedTotal = projectedCommission + salary.metaBonus + salary.prizesPending;
            const projPct = salary.total > 0 ? Math.min(100, (salary.total / projectedTotal) * 100) : 0;
            return (
              <div className="mt-3 rounded-xl border border-amber-200/60 bg-background/60 p-2.5">
                <div className="mb-1 flex items-center justify-between text-[10px] font-semibold uppercase tracking-wider text-amber-900/80">
                  <span>Projeção fim do mês</span>
                  <span className="font-num text-[11px] text-amber-700">{brl(projectedTotal)}</span>
                </div>
                <div className="h-1.5 overflow-hidden rounded-full bg-amber-100">
                  <div className="h-full bg-gradient-to-r from-amber-400 to-amber-600 transition-all" style={{ width: `${projPct}%` }} />
                </div>
                <div className="mt-1 flex justify-between text-[10px] text-amber-900/70">
                  <span>{remainBiz} dia{remainBiz === 1 ? "" : "s"} útil{remainBiz === 1 ? "" : "eis"} restante{remainBiz === 1 ? "" : "s"}</span>
                  <span className="font-num">~{brl(dailyCommission)}/dia útil</span>
                </div>
              </div>
            );
          })()}
          {salary.hasActiveGoals && salary.salaryAt100 > salary.total && (
            <div className="mt-3 rounded-xl border border-emerald-200/60 bg-emerald-50/60 p-2.5">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-1.5">
                  <Crown className="h-3.5 w-3.5 text-emerald-700" />
                  <span className="text-[10px] font-semibold uppercase tracking-wider text-emerald-900">Se bater 100% das metas</span>
                </div>
                <span className="font-num text-sm font-bold text-emerald-700">{brl(salary.salaryAt100)}</span>
              </div>
              <p className="mt-1 text-[10px] text-emerald-900/70">
                +{brl(salary.salaryAt100 - salary.total)} a mais que o previsto agora
              </p>
            </div>
          )}
          <p className="mt-2 text-[10px] text-amber-900/60">
            {goalsCount} meta{goalsCount === 1 ? "" : "s"} ativa{goalsCount === 1 ? "" : "s"} · {barber.name}
          </p>
        </div>
      )}
    </div>

  );
}

function EmptyPanel({ icon, title, hint }: { icon: React.ReactNode; title: string; hint: string }) {
  return (
    <div className="rounded-2xl border border-dashed bg-card/40 p-10 text-center">
      <div className="mx-auto mb-3 grid h-10 w-10 place-items-center rounded-2xl bg-secondary text-muted-foreground">{icon}</div>
      <p className="text-sm font-semibold">{title}</p>
      <p className="mt-1 text-xs text-muted-foreground">{hint}</p>
    </div>
  );
}

function paceFor(goal: Goal) {
  const start = new Date(goal.period_start + "T00:00").getTime();
  const end = new Date(goal.period_end + "T23:59:59");
  const endMs = end.getTime();
  const now = Date.now();
  const totalMs = Math.max(1, endMs - start);
  const elapsedPct = Math.min(100, Math.max(0, ((now - start) / totalMs) * 100));
  const target = Number(goal.target_amount) || 0;
  const done = Number(goal.current_value || 0);
  const progressPct = target > 0 ? (done / target) * 100 : 0;
  const diff = progressPct - elapsedPct;
  // Conta apenas dias úteis restantes (exclui sábado/domingo)
  const daysLeft = now > endMs ? 0 : businessDaysBetween(new Date(now), end);
  const expected = (elapsedPct / 100) * target;
  const remaining = Math.max(0, target - done);

  let label: string, color: string, Icon: typeof TrendingUp;
  if (progressPct >= 100) { label = "Meta batida"; color = "bg-emerald-500/15 text-emerald-600 border-emerald-500/30"; Icon = CheckCircle2; }
  else if (diff >= 5) { label = "Adiantado"; color = "bg-sky-500/15 text-sky-600 border-sky-500/30"; Icon = TrendingUp; }
  else if (diff >= -10) { label = "No ritmo"; color = "bg-emerald-500/15 text-emerald-600 border-emerald-500/30"; Icon = TrendingUp; }
  else if (diff >= -25) { label = "Atenção"; color = "bg-amber-500/15 text-amber-600 border-amber-500/30"; Icon = AlertTriangle; }
  else { label = "Acelere"; color = "bg-rose-500/15 text-rose-600 border-rose-500/30"; Icon = TrendingDown; }

  return { label, color, Icon, elapsedPct, diff, daysLeft, expected, remaining };
}

const GOAL_PALETTES: Array<{ icon: React.ComponentType<{ className?: string }>; bg: string; pctCls: string; barCls: string }> = [
  { icon: ShoppingBag, bg: "bg-gradient-to-br from-[#7B61FF] to-[#9B7BFF]", pctCls: "text-[#7B61FF]", barCls: "bg-gradient-to-r from-[#7B61FF] to-[#3B82F6]" },
  { icon: Tag,         bg: "bg-gradient-to-br from-[#3B82F6] to-[#22D3EE]", pctCls: "text-[#22D3EE]", barCls: "bg-gradient-to-r from-[#3B82F6] to-[#22D3EE]" },
  { icon: BarChart3,   bg: "bg-gradient-to-br from-[#FB923C] to-[#F97316]", pctCls: "text-[#F97316]", barCls: "bg-gradient-to-r from-[#FB923C] to-[#F97316]" },
];

function GoalCard({ goal, metric, index = 0, onRemove, onEdit }: { goal: Goal; metric: MetricType; index?: number; onRemove: () => void; onEdit: () => void }) {
  const target = Number(goal.target_amount);
  const done = Number(goal.current_value || 0);
  const pct = target > 0 ? Math.min(100, (done / target) * 100) : 0;
  const pace = paceFor(goal);
  const done100 = pct >= 100;
  const palette = GOAL_PALETTES[index % GOAL_PALETTES.length];
  const Icon = palette.icon;
  const statusDot =
    pace.label === "Atenção" || pace.label === "Acelere" ? "bg-amber-500"
    : done100 ? "bg-emerald-500"
    : "bg-[#7B61FF]";

  return (
    <li className="group rounded-[22px] border border-white/70 bg-white p-4 shadow-soft transition hover:shadow-elevated">
      <div className="flex items-center gap-4">
        <div className={`grid h-14 w-14 shrink-0 place-items-center rounded-full text-white shadow-aurora-btn ${palette.bg}`}>
          <Icon className="h-6 w-6" />
        </div>
        <div className="min-w-0 flex-1">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <div className="truncate text-[15px] font-semibold tracking-tight">{goal.title || metric.name}</div>
              <div className="mt-1 flex items-center gap-1.5 text-[11px] text-muted-foreground">
                <span className={`inline-block h-1.5 w-1.5 rounded-full ${statusDot}`} />
                <span>{done100 ? "Concluída" : pace.label}</span>
                {pace.daysLeft > 0 && !done100 && (
                  <>
                    <span className="text-border">·</span>
                    <span>{pace.daysLeft} dias</span>
                  </>
                )}
              </div>
            </div>
            <div className={`shrink-0 font-num text-[26px] font-bold tabular-nums leading-none ${palette.pctCls}`}>
              {pct.toFixed(0)}<span className="text-xs font-semibold opacity-70">%</span>
            </div>
          </div>

          <div className="mt-3 h-2 overflow-hidden rounded-full bg-[#F4F7FA]">
            <div
              className={`h-full rounded-full transition-all ${palette.barCls}`}
              style={{ width: `${Math.max(3, pct)}%` }}
            />
          </div>

          <div className="mt-2.5 flex items-center justify-between text-[12px] tabular-nums">
            <span className="text-foreground/80">
              <span className="font-semibold">{fmt(done, metric.unit)}</span>
              <span className="text-muted-foreground"> / {fmt(target, metric.unit)}</span>
            </span>
            <div className="flex items-center gap-0.5 opacity-0 transition group-hover:opacity-100 sm:opacity-60">
              <button onClick={onEdit} className="grid h-7 w-7 place-items-center rounded-lg text-muted-foreground hover:bg-muted hover:text-foreground" aria-label="Editar">
                <Pencil className="h-3 w-3" />
              </button>
              <button onClick={onRemove} className="grid h-7 w-7 place-items-center rounded-lg text-muted-foreground hover:bg-destructive/10 hover:text-destructive" aria-label="Remover">
                <Trash2 className="h-3 w-3" />
              </button>
            </div>
          </div>
        </div>
      </div>
    </li>
  );
}

function TopPerformance({
  rows,
  onSelect,
}: {
  rows: Array<{ id: string; name: string; avatar_color: string | null; revenue: number; target: number }>;
  onSelect: (id: string) => void;
}) {
  const ringColors = ["#7B61FF", "#3B82F6", "#22D3EE"];
  const barGrads = [
    "bg-gradient-to-r from-[#7B61FF] to-[#9B7BFF]",
    "bg-gradient-to-r from-[#3B82F6] to-[#60A5FA]",
    "bg-gradient-to-r from-[#22D3EE] to-[#67E8F9]",
  ];
  const initials = (n: string) => n.split(" ").filter(Boolean).slice(0, 2).map((w) => w[0]?.toUpperCase()).join("");
  return (
    <section className="space-y-3">
      <div className="flex items-baseline justify-between">
        <h2 className="text-[15px] font-semibold tracking-tight">Top performance</h2>
        <button className="inline-flex items-center gap-0.5 text-[12px] font-semibold text-[#7B61FF]">
          Ver todos <ChevronRight className="h-3.5 w-3.5" />
        </button>
      </div>
      <div className="-mx-1 flex gap-3 overflow-x-auto px-1 pb-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
        {rows.map((r, i) => {
          const pct = r.target > 0 ? Math.min(100, (r.revenue / r.target) * 100) : Math.min(100, (r.revenue / Math.max(1, rows[0]?.revenue ?? 1)) * 100);
          return (
            <button
              key={r.id}
              onClick={() => onSelect(r.id)}
              className="group flex w-[180px] shrink-0 flex-col rounded-2xl border border-white/70 bg-white p-3 text-left shadow-soft transition hover:shadow-elevated"
            >
              <div className="flex items-center gap-3">
                <div className="relative">
                  <span
                    className="grid h-12 w-12 place-items-center rounded-full text-[12px] font-semibold text-white ring-2"
                    style={{ background: r.avatar_color || ringColors[i], boxShadow: `0 0 0 2px ${ringColors[i]}33` }}
                  >
                    {initials(r.name)}
                  </span>
                  <span
                    className="absolute -top-1 -left-1 grid h-5 w-5 place-items-center rounded-md text-[10px] font-bold text-white"
                    style={{ background: ringColors[i] }}
                  >
                    {i + 1}
                  </span>
                </div>
                <div className="min-w-0 flex-1">
                  <div className="truncate text-[13px] font-semibold leading-tight">{r.name}</div>
                  <div className="mt-0.5 font-num text-[12px] font-semibold tabular-nums text-foreground/80">{brl(r.revenue)}</div>
                </div>
              </div>
              <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-[#F4F7FA]">
                <div className={`h-full rounded-full ${barGrads[i]}`} style={{ width: `${Math.max(6, pct)}%` }} />
              </div>
            </button>
          );
        })}
      </div>
    </section>
  );
}




/* ===================== Novos componentes visuais ===================== */

function HeroSummary({
  revenue, target, trend, rank, totalTeam, forecast, daysLeft,
}: {
  revenue: number; target: number; trend: number; rank: number | null; totalTeam: number;
  forecast: number; daysLeft: number;
}) {
  const pct = target > 0 ? (revenue / target) * 100 : 0;
  const remaining = Math.max(0, target - revenue);
  const pctTone =
    pct >= 100 ? "text-emerald-600"
    : pct >= 75 ? "text-amber-600"
    : pct >= 40 ? "text-sky-600"
    : "text-violet-600";
  const barTone =
    pct >= 100 ? "bg-emerald-500"
    : pct >= 75 ? "bg-amber-500"
    : pct >= 40 ? "bg-sky-500"
    : "bg-violet-500";
  const trendCls = trend > 0 ? "text-emerald-600" : trend < 0 ? "text-rose-600" : "text-muted-foreground";
  const TrendIcon = trend > 0 ? TrendingUp : trend < 0 ? TrendingDown : TrendingUp;

  const trendCls2 = trend > 0 ? "text-emerald-600" : trend < 0 ? "text-rose-600" : "text-muted-foreground";
  const ringPct = Math.max(0, Math.min(100, pct));
  const ringR = 44;
  const ringC = 2 * Math.PI * ringR;
  const ringOffset = ringC * (1 - ringPct / 100);

  return (
    <section className="relative overflow-hidden rounded-[28px] border border-white/60 bg-white p-5 shadow-elevated sm:p-6">
      {/* Aurora soft glow */}
      <div aria-hidden className="pointer-events-none absolute -right-20 -top-24 h-64 w-64 rounded-full opacity-60 blob-aurora" />
      <div aria-hidden className="pointer-events-none absolute -left-16 -bottom-20 h-56 w-56 rounded-full opacity-40 blob-aurora" />

      <div className="relative flex items-center gap-5">
        {/* Circular gauge */}
        <div className="relative shrink-0 aurora-glow" style={{ width: 116, height: 116 }}>
          <svg viewBox="0 0 100 100" className="h-full w-full -rotate-90">
            <defs>
              <linearGradient id="auroraRing" x1="0" y1="0" x2="1" y2="1">
                <stop offset="0%" stopColor="#7B61FF" />
                <stop offset="50%" stopColor="#3B82F6" />
                <stop offset="100%" stopColor="#22D3EE" />
              </linearGradient>
            </defs>
            <circle cx="50" cy="50" r={ringR} fill="none" stroke="#EEF2FF" strokeWidth="8" />
            <circle
              cx="50" cy="50" r={ringR}
              fill="none"
              stroke="url(#auroraRing)"
              strokeWidth="8"
              strokeLinecap="round"
              strokeDasharray={ringC}
              strokeDashoffset={ringOffset}
            />
          </svg>
          <div className="absolute inset-0 flex flex-col items-center justify-center">
            <span className="font-num text-2xl font-bold tabular-nums tracking-tight">
              {target > 0 ? `${pct.toFixed(0)}%` : "—"}
            </span>
            <span className="text-[9px] uppercase tracking-wider text-muted-foreground">Meta</span>
          </div>
        </div>

        <div className="min-w-0 flex-1">
          <div className="text-[10px] font-medium uppercase tracking-[0.18em] text-muted-foreground">Faturamento</div>
          <div className="mt-1 font-num text-[28px] font-bold leading-none tracking-tight tabular-nums sm:text-[32px]">
            {brl(revenue)}
          </div>
          {target > 0 && (
            <div className="mt-2 text-[11px] text-muted-foreground">
              de <span className="font-semibold text-foreground">{compactBrl(target)}</span>
            </div>
          )}
          <div className="mt-2 flex flex-wrap items-center gap-x-2 gap-y-1 text-[11px]">
            <span className={`inline-flex items-center gap-1 font-semibold ${trendCls2}`}>
              <TrendIcon className="h-3 w-3" />
              {trend === 0 ? "—" : `${trend > 0 ? "+" : ""}${trend.toFixed(0)}%`}
            </span>
            {rank !== null && totalTeam > 1 && (
              <span className="inline-flex items-center gap-1 rounded-full border border-white/60 bg-white/70 px-2 py-0.5 font-semibold text-foreground backdrop-blur">
                <Crown className="h-3 w-3 text-amber-500" />
                #{rank} <span className="text-muted-foreground">/{totalTeam}</span>
              </span>
            )}
          </div>
        </div>
      </div>

      {/* Stats row */}
      <div className="relative mt-5 grid grid-cols-3 gap-2 sm:gap-3">
        <HeroStat label="Faltam" value={target > 0 ? compactBrl(remaining) : "—"} />
        <HeroStat label="Previsão" value={compactBrl(forecast)} />
        <HeroStat label="Dias" value={`${daysLeft}d`} />
      </div>

      {/* Suppress unused vars from prior version */}
      <span className="hidden">{pctTone}{barTone}{trendCls}</span>
    </section>
  );
}


function HeroStat({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-2xl border border-white/60 bg-white/70 px-3 py-2.5 backdrop-blur">
      <div className="text-[9px] font-medium uppercase tracking-wider text-muted-foreground">{label}</div>
      <div className="mt-0.5 font-num text-sm font-bold tabular-nums leading-tight">{value}</div>
    </div>
  );
}


function MiniStat({ label, value, sub }: { label: string; value: string; sub?: string }) {
  return (
    <div className="rounded-xl border bg-card px-3 py-2.5">
      <div className="text-[9px] font-medium uppercase tracking-wider text-muted-foreground">{label}</div>
      <div className="mt-0.5 font-num text-sm font-bold tabular-nums">{value}</div>
      {sub && <div className="text-[9px] text-muted-foreground">{sub}</div>}
    </div>
  );
}

function SalaryStrip({
  salary, onPay, paying, onShowDetails,
}: {
  salary: { commissionTotal: number; metaBonus: number; prizesPending: number; total: number; salaryAt100: number; hasActiveGoals: boolean };
  onPay?: () => void;
  paying: boolean;
  onShowDetails: () => void;
}) {
  return (
    <section className="rounded-2xl border border-amber-200/60 bg-gradient-to-br from-amber-50/80 to-amber-100/30 p-3.5 dark:from-amber-950/30 dark:to-amber-900/10">
      <div className="flex items-center justify-between gap-3">
        <div className="min-w-0">
          <div className="text-[10px] font-medium uppercase tracking-[0.16em] text-amber-900/70 dark:text-amber-200/70">
            Salário previsto
          </div>
          <div className="mt-0.5 font-num text-2xl font-bold tabular-nums leading-none text-amber-700 dark:text-amber-300">
            {brl(salary.total)}
          </div>
          {salary.hasActiveGoals && salary.salaryAt100 > salary.total && (
            <div className="mt-1 text-[10px] text-emerald-700 dark:text-emerald-400">
              <span className="font-semibold">+{brl(salary.salaryAt100 - salary.total)}</span> se bater 100%
            </div>
          )}
        </div>
        <div className="flex shrink-0 items-center gap-1.5">
          <button
            onClick={onShowDetails}
            className="grid h-8 w-8 place-items-center rounded-lg text-amber-700 transition hover:bg-amber-100/60 dark:text-amber-300 dark:hover:bg-amber-900/30"
            aria-label="Detalhes"
          >
            <Info className="h-3.5 w-3.5" />
          </button>
          {onPay && (
            <button
              onClick={onPay}
              disabled={salary.total <= 0 || paying}
              className="inline-flex items-center gap-1 rounded-lg bg-amber-500 px-3 py-1.5 text-[11px] font-semibold text-white transition hover:bg-amber-600 disabled:opacity-50"
            >
              <Wallet className="h-3 w-3" /> Pagar
            </button>
          )}
        </div>
      </div>
    </section>
  );
}


function SalaryDetailModal({
  open,
  onClose,
  salary,
}: {
  open: boolean;
  onClose: () => void;
  salary: {
    revenue: number;
    commissionTotal: number;
    commissionAt100: number;
    totalBonusAt100: number;
    metaBonus: number;
    metaBonusGoals: Goal[];
    prizesPending: number;
    prizesPaid: number;
    total: number;
    salaryAt100: number;
    hasActiveGoals: boolean;
    commissionRows: { label: string; value: number; pct: number; base: number }[];
  };
}) {
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-sm" onClick={onClose}>
      <div className="max-h-[85vh] w-full max-w-md overflow-y-auto rounded-2xl border bg-card p-5 shadow-elevated" onClick={(e) => e.stopPropagation()}>
        <div className="mb-4 flex items-center justify-between">
          <h2 className="text-lg font-semibold tracking-tight">Detalhes do salário</h2>
          <button onClick={onClose} className="grid h-8 w-8 place-items-center rounded-lg text-muted-foreground hover:bg-muted hover:text-foreground" aria-label="Fechar">
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="space-y-4">
          {/* Atual */}
          <div className="rounded-xl border border-amber-200/60 bg-amber-50/40 p-3.5">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold text-amber-900">Salário previsto atual</h3>
              <span className="font-num text-lg font-bold text-amber-700">{brl(salary.total)}</span>
            </div>

            <div className="mt-3 space-y-2 text-[11px]">
              <p className="font-semibold text-foreground">Comissões</p>
              {salary.commissionRows.map((r, i) => (
                <div key={i} className="flex justify-between">
                  <span className="text-muted-foreground">{r.label} ({r.pct}% de {brl(r.base)})</span>
                  <span className="font-semibold tabular-nums">{brl(r.value)}</span>
                </div>
              ))}
              <div className="flex justify-between border-t border-amber-200/60 pt-1">
                <span className="font-semibold text-foreground">Total comissões</span>
                <span className="font-semibold tabular-nums">{brl(salary.commissionTotal)}</span>
              </div>
            </div>

            {salary.metaBonus > 0 && (
              <div className="mt-3 space-y-2 text-[11px]">
                <p className="font-semibold text-foreground">Bônus de meta</p>
                {salary.metaBonusGoals.map((g, i) => (
                  <div key={i} className="flex justify-between">
                    <span className="text-muted-foreground">{g.title || "Meta"}</span>
                    <span className="font-semibold text-emerald-600">{brl(Number(g.bonus_amount || 0))}</span>
                  </div>
                ))}
                <div className="flex justify-between border-t border-amber-200/60 pt-1">
                  <span className="font-semibold text-foreground">Total bônus</span>
                  <span className="font-semibold text-emerald-600">{brl(salary.metaBonus)}</span>
                </div>
              </div>
            )}

            {salary.prizesPending > 0 && (
              <div className="mt-3 space-y-2 text-[11px]">
                <p className="font-semibold text-foreground">Premiações pendentes</p>
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Prêmios acumulados no mês</span>
                  <span className="font-semibold text-gold">{brl(salary.prizesPending)}</span>
                </div>
              </div>
            )}
          </div>

          {/* 100% */}
          {salary.hasActiveGoals && (
            <div className="rounded-xl border border-emerald-200/60 bg-emerald-50/40 p-3.5">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-semibold text-emerald-900">Se bater 100% das metas</h3>
                <span className="font-num text-lg font-bold text-emerald-700">{brl(salary.salaryAt100)}</span>
              </div>

              <div className="mt-3 space-y-2 text-[11px]">
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Comissões projetadas</span>
                  <span className="font-semibold tabular-nums">{brl(salary.commissionAt100)}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Bônus de todas as metas</span>
                  <span className="font-semibold text-emerald-600">{brl(salary.totalBonusAt100)}</span>
                </div>
                {salary.prizesPending > 0 && (
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">Premiações pendentes</span>
                    <span className="font-semibold text-gold">{brl(salary.prizesPending)}</span>
                  </div>
                )}
                <div className="flex justify-between border-t border-emerald-200/60 pt-1">
                  <span className="font-semibold text-foreground">Total projetado</span>
                  <span className="font-semibold text-emerald-700">{brl(salary.salaryAt100)}</span>
                </div>
              </div>

              {salary.salaryAt100 > salary.total && (
                <div className="mt-3 rounded-lg bg-emerald-100/60 p-2 text-[11px] text-emerald-900">
                  <span className="font-semibold">+{brl(salary.salaryAt100 - salary.total)}</span> a mais que o previsto agora
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

