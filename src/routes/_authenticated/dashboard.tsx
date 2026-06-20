import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useMemo, useState, type FormEvent } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import {
  Plus, TrendingUp, TrendingDown, Target, Loader2, Wallet,
  ArrowUpRight, ArrowDownRight, Activity, DollarSign, Banknote,
  CreditCard, Smartphone, Trophy, Sparkles, Flame, Building2,
  Users as UsersIcon, ShoppingBag, Megaphone, Wrench, Receipt, FileText,
  Pencil, ChevronDown, ShoppingCart,
} from "lucide-react";
import {
  AreaChart, Area, XAxis, YAxis, Tooltip, ResponsiveContainer,
  BarChart, Bar, CartesianGrid,
} from "recharts";

import { supabase } from "@/integrations/supabase/client";
import { useCurrentShop } from "@/hooks/use-current-shop";
import { useAuth } from "@/hooks/use-auth";
import { brl, compactBrl, monthRange } from "@/lib/format";
import { QuickSaleForm } from "@/components/quick-sale-form";
import { CashReconciliation } from "@/components/cash-reconciliation";
import { DailyHighlights } from "@/components/daily-highlights";
import { OperationalPerformance } from "@/components/operational-performance";
import { DashboardSettings } from "@/components/dashboard-settings";
import { DashboardHero } from "@/components/dashboard-hero";
import { useDashboardPrefs } from "@/hooks/use-dashboard-prefs";
import { useRealtimeSync } from "@/hooks/use-realtime-sync";

export const Route = createFileRoute("/_authenticated/dashboard")({
  component: Dashboard,
});

type MetricType = { id: string; key: string; name: string; unit: "BRL" | "count" | "avg" };
type Goal = {
  id: string;
  barber_id: string | null;
  metric_type_id: string | null;
  target_amount: number;
  current_value: number;
  title: string | null;
  period_start: string;
  period_end: string;
};
type Tx = { amount: number; occurred_at: string };
type RevenueTx = { id: string; barber_id: string; amount: number; service_name: string | null; description: string | null; occurred_at: string; metric_type_id: string | null };
type CashRow = { id: string; type: "in" | "out"; category: string | null; amount: number; description: string | null; date: string };
type Barber = { id: string; name: string };

const fmt = (n: number, unit: MetricType["unit"]) =>
  unit === "count" ? `${Math.round(n)}` : brl(n);

// Categorias preset
const IN_METHODS = [
  { key: "Dinheiro", icon: Banknote, color: "emerald" },
  { key: "Pix", icon: Smartphone, color: "sky" },
  { key: "Crédito", icon: CreditCard, color: "violet" },
  { key: "Débito", icon: CreditCard, color: "indigo" },
] as const;

const OUT_CATEGORIES = [
  { key: "Aluguel", icon: Building2 },
  { key: "Salário", icon: UsersIcon },
  { key: "Produtos", icon: ShoppingBag },
  { key: "Marketing", icon: Megaphone },
  { key: "Manutenção", icon: Wrench },
  { key: "Impostos", icon: Receipt },
  { key: "Outros", icon: FileText },
] as const;

function Dashboard() {
  const { data: shop, isLoading } = useCurrentShop();
  const { user } = useAuth();
  const nav = useNavigate();
  useRealtimeSync(shop?.id);

  useEffect(() => {
    if (!isLoading && !shop) nav({ to: "/onboarding" });
  }, [isLoading, shop, nav]);

  if (isLoading || !shop) {
    return <div className="grid min-h-[50vh] place-items-center text-sm text-muted-foreground">Carregando…</div>;
  }
  const isOwner = !!user && shop.owner_id === user.id;
  return <DashboardInner shopId={shop.id} shopName={shop.name} isOwner={isOwner} userId={user?.id ?? null} />;
}

function DashboardInner({ shopId, shopName, isOwner, userId }: { shopId: string; shopName: string; isOwner: boolean; userId: string | null }) {
  const qc = useQueryClient();
  const nav = useNavigate();
  const { user } = useAuth();
  const [cashOpen, setCashOpen] = useState<{ type: "in" | "out" } | null>(null);
  const { prefs, toggle, reset } = useDashboardPrefs();

  const { start, end } = useMemo(() => monthRange(), []);
  const periodStart = start.toISOString().slice(0, 10);
  const monthEndStr = new Date(end.getTime() - 86400000).toISOString().slice(0, 10);
  const today = new Date().toISOString().slice(0, 10);
  const prevMonthStart = useMemo(() => { const d = new Date(start); d.setMonth(d.getMonth() - 1); return d; }, [start]);
  const prevMonthEnd = useMemo(() => { const d = new Date(start); return d; }, [start]);
  const last7Start = useMemo(() => {
    const d = new Date(); d.setDate(d.getDate() - 6); d.setHours(0, 0, 0, 0);
    return d.toISOString();
  }, []);

  const { data: metricTypes = [] } = useQuery({
    queryKey: ["metric_types_active", shopId],
    queryFn: async (): Promise<MetricType[]> => {
      const { data, error } = await supabase
        .from("metric_types")
        .select("id, key, name, unit")
        .eq("barbershop_id", shopId).eq("active", true).order("sort_order");
      if (error) throw error;
      return data as MetricType[];
    },
  });

  // Todas as metas/campanhas ATIVAS (hoje dentro do período)
  const { data: activeGoals = [] } = useQuery({
    queryKey: ["goals_active", shopId, today],
    queryFn: async (): Promise<Goal[]> => {
      const { data, error } = await supabase
        .from("goals")
        .select("id, barber_id, metric_type_id, target_amount, current_value, title, period_start, period_end")
        .eq("barbershop_id", shopId)
        .lte("period_start", today)
        .gte("period_end", today);
      if (error) throw error;
      return (data as Goal[]) ?? [];
    },
  });

  // Metas do mês (para os chips de visualização agregada)
  const monthGoals = useMemo(
    () => activeGoals.filter((g) => g.period_start === periodStart),
    [activeGoals, periodStart],
  );

  const { data: barbers = [] } = useQuery({
    queryKey: ["barbers_dash", shopId],
    queryFn: async (): Promise<(Barber & { profile_id: string | null; avatar_color: string | null })[]> => {
      const { data, error } = await supabase
        .from("barbers").select("id, name, profile_id, avatar_color").eq("barbershop_id", shopId).eq("active", true).order("name");
      if (error) throw error;
      return (data as (Barber & { profile_id: string | null; avatar_color: string | null })[]) ?? [];
    },
  });

  const myBarberId = useMemo(
    () => (isOwner ? null : barbers.find((b) => b.profile_id === userId)?.id ?? null),
    [isOwner, barbers, userId],
  );

  const { data: txs = [] } = useQuery({
    queryKey: ["tx_7d", shopId, last7Start],
    queryFn: async (): Promise<Tx[]> => {
      const { data, error } = await supabase
        .from("transactions").select("amount, occurred_at")
        .eq("barbershop_id", shopId).gte("occurred_at", last7Start).order("occurred_at");
      if (error) throw error;
      return (data as Tx[]) ?? [];
    },
  });

  const { data: monthTx = [] } = useQuery({
    queryKey: ["tx_month_full", shopId, periodStart, monthEndStr],
    queryFn: async (): Promise<RevenueTx[]> => {
      const { data, error } = await supabase
        .from("transactions")
        .select("id, barber_id, amount, service_name, description, occurred_at, metric_type_id")
        .eq("barbershop_id", shopId)
        .gte("occurred_at", start.toISOString())
        .lt("occurred_at", end.toISOString())
        .order("occurred_at", { ascending: false });
      if (error) throw error;
      return (data as RevenueTx[]) ?? [];
    },
  });

  const { data: cashToday = [] } = useQuery({
    queryKey: ["cash_today", shopId, today],
    queryFn: async (): Promise<CashRow[]> => {
      const { data, error } = await supabase
        .from("cash_flow")
        .select("id, type, category, amount, description, date")
        .eq("barbershop_id", shopId).eq("date", today)
        .order("created_at", { ascending: false });
      if (error) throw error;
      return (data as CashRow[]) ?? [];
    },
  });

  // Caixa do mês (relatório)
  const { data: cashMonth = [] } = useQuery({
    queryKey: ["cash_month", shopId, periodStart, monthEndStr],
    queryFn: async (): Promise<CashRow[]> => {
      const { data, error } = await supabase
        .from("cash_flow")
        .select("id, type, category, amount, description, date")
        .eq("barbershop_id", shopId)
        .gte("date", periodStart).lte("date", monthEndStr);
      if (error) throw error;
      return (data as CashRow[]) ?? [];
    },
  });

  // Caixa do mês anterior — para evolução
  const { data: prevCashMonth = [] } = useQuery({
    queryKey: ["cash_prev_month", shopId, prevMonthStart.toISOString().slice(0, 10)],
    queryFn: async (): Promise<CashRow[]> => {
      const { data, error } = await supabase
        .from("cash_flow")
        .select("id, type, category, amount, description, date")
        .eq("barbershop_id", shopId)
        .gte("date", prevMonthStart.toISOString().slice(0, 10))
        .lt("date", prevMonthEnd.toISOString().slice(0, 10));
      if (error) throw error;
      return (data as CashRow[]) ?? [];
    },
  });

  // Premiações do mês (bônus por conquistas)
  const { data: monthAch = [] } = useQuery({
    queryKey: ["month_ach", shopId, periodStart],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("achievements")
        .select("id, badge_name, prize_amount, earned_at, barber_id, paid_at")
        .eq("barbershop_id", shopId)
        .gte("earned_at", start.toISOString())
        .lt("earned_at", end.toISOString())
        .order("earned_at", { ascending: false });
      if (error) throw error;
      return data as { id: string; badge_name: string; prize_amount: number | null; earned_at: string; barber_id: string; paid_at: string | null }[];
    },
  });
  const monthBonusTotal = useMemo(
    () => monthAch.reduce((s, a) => s + Number(a.prize_amount || 0), 0),
    [monthAch],
  );
  const pendingBonusTotal = useMemo(
    () => monthAch.filter((a) => !a.paid_at).reduce((s, a) => s + Number(a.prize_amount || 0), 0),
    [monthAch],
  );
  const pendingAch = useMemo(() => monthAch.filter((a) => !a.paid_at && Number(a.prize_amount || 0) > 0), [monthAch]);

  const payPrize = useMutation({
    mutationFn: async (achId: string) => {
      const { error } = await supabase.rpc("mark_achievement_paid", { p_ach_id: achId });
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success("Premiação paga");
      qc.invalidateQueries({ queryKey: ["month_ach"] });
      qc.invalidateQueries({ queryKey: ["cash_today"] });
      qc.invalidateQueries({ queryKey: ["cash_month"] });
    },
    onError: (e) => toast.error(e instanceof Error ? e.message : "Erro"),
  });

  // Agregados do mês para visualização (com filtro por papel)
  const aggregates = useMemo(() => metricTypes.map((mt) => {
    let items = monthGoals.filter((g) => g.metric_type_id === mt.id);
    if (!isOwner) {
      // Profissional só vê metas dele
      items = items.filter((g) => g.barber_id === myBarberId);
    } else {
      // Owner: evita dupla contagem — prefere meta da loja; se não houver, soma por profissional
      const shopItems = items.filter((g) => g.barber_id === null);
      if (shopItems.length > 0) items = shopItems;
    }
    let target = 0, current = 0;
    for (const g of items) {
      target += Number(g.target_amount || 0);
      current += Number(g.current_value || 0);
    }
    if (mt.unit === "avg" && items.length > 0) { target /= items.length; current /= items.length; }
    const pct = target > 0 ? Math.min(100, (current / target) * 100) : 0;
    return { mt, items, target, current, pct };
  }), [metricTypes, monthGoals, isOwner, myBarberId]);

  const revenueAgg = aggregates.find((a) => a.mt.key === "revenue");

  const dailySeries = useMemo(() => {
    const map = new Map<string, number>();
    for (let i = 6; i >= 0; i--) {
      const d = new Date(); d.setDate(d.getDate() - i);
      map.set(d.toISOString().slice(0, 10), 0);
    }
    for (const t of txs) {
      const key = t.occurred_at.slice(0, 10);
      if (map.has(key)) map.set(key, (map.get(key) ?? 0) + Number(t.amount));
    }
    return Array.from(map.entries()).map(([date, value]) => {
      const d = new Date(date + "T00:00:00");
      return {
        date,
        label: d.toLocaleDateString("pt-BR", { weekday: "short" }).replace(".", ""),
        value,
      };
    });
  }, [txs]);

  const todayTotal = dailySeries[dailySeries.length - 1]?.value ?? 0;
  const yesterdayTotal = dailySeries[dailySeries.length - 2]?.value ?? 0;
  const diffPct = yesterdayTotal > 0 ? ((todayTotal - yesterdayTotal) / yesterdayTotal) * 100 : 0;

  const cashIn = cashToday.filter((c) => c.type === "in").reduce((s, c) => s + Number(c.amount), 0);
  const cashOut = cashToday.filter((c) => c.type === "out").reduce((s, c) => s + Number(c.amount), 0);
  const monthTxTotal = useMemo(() => monthTx.reduce((s, t) => s + Number(t.amount || 0), 0), [monthTx]);
  const barberRevenueMonth = useMemo(() => {
    const map = new Map<string, number>();
    for (const t of monthTx) map.set(t.barber_id, (map.get(t.barber_id) ?? 0) + Number(t.amount || 0));
    return map;
  }, [monthTx]);

  // Destaques do dia
  const highlights = useMemo(() => {
    const todayByBarber = new Map<string, number>();
    for (const t of monthTx) {
      if (t.occurred_at.slice(0, 10) !== today) continue;
      todayByBarber.set(t.barber_id, (todayByBarber.get(t.barber_id) ?? 0) + Number(t.amount || 0));
    }
    const pickTop = (m: Map<string, number>) => {
      let best: { id: string; revenue: number } | null = null;
      for (const [id, r] of m.entries()) {
        if (!best || r > best.revenue) best = { id, revenue: r };
      }
      if (!best) return null;
      const b = barbers.find((x) => x.id === best!.id);
      if (!b) return null;
      return { name: b.name, avatar_color: b.avatar_color ?? null, revenue: best.revenue };
    };
    return { topToday: pickTop(todayByBarber), topMonth: pickTop(barberRevenueMonth) };
  }, [monthTx, barberRevenueMonth, barbers, today]);

  // Relatório do mês — APENAS caixa (financeiro real). Operacional vive em Performance/Metas.
  const report = useMemo(() => {
    const inBy = new Map<string, number>();
    const outBy = new Map<string, number>();
    let inT = 0, outT = 0;
    for (const r of cashMonth) {
      const cat = r.category || "Sem categoria";
      const v = Number(r.amount);
      if (r.type === "in") { inBy.set(cat, (inBy.get(cat) ?? 0) + v); inT += v; }
      else { outBy.set(cat, (outBy.get(cat) ?? 0) + v); outT += v; }
    }
    const sortDesc = (m: Map<string, number>) =>
      Array.from(m.entries()).sort((a, b) => b[1] - a[1]);
    return { inBy: sortDesc(inBy), outBy: sortDesc(outBy), inT, outT, profit: inT - outT };
  }, [cashMonth]);


  const monthIn = useMemo(() => cashMonth.filter(c => c.type === 'in').reduce((s, c) => s + Number(c.amount), 0), [cashMonth]);
  const monthOut = useMemo(() => cashMonth.filter(c => c.type === 'out').reduce((s, c) => s + Number(c.amount), 0), [cashMonth]);
  const monthProfit = monthIn - monthOut;
  const prevMonthProfit = useMemo(() => {
    let i = 0, o = 0;
    for (const c of prevCashMonth) { if (c.type === 'in') i += Number(c.amount); else o += Number(c.amount); }
    return i - o;
  }, [prevCashMonth]);

  const userName = (user?.user_metadata?.full_name as string | undefined) || user?.email?.split("@")[0] || shopName;

  // Feed de hoje (transações + caixa) combinado
  const todayFeed = useMemo(() => {
    const items: Array<{ id: string; kind: 'sale' | 'in' | 'out'; label: string; sub: string; amount: number; ts: string }> = [];
    for (const t of monthTx) {
      if (t.occurred_at.slice(0, 10) !== today) continue;
      const bname = barbers.find(b => b.id === t.barber_id)?.name ?? 'Profissional';
      items.push({
        id: 't-' + t.id, kind: 'sale',
        label: t.service_name || 'Venda',
        sub: bname,
        amount: Number(t.amount), ts: t.occurred_at,
      });
    }
    for (const c of cashToday) {
      items.push({
        id: 'c-' + c.id, kind: c.type,
        label: c.description || c.category || (c.type === 'in' ? 'Entrada' : 'Saída'),
        sub: c.category || '—',
        amount: Number(c.amount), ts: c.date,
      });
    }
    return items.sort((a, b) => b.ts.localeCompare(a.ts));
  }, [monthTx, cashToday, barbers, today]);

  return (
    <div className="space-y-6 pb-6">
      {/* HERO — saudação + saldo + cards + meta + insights */}
      {isOwner ? (
        <div className="relative">
          <div className="absolute right-0 top-0 z-10">
            <DashboardSettings prefs={prefs} onToggle={toggle} onReset={reset} />
          </div>
          {prefs.kpis && (
            <DashboardHero
              greetingName={userName}
              avatarColor={(user?.user_metadata?.avatar_color as string | undefined) || null}
              monthIn={monthIn}
              monthOut={monthOut}
              monthProfit={monthProfit}
              prevMonthProfit={prevMonthProfit}
              todayOperational={todayTotal}
              metaPct={revenueAgg?.pct ?? 0}
              metaCurrent={revenueAgg?.current ?? 0}
              metaTarget={revenueAgg?.target ?? 0}
              metaLabel={revenueAgg?.mt.name ?? "Faturamento"}
              onEntrada={() => setCashOpen({ type: "in" })}
              onSaida={() => setCashOpen({ type: "out" })}
              onMeta={() => nav({ to: "/goals" })}
            />
          )}
        </div>
      ) : (
        <div className="flex items-end justify-between gap-3">
          <div className="min-w-0">
            <p className="text-[11px] font-medium uppercase tracking-[0.18em] text-muted-foreground">Painel</p>
            <h1 className="truncate font-display text-2xl font-semibold tracking-tight md:text-3xl">{shopName}</h1>
          </div>
        </div>
      )}


      {/* Lançamento operacional — conta direto nas metas */}
      {prefs.quickSale && (
        <section className="space-y-2">
          <div className="flex items-end justify-between gap-3 px-1">
            <div>
              <p className="text-[11px] font-medium uppercase tracking-[0.18em] text-muted-foreground">Operacional</p>
              <h2 className="text-base font-semibold">Lançamento rápido</h2>
            </div>
            <span className="shrink-0 rounded-full bg-primary-soft px-2.5 py-1 text-[10px] font-semibold uppercase tracking-wider text-primary">
              Conta nas metas
            </span>
          </div>
          <QuickSaleForm
            shopId={shopId}
            barbers={barbers}
            lockedBarberId={isOwner ? null : myBarberId}
          />
        </section>
      )}

      {/* Conferência caixa × faturamento — só financeiro */}
      {isOwner && prefs.reconciliation && (
        <CashReconciliation
          shopId={shopId}
          date={today}
          compact
          onOpenCashflow={() => nav({ to: "/cashflow" })}
        />
      )}

      {/* Performance Operacional (D/W/M + ranking + metas atingidas) */}
      {isOwner && prefs.operational && (
        <OperationalPerformance
          monthTx={monthTx}
          barbers={barbers}
          activeGoals={activeGoals}
          periodStart={periodStart}
          revenueMetricId={metricTypes.find((m) => m.key === "revenue")?.id ?? null}
          monthTarget={revenueAgg?.target ?? 0}
          monthRevenue={revenueAgg?.current ?? monthTxTotal}
        />
      )}

      {/* Destaques do dia */}
      {isOwner && prefs.highlights && (() => {
        const teamGoals = activeGoals.filter((g) => g.barber_id !== null);
        let sumPct = 0; let count = 0;
        for (const g of teamGoals) {
          const t = Number(g.target_amount) || 0;
          if (t <= 0) continue;
          sumPct += Math.min(100, (Number(g.current_value || 0) / t) * 100);
          count++;
        }
        const teamAvgPct = count > 0 ? sumPct / count : 0;
        return (
          <DailyHighlights
            topToday={highlights.topToday}
            topMonth={highlights.topMonth}
            teamAvgPct={teamAvgPct}
            shopGoalPct={revenueAgg?.pct ?? 0}
            shopRevenue={revenueAgg?.current ?? 0}
            shopTarget={revenueAgg?.target ?? 0}
          />
        );
      })()}

      {/* Atalhos */}
      {prefs.shortcuts && (
      <section className="rounded-2xl border bg-card p-4 shadow-soft">
        <div className="mb-3 flex items-center justify-between">
          <h2 className="text-sm font-semibold">Atalhos</h2>
          <span className="text-[10px] uppercase tracking-wider text-muted-foreground">
            organize por contexto
          </span>
        </div>
        <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
          {isOwner && (
            <QuickAction
              icon={<Wallet className="h-5 w-5" />}
              label="Caixa do dia"
              hint="Fechamento financeiro"
              tone="emerald"
              onClick={() => nav({ to: "/cashflow" })}
            />
          )}
          <QuickAction
            icon={<Target className="h-5 w-5" />}
            label={isOwner ? "Metas e Equipe" : "Minhas metas"}
            hint={isOwner ? "Desempenho + ranking" : "Acompanhar progresso"}
            tone="gold"
            onClick={() => nav({ to: "/goals" })}
          />
          {isOwner && (
            <QuickAction
              icon={<UsersIcon className="h-5 w-5" />}
              label="Equipe"
              hint="Cadastro e comissões"
              tone="primary"
              onClick={() => nav({ to: "/barbers" })}
            />
          )}
        </div>
      </section>
      )}


      {/* Meta principal e indicadores de metas movidos para a tela Metas — Home não influencia ranking */}


      {/* Seções de metas removidas: pertencem à tela Metas. */}


      {/* Atividade de hoje — só para gestor */}
      {isOwner && prefs.activity && (
        <section className="rounded-2xl border bg-card p-5 shadow-soft">
          <div className="mb-3 flex items-center justify-between">
            <div>
              <p className="text-[11px] font-medium uppercase tracking-[0.18em] text-muted-foreground">Hoje</p>
              <h2 className="text-base font-semibold">Atividade</h2>
            </div>
            <div className="text-right text-[11px] text-muted-foreground">
              <div>Operacional <span className="font-semibold text-foreground">{compactBrl(todayTotal)}</span></div>
              <div>Caixa <span className="text-emerald-600 font-semibold">+{compactBrl(cashIn)}</span> <span className="text-rose-600 font-semibold">−{compactBrl(cashOut)}</span></div>
            </div>
          </div>
          {todayFeed.length === 0 ? (
            <p className="rounded-xl border border-dashed p-6 text-center text-xs text-muted-foreground">
              Nenhum lançamento hoje. Toque em uma ação acima para começar.
            </p>
          ) : (
            <ul className="space-y-1.5">
              {todayFeed.slice(0, 6).map((it) => {
                const positive = it.kind !== 'out';
                return (
                  <li key={it.id} className="flex items-center justify-between gap-3 rounded-xl border bg-background/40 px-3 py-2">
                    <div className="flex min-w-0 items-center gap-2.5">
                      <div className={`grid h-8 w-8 place-items-center rounded-lg ${
                        it.kind === 'sale' ? 'bg-primary-soft text-primary' :
                        it.kind === 'in' ? 'bg-emerald-100 text-emerald-700' : 'bg-rose-100 text-rose-700'
                      }`}>
                        {it.kind === 'sale' ? <ShoppingCart className="h-3.5 w-3.5" /> :
                         it.kind === 'in' ? <ArrowUpRight className="h-3.5 w-3.5" /> :
                         <ArrowDownRight className="h-3.5 w-3.5" />}
                      </div>
                      <div className="min-w-0">
                        <div className="truncate text-xs font-medium">{it.label}</div>
                        <div className="truncate text-[10px] text-muted-foreground">{it.sub}</div>
                      </div>
                    </div>
                    <span className={`shrink-0 text-sm font-semibold tabular-nums ${positive ? 'text-emerald-700' : 'text-rose-700'}`}>
                      {positive ? '+' : '−'}{brl(it.amount)}
                    </span>
                  </li>
                );
              })}
            </ul>
          )}
          {todayFeed.length > 6 && (
            <p className="mt-2 text-center text-[11px] text-muted-foreground">+{todayFeed.length - 6} outros</p>
          )}
        </section>
      )}

      {/* Seções avançadas — colapsadas por padrão */}
      {isOwner && prefs.flow7d && (
      <DetailsCard title="Fluxo dos últimos 7 dias" hint={`Total ${compactBrl(dailySeries.reduce((s, d) => s + d.value, 0))}`}>
        <div className="h-48 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={dailySeries} margin={{ top: 10, right: 8, left: -16, bottom: 0 }}>
              <defs>
                <linearGradient id="gFill" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="var(--gold)" stopOpacity={0.5} />
                  <stop offset="100%" stopColor="var(--gold)" stopOpacity={0} />
                </linearGradient>
              </defs>
              <CartesianGrid stroke="var(--border)" strokeDasharray="3 3" vertical={false} />
              <XAxis dataKey="label" tickLine={false} axisLine={false} tick={{ fill: "var(--muted-foreground)", fontSize: 11 }} />
              <YAxis tickFormatter={(v) => compactBrl(Number(v))} tickLine={false} axisLine={false} tick={{ fill: "var(--muted-foreground)", fontSize: 11 }} width={56} />
              <Tooltip
                contentStyle={{ background: "var(--card)", border: "1px solid var(--border)", borderRadius: 12, fontSize: 12 }}
                formatter={(v: number) => [brl(v), "Faturamento"]}
                labelStyle={{ color: "var(--muted-foreground)" }}
              />
              <Area type="monotone" dataKey="value" stroke="var(--gold)" strokeWidth={2.5} fill="url(#gFill)" />
            </AreaChart>
          </ResponsiveContainer>
        </div>
      </DetailsCard>
      )}




      {isOwner && prefs.report && (
      <DetailsCard
        title="Caixa do mês"
        hint={`Saldo ${compactBrl(report.profit)}`}
      >

        <div className="grid gap-3 md:grid-cols-2">
          <CategoryBreakdown title="Entradas" total={report.inT} rows={report.inBy} accent="emerald" />
          <CategoryBreakdown title="Saídas" total={report.outT} rows={report.outBy} accent="rose" />
        </div>
        <div className="mt-3 grid gap-2 md:grid-cols-3">
          <ReportStat label="Entradas (caixa)" value={brl(report.inT)} tone="emerald" hint="financeiro real" />
          <ReportStat label="Despesas" value={brl(report.outT)} tone="rose" />
          <ReportStat
            label="Premiações"
            value={brl(monthBonusTotal)}
            tone="amber"
            hint={pendingBonusTotal > 0 ? `${brl(pendingBonusTotal)} pendentes` : "todas pagas"}
          />
        </div>
        <ProfitWaterfall revenue={report.inT} expenses={report.outT} profit={report.profit} />

        {pendingAch.length > 0 && (
          <div className="mt-4 rounded-xl border border-amber-200 bg-amber-50/60 p-4">
            <div className="mb-2 flex items-center justify-between">
              <div className="text-xs font-semibold text-amber-900">Premiações pendentes ({pendingAch.length})</div>
              <div className="text-xs font-semibold text-amber-900">{brl(pendingBonusTotal)}</div>
            </div>
            <ul className="space-y-1.5">
              {pendingAch.map((a) => {
                const bname = barbers.find((b) => b.id === a.barber_id)?.name ?? "—";
                return (
                  <li key={a.id} className="flex items-center justify-between gap-2 rounded-lg bg-background/70 px-3 py-2 text-xs">
                    <div className="min-w-0">
                      <div className="truncate font-medium">{bname} · {a.badge_name}</div>
                      <div className="text-[10px] text-muted-foreground">{brl(Number(a.prize_amount || 0))}</div>
                    </div>
                    <button
                      onClick={() => payPrize.mutate(a.id)}
                      disabled={payPrize.isPending}
                      className="rounded-md bg-amber-500 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-amber-600 disabled:opacity-50"
                    >
                      Pagar
                    </button>
                  </li>
                );
              })}
            </ul>
          </div>
        )}
      </DetailsCard>
      )}

      {/* Faturamento por profissional movido para a tela Metas (afeta ranking). */}



      {cashOpen && (
        <CashEntryModal
          shopId={shopId}
          defaultType={cashOpen.type}
          onClose={() => setCashOpen(null)}
          onSaved={() => {
            qc.invalidateQueries({ queryKey: ["cash_today"] });
            qc.invalidateQueries({ queryKey: ["cash_month"] });
            setCashOpen(null);
          }}
        />
      )}

    </div>
  );
}

function QuickAction({ icon, label, hint, tone, onClick }: {
  icon: React.ReactNode; label: string; hint: string;
  tone: "primary" | "emerald" | "rose" | "gold"; onClick: () => void;
}) {
  const styles: Record<string, string> = {
    primary: "bg-primary-soft text-primary border-primary/20 hover:border-primary/40",
    emerald: "bg-emerald-50 text-emerald-700 border-emerald-200 hover:border-emerald-300",
    rose: "bg-rose-50 text-rose-700 border-rose-200 hover:border-rose-300",
    gold: "bg-gold-soft text-gold border-gold/30 hover:border-gold/50",
  };
  return (
    <button
      onClick={onClick}
      className={`group flex flex-col items-start gap-2 rounded-xl border p-3 text-left transition active:scale-[0.98] ${styles[tone]}`}
    >
      <div className="grid h-9 w-9 place-items-center rounded-lg bg-card shadow-soft">{icon}</div>
      <div>
        <div className="text-sm font-semibold leading-tight">{label}</div>
        <div className="text-[10px] opacity-70">{hint}</div>
      </div>
    </button>
  );
}

function DetailsCard({ title, hint, action, children, open: openProp, onToggle }: {
  title: string; hint?: string; action?: React.ReactNode; children: React.ReactNode;
  open?: boolean; onToggle?: (v: boolean) => void;
}) {
  const [internal, setInternal] = useState(false);
  const open = openProp ?? internal;
  const setOpen = (v: boolean) => { onToggle ? onToggle(v) : setInternal(v); };
  return (
    <section className="overflow-hidden rounded-2xl border bg-card shadow-soft">
      <button
        type="button"
        onClick={() => setOpen(!open)}
        className="flex w-full items-center justify-between gap-3 px-5 py-4 text-left transition hover:bg-muted/40"
      >
        <div className="min-w-0">
          <p className="text-[11px] font-medium uppercase tracking-[0.18em] text-muted-foreground">Detalhe</p>
          <h2 className="truncate text-base font-semibold">{title}</h2>
        </div>
        <div className="flex shrink-0 items-center gap-3">
          {hint && <span className="text-xs text-muted-foreground">{hint}</span>}
          <ChevronDown className={`h-4 w-4 text-muted-foreground transition-transform ${open ? "rotate-180" : ""}`} />
        </div>
      </button>
      {open && (
        <div className="border-t px-5 pb-5 pt-4">
          {action && <div className="mb-3 flex justify-end">{action}</div>}
          {children}
        </div>
      )}
    </section>
  );
}

function CategoryBreakdown({
  title, total, rows, accent,
}: { title: string; total: number; rows: [string, number][]; accent: "emerald" | "rose" }) {
  const bar = accent === "emerald" ? "bg-emerald-500" : "bg-rose-500";
  const tx = accent === "emerald" ? "text-emerald-700" : "text-rose-700";
  return (
    <div className="rounded-xl border bg-background/40 p-4">
      <div className="mb-3 flex items-center justify-between">
        <span className="text-xs font-medium uppercase tracking-wider text-muted-foreground">{title}</span>
        <span className={`text-sm font-semibold tabular-nums ${tx}`}>{brl(total)}</span>
      </div>
      {rows.length === 0 ? (
        <p className="py-3 text-center text-xs text-muted-foreground">Sem lançamentos no mês</p>
      ) : (
        <ul className="space-y-2">
          {rows.slice(0, 6).map(([cat, v]) => {
            const pct = total > 0 ? (v / total) * 100 : 0;
            return (
              <li key={cat}>
                <div className="mb-1 flex items-center justify-between text-xs">
                  <span className="font-medium">{cat}</span>
                  <span className="tabular-nums text-muted-foreground">{brl(v)}</span>
                </div>
                <div className="h-1.5 overflow-hidden rounded-full bg-secondary">
                  <div className={`h-full ${bar}`} style={{ width: `${pct}%` }} />
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

function ReportStat({ label, value, tone, hint }: {
  label: string; value: string; tone: "emerald" | "rose" | "amber"; hint?: string;
}) {
  const tx = tone === "emerald" ? "text-emerald-700" : tone === "rose" ? "text-rose-700" : "text-amber-700";
  const bg = tone === "emerald" ? "bg-emerald-50" : tone === "rose" ? "bg-rose-50" : "bg-amber-50";
  return (
    <div className={`rounded-xl border ${bg} p-3`}>
      <div className="text-[10px] font-medium uppercase tracking-wider text-muted-foreground">{label}</div>
      <div className={`mt-1 font-display text-lg font-semibold tabular-nums ${tx}`}>{value}</div>
      {hint && <div className="mt-0.5 text-[10px] text-muted-foreground">{hint}</div>}
    </div>
  );
}

function KPI({ icon, label, value, hint, trend }: {
  icon: React.ReactNode; label: string; value: string; hint?: string; trend?: number;
}) {
  const showTrend = typeof trend === "number" && isFinite(trend) && trend !== 0;
  const up = (trend ?? 0) >= 0;
  return (
    <div className="rounded-2xl border bg-card p-3.5 shadow-sm">
      <div className="flex items-center justify-between">
        <span className="flex items-center gap-1.5 text-[10px] font-medium uppercase tracking-wider text-muted-foreground">
          <span className="grid h-5 w-5 place-items-center rounded-md bg-secondary text-foreground/70">{icon}</span>
          {label}
        </span>
        {showTrend && (
          <span className={`flex items-center gap-0.5 text-[10px] font-semibold ${up ? "text-emerald-600" : "text-rose-600"}`}>
            {up ? <TrendingUp className="h-3 w-3" /> : <TrendingDown className="h-3 w-3" />}
            {Math.abs(trend!).toFixed(0)}%
          </span>
        )}
      </div>
      <div className="mt-2 font-display text-xl font-semibold tracking-tight tabular-nums md:text-2xl">{value}</div>
      {hint && <div className="mt-0.5 text-[11px] text-muted-foreground">{hint}</div>}
    </div>
  );
}

/* ============== MODALS ============== */

function LaunchAnyGoalModal({
  shopId, goals, metricTypes, barbers, presetGoalId, onClose, onSaved,
}: {
  shopId: string;
  goals: Goal[];
  metricTypes: MetricType[];
  barbers: Barber[];
  presetGoalId?: string;
  onClose: () => void;
  onSaved: () => void;
}) {
  const presetOwner = presetGoalId
    ? (goals.find((g) => g.id === presetGoalId)?.barber_id ?? "shop")
    : null;
  const ownersWithGoals = useMemo(() => {
    const set = new Set<string>();
    for (const g of goals) set.add(g.barber_id ?? "shop");
    return Array.from(set);
  }, [goals]);
  const [ownerId, setOwnerId] = useState<string>(
    presetOwner ?? ownersWithGoals[0] ?? "shop",
  );
  const ownerGoals = useMemo(
    () => goals.filter((g) => (g.barber_id ?? "shop") === ownerId),
    [goals, ownerId],
  );
  const [goalId, setGoalId] = useState<string>(presetGoalId ?? ownerGoals[0]?.id ?? "");
  useEffect(() => {
    if (!ownerGoals.find((g) => g.id === goalId)) {
      setGoalId(ownerGoals[0]?.id ?? "");
    }
  }, [ownerId, ownerGoals, goalId]);
  const [value, setValue] = useState("");
  const [note, setNote] = useState("");

  const selected = goals.find((g) => g.id === goalId);
  const metric = metricTypes.find((m) => m.id === selected?.metric_type_id);
  const barber = barbers.find((b) => b.id === selected?.barber_id);

  const pct = selected && selected.target_amount > 0
    ? Math.min(100, (Number(selected.current_value) / Number(selected.target_amount)) * 100)
    : 0;

  const goalLabel = (g: Goal) => {
    const mt = metricTypes.find((m) => m.id === g.metric_type_id);
    const owner = g.barber_id ? barbers.find((b) => b.id === g.barber_id)?.name ?? "Profissional" : "Barbearia";
    return g.title || `${mt?.name ?? "Meta"} · ${owner}`;
  };

  const tierFor = (p: number) =>
    p >= 100 ? { label: "Meta batida", icon: Trophy, cls: "bg-emerald-100 text-emerald-700" }
    : p >= 75 ? { label: "Reta final", icon: Flame, cls: "bg-amber-100 text-amber-700" }
    : p >= 40 ? { label: "Em ritmo", icon: Sparkles, cls: "bg-sky-100 text-sky-700" }
    : { label: "Começando", icon: Target, cls: "bg-muted text-muted-foreground" };

  const m = useMutation({
    mutationFn: async () => {
      if (!selected) throw new Error("Escolha uma meta");
      const n = Number(value.replace(",", "."));
      if (!n || n <= 0) throw new Error("Valor inválido");

      // Revenue + tem barber → cria transação (trigger atualiza meta + comissão + XP)
      if (metric?.key === "revenue" && selected.barber_id) {
        const { error } = await supabase.from("transactions").insert({
          barbershop_id: shopId, barber_id: selected.barber_id, amount: n,
          service_name: note || metric.name, payment_method: "cash",
        });
        if (error) throw error;
      } else {
        const newValue = Number(selected.current_value || 0) + n;
        const { error } = await supabase.from("goals").update({ current_value: newValue }).eq("id", selected.id);
        if (error) throw error;
      }
    },
    onSuccess: () => { toast.success("Progresso lançado!"); onSaved(); },
    onError: (e) => toast.error(e instanceof Error ? e.message : "Erro"),
  });

  const submit = (e: FormEvent) => { e.preventDefault(); m.mutate(); };

  if (goals.length === 0) {
    return (
      <ModalShell onClose={onClose} title="Lançar progresso" subtitle="Metas e campanhas">
        <p className="rounded-lg border border-dashed p-6 text-center text-sm text-muted-foreground">
          Nenhuma meta ou campanha ativa.{" "}
          <Link to="/goals" className="text-gold hover:underline">Criar agora</Link>
        </p>
      </ModalShell>
    );
  }

  const tier = tierFor(pct);

  return (
    <ModalShell onClose={onClose} title="Lançar progresso" subtitle="Escolha a meta ou campanha">
      <form onSubmit={submit} className="space-y-4">
        {/* Passo 1: escolha do profissional */}
        <div>
          <div className="mb-1.5 text-[11px] font-medium uppercase tracking-wider text-muted-foreground">
            1. Profissional
          </div>
          <div className="flex flex-wrap gap-1.5">
            {ownersWithGoals.map((oid) => {
              const on = oid === ownerId;
              const name = oid === "shop"
                ? "Barbearia"
                : barbers.find((b) => b.id === oid)?.name ?? "Profissional";
              const count = goals.filter((g) => (g.barber_id ?? "shop") === oid).length;
              return (
                <button
                  type="button"
                  key={oid}
                  onClick={() => setOwnerId(oid)}
                  className={`flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-semibold transition ${
                    on ? "border-gold bg-accent text-foreground" : "text-muted-foreground hover:bg-muted"
                  }`}
                >
                  {oid === "shop" ? <Building2 className="h-3 w-3" /> : <UsersIcon className="h-3 w-3" />}
                  {name}
                  <span className="rounded-full bg-secondary px-1.5 text-[10px] tabular-nums">{count}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Passo 2: lista de metas do profissional */}
        <div>
          <div className="mb-1.5 text-[11px] font-medium uppercase tracking-wider text-muted-foreground">
            2. Meta
          </div>
          <div className="-mx-1 max-h-56 space-y-1.5 overflow-y-auto px-1">
            {ownerGoals.length === 0 ? (
              <p className="rounded-lg border border-dashed p-4 text-center text-xs text-muted-foreground">
                Nenhuma meta para este profissional.{" "}
                <Link to="/goals" className="text-gold hover:underline">Criar</Link>
              </p>
            ) : ownerGoals.map((g) => {
              const mt = metricTypes.find((m) => m.id === g.metric_type_id);
              const p = g.target_amount > 0 ? Math.min(100, (Number(g.current_value) / Number(g.target_amount)) * 100) : 0;
              const on = g.id === goalId;
              return (
                <button
                  type="button"
                  key={g.id}
                  onClick={() => setGoalId(g.id)}
                  className={`w-full rounded-xl border p-3 text-left transition ${
                    on ? "border-gold bg-accent/60" : "hover:bg-muted/50"
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <div className="truncate text-sm font-semibold">{g.title || mt?.name || "Meta"}</div>
                      <div className="truncate text-[11px] text-muted-foreground">
                        {mt?.name ?? "—"} · meta {fmt(Number(g.target_amount), mt?.unit ?? "BRL")}
                      </div>
                    </div>
                    <span className="shrink-0 text-xs font-semibold tabular-nums text-gold">{p.toFixed(0)}%</span>
                  </div>
                  <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-secondary">
                    <div className="h-full bg-gold-grad transition-all" style={{ width: `${p}%` }} />
                  </div>
                </button>
              );
            })}
          </div>
        </div>


        {/* Indicador da meta selecionada */}
        {selected && metric && (
          <div className="rounded-xl border bg-background/40 p-3">
            <div className="flex items-center justify-between">
              <span className="text-[11px] uppercase tracking-wider text-muted-foreground">{goalLabel(selected)}</span>
              <span className={`flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-semibold ${tier.cls}`}>
                <tier.icon className="h-3 w-3" /> {tier.label}
              </span>
            </div>
            <div className="mt-1 flex items-end justify-between">
              <span className="font-display text-lg font-semibold tabular-nums">
                {fmt(Number(selected.current_value), metric.unit)}
              </span>
              <span className="text-xs text-muted-foreground">/ {fmt(Number(selected.target_amount), metric.unit)}</span>
            </div>
            <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-secondary">
              <div className="h-full bg-gold-grad" style={{ width: `${pct}%` }} />
            </div>
          </div>
        )}

        <Field label={metric?.unit === "count" ? "Quantidade a adicionar" : "Valor a adicionar (R$)"}>
          <input required inputMode="decimal" value={value} onChange={(e) => setValue(e.target.value)}
            placeholder={metric?.unit === "count" ? "1" : "0,00"} className="input" />
        </Field>
        {metric?.key === "revenue" && selected?.barber_id && (
          <Field label="Descrição (opcional)">
            <input value={note} onChange={(e) => setNote(e.target.value)} placeholder="Corte + barba" className="input" />
          </Field>
        )}
        {!selected?.barber_id && metric?.key === "revenue" && (
          <p className="text-[11px] text-muted-foreground">
            Meta da barbearia: o valor entra direto no progresso, sem vincular a um profissional.
          </p>
        )}
        <ModalActions onClose={onClose} pending={m.isPending} />
      </form>
    </ModalShell>
  );
}

function CashEntryModal({ shopId, onClose, onSaved, defaultType = "in" }: { shopId: string; onClose: () => void; onSaved: () => void; defaultType?: "in" | "out" }) {
  const [type, setType] = useState<"in" | "out">(defaultType);
  const [amount, setAmount] = useState("");
  const [category, setCategory] = useState<string>("");
  const [description, setDescription] = useState("");

  // Reset categoria ao trocar tipo
  useEffect(() => { setCategory(""); }, [type]);

  const m = useMutation({
    mutationFn: async () => {
      const n = Number(amount.replace(",", "."));
      if (!n || n <= 0) throw new Error("Valor inválido");
      if (!category) throw new Error("Selecione uma categoria");
      const { error } = await supabase.from("cash_flow").insert({
        barbershop_id: shopId, type, amount: n,
        category, description: description || null,
      });
      if (error) throw error;
    },
    onSuccess: () => { toast.success("Lançamento registrado!"); onSaved(); },
    onError: (e) => toast.error(e instanceof Error ? e.message : "Erro"),
  });

  const submit = (e: FormEvent) => { e.preventDefault(); m.mutate(); };

  return (
    <ModalShell onClose={onClose} title="Caixa" subtitle="Lançamento rápido">
      <form onSubmit={submit} className="space-y-4">
        {/* Tipo */}
        <div className="grid grid-cols-2 gap-2">
          <button type="button" onClick={() => setType("in")}
            className={`flex items-center justify-center gap-1.5 rounded-lg border py-2.5 text-sm font-semibold transition ${
              type === "in" ? "border-emerald-500 bg-emerald-50 text-emerald-700" : "text-muted-foreground"
            }`}>
            <ArrowUpRight className="h-4 w-4" /> Entrada
          </button>
          <button type="button" onClick={() => setType("out")}
            className={`flex items-center justify-center gap-1.5 rounded-lg border py-2.5 text-sm font-semibold transition ${
              type === "out" ? "border-rose-500 bg-rose-50 text-rose-700" : "text-muted-foreground"
            }`}>
            <ArrowDownRight className="h-4 w-4" /> Saída
          </button>
        </div>

        {/* Categoria */}
        <div>
          <span className="text-xs font-medium text-muted-foreground">
            {type === "in" ? "Forma de pagamento" : "Categoria da saída"}
          </span>
          <div className={`mt-1.5 grid gap-1.5 ${type === "in" ? "grid-cols-4" : "grid-cols-3 sm:grid-cols-4"}`}>
            {(type === "in" ? IN_METHODS.map((x) => ({ key: x.key, icon: x.icon })) : OUT_CATEGORIES).map(({ key, icon: Icon }) => {
              const on = category === key;
              return (
                <button
                  type="button"
                  key={key}
                  onClick={() => setCategory(key)}
                  className={`flex flex-col items-center gap-1 rounded-lg border px-1 py-2.5 text-[11px] font-medium transition ${
                    on ? "border-gold bg-accent text-foreground" : "text-muted-foreground hover:bg-muted"
                  }`}
                >
                  <Icon className="h-4 w-4" />
                  {key}
                </button>
              );
            })}
          </div>
        </div>

        <Field label="Valor (R$)">
          <input required inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} placeholder="0,00" className="input" />
        </Field>
        <Field label="Descrição (opcional)">
          <input value={description} onChange={(e) => setDescription(e.target.value)} placeholder="Detalhes" className="input" />
        </Field>
        <ModalActions onClose={onClose} pending={m.isPending} />
      </form>
    </ModalShell>
  );
}

function RevenueEditModal({
  shopId, barbers, metricTypes, transactions, cashRows, onClose, onSaved,
}: {
  shopId: string;
  barbers: Barber[];
  metricTypes: MetricType[];
  transactions: RevenueTx[];
  cashRows: CashRow[];
  onClose: () => void;
  onSaved: () => void;
}) {
  const brlMetrics = metricTypes.filter((m) => m.unit === "BRL");
  const revenueMetricId = brlMetrics.find((m) => m.key === "revenue")?.id ?? "";
  const [mode, setMode] = useState<"professional" | "shop">("professional");
  const [barberId, setBarberId] = useState(barbers[0]?.id ?? "");
  const [metricId, setMetricId] = useState<string>(revenueMetricId);
  const [amount, setAmount] = useState("");
  const [description, setDescription] = useState("Faturamento");
  const [editingTx, setEditingTx] = useState<RevenueTx | null>(null);
  const [editingCash, setEditingCash] = useState<CashRow | null>(null);

  const shopEntries = cashRows.filter((c) => c.type === "in");

  const resetForm = () => {
    setEditingTx(null);
    setEditingCash(null);
    setAmount("");
    setDescription("Faturamento");
    setMetricId(revenueMetricId);
  };

  const save = useMutation({
    mutationFn: async () => {
      const n = Number(amount.replace(",", "."));
      if (!n || n <= 0) throw new Error("Valor inválido");

      // metric_type_id: revenue tags as null (sums into revenue automatically); others tag explicitly
      const mt = brlMetrics.find((m) => m.id === metricId);
      const tagMetric = mt && mt.key !== "revenue" ? mt.id : null;

      if (mode === "professional") {
        if (!barberId) throw new Error("Selecione o profissional");
        if (editingTx) {
          const { error } = await supabase.from("transactions").update({
            barber_id: barberId,
            amount: n,
            service_name: description || (mt?.name ?? "Faturamento"),
            metric_type_id: tagMetric,
          }).eq("id", editingTx.id);
          if (error) throw error;
        } else {
          const { error } = await supabase.from("transactions").insert({
            barbershop_id: shopId,
            barber_id: barberId,
            amount: n,
            service_name: description || (mt?.name ?? "Faturamento"),
            payment_method: "cash",
            metric_type_id: tagMetric,
          });
          if (error) throw error;
        }
      } else if (editingCash) {
        const { error } = await supabase.from("cash_flow").update({
          amount: n,
          category: "Faturamento barbearia",
          description: description || "Entrada da barbearia",
        }).eq("id", editingCash.id);
        if (error) throw error;
      } else {
        const { error } = await supabase.from("cash_flow").insert({
          barbershop_id: shopId,
          type: "in",
          amount: n,
          category: "Faturamento barbearia",
          description: description || "Entrada da barbearia",
        });
        if (error) throw error;
      }
    },
    onSuccess: () => { toast.success("Faturamento atualizado!"); onSaved(); },
    onError: (e) => toast.error(e instanceof Error ? e.message : "Erro"),
  });


  const removeTx = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from("transactions").delete().eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => { toast.success("Lançamento removido"); onSaved(); },
    onError: (e) => toast.error(e instanceof Error ? e.message : "Erro"),
  });

  const removeCash = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from("cash_flow").delete().eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => { toast.success("Entrada removida"); onSaved(); },
    onError: (e) => toast.error(e instanceof Error ? e.message : "Erro"),
  });

  const submit = (e: FormEvent) => { e.preventDefault(); save.mutate(); };

  return (
    <ModalShell onClose={onClose} title="Editar faturamento" subtitle="Profissional e barbearia">
      <form onSubmit={submit} className="space-y-4">
        <div className="grid grid-cols-2 gap-2">
          <button type="button" onClick={() => { setMode("professional"); resetForm(); }}
            className={`rounded-lg border py-2.5 text-sm font-semibold transition ${mode === "professional" ? "border-gold bg-accent text-foreground" : "text-muted-foreground"}`}>
            Profissional
          </button>
          <button type="button" onClick={() => { setMode("shop"); resetForm(); }}
            className={`rounded-lg border py-2.5 text-sm font-semibold transition ${mode === "shop" ? "border-gold bg-accent text-foreground" : "text-muted-foreground"}`}>
            Barbearia
          </button>
        </div>

        {mode === "professional" && (
          <Field label="Profissional">
            <select value={barberId} onChange={(e) => setBarberId(e.target.value)} className="input">
              {barbers.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
            </select>
          </Field>
        )}
        {mode === "professional" && brlMetrics.length > 1 && (
          <Field label="Categoria (atualiza a meta correspondente)">
            <select value={metricId} onChange={(e) => setMetricId(e.target.value)} className="input">
              {brlMetrics.map((mt) => <option key={mt.id} value={mt.id}>{mt.name}</option>)}
            </select>
          </Field>
        )}
        <Field label="Valor total / venda (R$)">
          <input required inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} placeholder="0,00" className="input" />
        </Field>
        <Field label="Descrição">
          <input value={description} onChange={(e) => setDescription(e.target.value)} placeholder="Faturamento, venda de produtos..." className="input" />
        </Field>
        <ModalActions onClose={onClose} pending={save.isPending} />
      </form>

      <div className="mt-5 border-t pt-4">
        <div className="mb-2 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
          {mode === "professional" ? "Lançamentos dos profissionais" : "Entradas da barbearia"}
        </div>
        <ul className="max-h-56 space-y-1.5 overflow-y-auto pr-1">
          {(mode === "professional" ? transactions : shopEntries).slice(0, 25).map((row) => {
            const isTx = "barber_id" in row;
            const barber = isTx ? barbers.find((b) => b.id === row.barber_id)?.name ?? "Profissional" : "Barbearia";
            const title = isTx ? (row.service_name || row.description || "Faturamento") : (row.description || row.category || "Entrada");
            return (
              <li key={row.id} className="flex items-center justify-between gap-2 rounded-lg border bg-background/40 px-3 py-2">
                <div className="min-w-0">
                  <div className="truncate text-xs font-semibold">{title}</div>
                  <div className="text-[10px] text-muted-foreground">{barber} · {new Date(isTx ? row.occurred_at : `${row.date}T00:00`).toLocaleDateString("pt-BR")}</div>
                </div>
                <div className="flex shrink-0 items-center gap-1">
                  <span className="text-xs font-bold tabular-nums text-emerald-700">{brl(Number(row.amount || 0))}</span>
                  <button type="button" onClick={() => {
                    if (isTx) { setMode("professional"); setEditingTx(row); setEditingCash(null); setBarberId(row.barber_id); setAmount(String(row.amount).replace(".", ",")); setDescription(row.service_name || row.description || "Faturamento"); setMetricId(row.metric_type_id ?? revenueMetricId); }
                    else { setMode("shop"); setEditingCash(row); setEditingTx(null); setAmount(String(row.amount).replace(".", ",")); setDescription(row.description || row.category || "Entrada da barbearia"); }
                  }} className="grid h-7 w-7 place-items-center rounded-md text-muted-foreground hover:bg-muted hover:text-foreground" aria-label="Editar lançamento">
                    <Pencil className="h-3.5 w-3.5" />
                  </button>
                  <button type="button" onClick={() => {
                    if (!confirm("Remover este lançamento?")) return;
                    if (isTx) removeTx.mutate(row.id); else removeCash.mutate(row.id);
                  }} className="grid h-7 w-7 place-items-center rounded-md text-muted-foreground hover:bg-destructive/10 hover:text-destructive" aria-label="Remover lançamento">
                    <ArrowDownRight className="h-3.5 w-3.5" />
                  </button>
                </div>
              </li>
            );
          })}
        </ul>
      </div>
    </ModalShell>
  );
}

function ModalShell({ children, onClose, title, subtitle }: {
  children: React.ReactNode; onClose: () => void; title: string; subtitle?: string;
}) {
  return (
    <div className="fixed inset-0 z-40 grid place-items-end bg-black/60 backdrop-blur-sm sm:place-items-center" onClick={onClose}>
      <div onClick={(e) => e.stopPropagation()}
        className="w-full max-w-md rounded-t-3xl border bg-card p-6 shadow-elevated sm:rounded-2xl">
        <div className="mb-4">
          <p className="text-[11px] font-medium uppercase tracking-[0.18em] text-muted-foreground">{title}</p>
          {subtitle && <h3 className="text-lg font-semibold">{subtitle}</h3>}
        </div>
        {children}
        <style>{`.input{width:100%;border-radius:.5rem;border:1px solid var(--input);background:var(--background);padding:.55rem .75rem;font-size:.875rem;outline:none;font-family:var(--font-sans)}.input:focus{border-color:color-mix(in oklab,var(--gold) 60%,transparent)}`}</style>
      </div>
    </div>
  );
}

function ModalActions({ onClose, pending, disabled }: { onClose: () => void; pending: boolean; disabled?: boolean }) {
  return (
    <div className="flex gap-2 pt-2">
      <button type="button" onClick={onClose} className="flex-1 rounded-lg border py-2.5 text-sm">Cancelar</button>
      <button type="submit" disabled={pending || disabled}
        className="flex flex-1 items-center justify-center gap-2 rounded-lg bg-gold-grad py-2.5 text-sm font-semibold text-gold-foreground shadow-gold disabled:opacity-50">
        {pending && <Loader2 className="h-4 w-4 animate-spin" />} Salvar
      </button>
    </div>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="block">
      <span className="text-xs font-medium text-muted-foreground">{label}</span>
      <div className="mt-1">{children}</div>
    </label>
  );
}

function ProfitWaterfall({ revenue, expenses, profit }: { revenue: number; expenses: number; profit: number }) {
  const max = Math.max(revenue, 1);
  const wExp = Math.min(100, (expenses / max) * 100);
  const wProf = Math.max(0, Math.min(100, (Math.max(profit, 0) / max) * 100));
  const positive = profit >= 0;
  const Row = ({ label, value, width, bar, text, sign }: { label: string; value: number; width: number; bar: string; text: string; sign?: "+" | "−" | "=" }) => (
    <div className="grid grid-cols-[28px_110px_1fr_120px] items-center gap-2 sm:gap-3">
      <div className="text-center text-base font-bold text-muted-foreground">{sign ?? ""}</div>
      <div className="text-xs font-medium text-muted-foreground">{label}</div>
      <div className="h-7 rounded-md bg-muted/40">
        <div className={`flex h-full items-center rounded-md px-2 ${bar}`} style={{ width: `${Math.max(width, value > 0 ? 6 : 0)}%` }}>
          <span className={`truncate text-[11px] font-semibold ${text}`}>{value > 0 ? brl(value) : ""}</span>
        </div>
      </div>
      <div className={`text-right font-display text-sm font-semibold tabular-nums ${text}`}>{brl(value)}</div>
    </div>
  );
  return (
    <div className="mt-5 rounded-xl border border-dashed bg-background/40 p-4">
      <div className="mb-3 flex items-center justify-between">
        <div className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">Como o lucro é calculado</div>
        <div className="text-[11px] text-muted-foreground">visualização proporcional à receita</div>
      </div>
      <div className="space-y-2">
        <Row label="Receita"     value={revenue}  width={100}  bar="bg-emerald-500" text="text-emerald-700" />
        <Row label="Despesas"    value={expenses} width={wExp} bar="bg-rose-400"    text="text-rose-700"    sign="−" />
        <div className="my-1 border-t border-dashed" />
        <Row
          label="Lucro"
          value={profit}
          width={wProf}
          bar={positive ? "bg-emerald-600" : "bg-rose-600"}
          text={positive ? "text-emerald-800" : "text-rose-800"}
          sign="="
        />
      </div>
    </div>
  );
}

function ProfessionalRevenueQuickEdit({
  shopId, barbers, revenueByBarber, periodStart, periodEnd, onSaved,
}: {
  shopId: string;
  barbers: Barber[];
  revenueByBarber: Map<string, number>;
  periodStart: string;
  periodEnd: string;
  onSaved: () => void;
}) {
  const [editing, setEditing] = useState<string | null>(null);
  const [draft, setDraft] = useState("");
  const [pendingId, setPendingId] = useState<string | null>(null);

  const startEdit = (b: Barber) => {
    setEditing(b.id);
    setDraft(String(revenueByBarber.get(b.id) ?? 0).replace(".", ","));
  };

  const cancel = () => { setEditing(null); setDraft(""); };

  const save = async (b: Barber) => {
    const n = Number(draft.replace(",", "."));
    if (!isFinite(n) || n < 0) { toast.error("Valor inválido"); return; }
    setPendingId(b.id);
    try {
      const startISO = `${periodStart}T00:00:00`;
      const endISO = `${periodEnd}T23:59:59`;
      const { error: delErr } = await supabase
        .from("transactions")
        .delete()
        .eq("barbershop_id", shopId)
        .eq("barber_id", b.id)
        .gte("occurred_at", startISO)
        .lte("occurred_at", endISO);
      if (delErr) throw delErr;
      if (n > 0) {
        const { error: insErr } = await supabase.from("transactions").insert({
          barbershop_id: shopId,
          barber_id: b.id,
          amount: n,
          service_name: "Faturamento do mês",
          payment_method: "cash",
        });
        if (insErr) throw insErr;
      }
      toast.success(`${b.name}: faturamento atualizado`);
      setEditing(null);
      setDraft("");
      onSaved();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Erro ao salvar");
    } finally {
      setPendingId(null);
    }
  };

  return (
    <section className="rounded-2xl border bg-card p-5">
      <div className="mb-3 flex items-center justify-between gap-3">
        <div>
          <p className="text-[11px] font-medium uppercase tracking-[0.18em] text-muted-foreground">Faturamento por profissional</p>
          <h2 className="text-base font-semibold">Edição rápida do mês</h2>
          <p className="mt-0.5 text-[11px] text-muted-foreground">Defina o total faturado de cada profissional — KPIs, metas e ranking atualizam automaticamente.</p>
        </div>
      </div>
      <div className="space-y-2">
        {barbers.length === 0 && (
          <p className="rounded-xl border border-dashed p-6 text-center text-xs text-muted-foreground">Cadastre profissionais para lançar faturamento.</p>
        )}
        {barbers.map((b) => {
          const isEditing = editing === b.id;
          const current = revenueByBarber.get(b.id) ?? 0;
          const busy = pendingId === b.id;
          return (
            <div key={b.id} className="flex items-center justify-between gap-2 rounded-xl border bg-background/40 px-3 py-2.5">
              <span className="truncate text-sm font-semibold">{b.name}</span>
              {isEditing ? (
                <div className="flex items-center gap-1.5">
                  <span className="text-xs text-muted-foreground">R$</span>
                  <input
                    autoFocus
                    inputMode="decimal"
                    value={draft}
                    onChange={(e) => setDraft(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") { e.preventDefault(); save(b); }
                      if (e.key === "Escape") cancel();
                    }}
                    className="w-28 rounded-md border bg-background px-2 py-1 text-right text-sm tabular-nums outline-none focus:border-gold"
                    placeholder="0,00"
                  />
                  <button
                    type="button"
                    onClick={() => save(b)}
                    disabled={busy}
                    className="rounded-md bg-gold-grad px-2.5 py-1 text-[11px] font-semibold text-gold-foreground shadow-gold disabled:opacity-50"
                  >
                    {busy ? <Loader2 className="h-3 w-3 animate-spin" /> : "Salvar"}
                  </button>
                  <button type="button" onClick={cancel} className="rounded-md border px-2 py-1 text-[11px] text-muted-foreground">
                    Cancelar
                  </button>
                </div>
              ) : (
                <div className="flex items-center gap-2">
                  <span className="font-display text-sm font-semibold tabular-nums text-emerald-700">{brl(current)}</span>
                  <button
                    type="button"
                    onClick={() => startEdit(b)}
                    className="grid h-7 w-7 place-items-center rounded-md text-muted-foreground hover:bg-muted hover:text-foreground"
                    aria-label={`Editar faturamento de ${b.name}`}
                  >
                    <Pencil className="h-3.5 w-3.5" />
                  </button>
                </div>
              )}
            </div>
          );
        })}
      </div>
    </section>
  );
}
