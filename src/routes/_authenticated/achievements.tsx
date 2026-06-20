import { createFileRoute } from "@tanstack/react-router";
import { useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import { Medal, Lock, Trophy, Gift, Scissors, Flame, Target, TrendingUp, Award } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useCurrentShop } from "@/hooks/use-current-shop";
import { brl, compactBrl, monthRange } from "@/lib/format";

export const Route = createFileRoute("/_authenticated/achievements")({
  component: AchievementsPage,
});

const ICONS: Record<string, React.ComponentType<{ className?: string }>> = {
  first_service: Scissors,
  goal_100: Target,
  goal_120: Trophy,
  revenue_10k: TrendingUp,
  veteran_30: Award,
  campaign: Gift,
};

const CATALOG = [
  { code: "goal_100",    title: "Meta Mensal Concluída", desc: "Atingiu 100% da meta do mês",   prize: 50 },
  { code: "goal_120",    title: "Super Meta",            desc: "Ultrapassou a meta mensal",     prize: 100 },
  { code: "revenue_10k", title: "Elite de Faturamento",  desc: "Faturou R$ 10.000 em um mês",   prize: 150 },
  { code: "campaign",    title: "Campanha Concluída",    desc: "Completou uma campanha ativa",  prize: 0 },
  { code: "first_service", title: "Primeiro Serviço",    desc: "Registrou o 1º atendimento",    prize: 20 },
  { code: "veteran_30",  title: "Veterano",              desc: "30 dias diferentes atendendo",  prize: 80 },
];

type AchRow = {
  barber_id: string;
  badge_key: string;
  prize_amount: number | null;
  earned_at: string;
};
type BarberRow = { id: string; name: string; avatar_color: string | null };

function initials(name: string) {
  return name.split(" ").filter(Boolean).slice(0, 2).map((w) => w[0]?.toUpperCase()).join("");
}

function AchievementsPage() {
  const { data: shop } = useCurrentShop();
  const { start } = useMemo(() => monthRange(), []);

  const { data: barbers = [] } = useQuery({
    queryKey: ["barbers_ach", shop?.id],
    enabled: !!shop,
    queryFn: async (): Promise<BarberRow[]> => {
      const { data, error } = await supabase
        .from("barbers").select("id, name, avatar_color")
        .eq("barbershop_id", shop!.id).eq("active", true);
      if (error) throw error;
      return (data as BarberRow[]) ?? [];
    },
  });

  const { data: ach = [] } = useQuery({
    queryKey: ["achievements_full", shop?.id],
    enabled: !!shop,
    queryFn: async (): Promise<AchRow[]> => {
      const { data, error } = await supabase
        .from("achievements")
        .select("barber_id, badge_key, prize_amount, earned_at")
        .eq("barbershop_id", shop!.id);
      if (error) throw error;
      return (data as AchRow[]) ?? [];
    },
  });

  const totals = useMemo(() => {
    const totalShop = ach.reduce((s, a) => s + Number(a.prize_amount || 0), 0);
    const monthRows = ach.filter((a) => new Date(a.earned_at) >= start);
    const totalMonth = monthRows.reduce((s, a) => s + Number(a.prize_amount || 0), 0);

    const byBarber = new Map<string, { total: number; month: number; count: number; keys: Set<string> }>();
    for (const a of ach) {
      const v = byBarber.get(a.barber_id) ?? { total: 0, month: 0, count: 0, keys: new Set() };
      v.total += Number(a.prize_amount || 0);
      v.count += 1;
      v.keys.add(a.badge_key);
      if (new Date(a.earned_at) >= start) v.month += Number(a.prize_amount || 0);
      byBarber.set(a.barber_id, v);
    }
    return { totalShop, totalMonth, byBarber };
  }, [ach, start]);

  const unlockedKeys = useMemo(() => {
    const s = new Set<string>();
    for (const a of ach) {
      if (a.badge_key.startsWith("campaign_")) s.add("campaign");
      else s.add(a.badge_key);
    }
    return s;
  }, [ach]);

  return (
    <div className="space-y-6">
      <div>
        <p className="text-[11px] font-medium uppercase tracking-[0.18em] text-muted-foreground">Premiações</p>
        <h1 className="font-display text-2xl font-semibold tracking-tight md:text-3xl">Conquistas</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          {unlockedKeys.size} de {CATALOG.length} tipos desbloqueados · {ach.length} medalhas no total
        </p>
      </div>

      {/* KPIs de premiação */}
      <div className="grid grid-cols-2 gap-3">
        <div className="rounded-2xl border bg-gradient-to-br from-emerald-500/10 to-emerald-500/5 p-4">
          <div className="flex items-center gap-1.5 text-[11px] font-medium uppercase tracking-wider text-muted-foreground">
            <Gift className="h-3.5 w-3.5 text-emerald-600" /> Pago no mês
          </div>
          <div className="mt-2 font-display text-2xl font-semibold tabular-nums text-emerald-700">{brl(totals.totalMonth)}</div>
          <div className="mt-0.5 text-[11px] text-muted-foreground">Bônus a pagar aos profissionais</div>
        </div>
        <div className="rounded-2xl border bg-gradient-to-br from-amber-500/10 to-amber-500/5 p-4">
          <div className="flex items-center gap-1.5 text-[11px] font-medium uppercase tracking-wider text-muted-foreground">
            <Trophy className="h-3.5 w-3.5 text-amber-600" /> Acumulado
          </div>
          <div className="mt-2 font-display text-2xl font-semibold tabular-nums text-amber-700">{brl(totals.totalShop)}</div>
          <div className="mt-0.5 text-[11px] text-muted-foreground">Histórico de premiações</div>
        </div>
      </div>

      {/* Por profissional */}
      <section className="rounded-2xl border bg-card p-5">
        <div className="mb-3 flex items-center justify-between">
          <h2 className="text-base font-semibold">Bônus por profissional</h2>
          <span className="text-[11px] text-muted-foreground">Mês atual</span>
        </div>
        {barbers.length === 0 ? (
          <p className="rounded-xl border border-dashed p-6 text-center text-sm text-muted-foreground">
            Nenhum profissional ativo.
          </p>
        ) : (
          <ul className="space-y-2">
            {barbers
              .map((b) => ({ b, info: totals.byBarber.get(b.id) ?? { total: 0, month: 0, count: 0, keys: new Set<string>() } }))
              .sort((a, b) => b.info.month - a.info.month)
              .map(({ b, info }) => (
                <li key={b.id} className="flex items-center gap-3 rounded-xl border bg-background/40 p-3">
                  <div className="grid h-10 w-10 shrink-0 place-items-center rounded-xl text-xs font-bold text-white"
                    style={{ background: b.avatar_color || "var(--gold)" }}>
                    {initials(b.name)}
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-sm font-semibold">{b.name}</div>
                    <div className="text-[11px] text-muted-foreground">
                      {info.count} medalha{info.count === 1 ? "" : "s"} · {compactBrl(info.total)} acumulado
                    </div>
                  </div>
                  <div className="text-right">
                    <div className="text-sm font-bold tabular-nums text-emerald-700">{brl(info.month)}</div>
                    <div className="text-[10px] uppercase tracking-wider text-muted-foreground">mês</div>
                  </div>
                </li>
              ))}
          </ul>
        )}
      </section>

      {/* Catálogo */}
      <section>
        <h2 className="mb-3 text-base font-semibold">Catálogo de conquistas</h2>
        <div className="grid grid-cols-2 gap-3">
          {CATALOG.map((a) => {
            const isUnlocked = unlockedKeys.has(a.code);
            const Icon = ICONS[a.code] ?? Medal;
            return (
              <div
                key={a.code}
                className={`rounded-2xl border p-4 transition ${
                  isUnlocked ? "border-gold/40 bg-gold/10 shadow-sm" : "bg-card opacity-60"
                }`}
              >
                <div className="flex items-center justify-between">
                  <div
                    className={`grid h-10 w-10 place-items-center rounded-xl ${
                      isUnlocked ? "bg-gold-grad text-gold-foreground shadow-gold" : "bg-muted text-muted-foreground"
                    }`}
                  >
                    {isUnlocked ? <Icon className="h-5 w-5" /> : <Lock className="h-4 w-4" />}
                  </div>
                  <span className={`flex items-center gap-0.5 rounded-full px-2 py-0.5 text-[10px] font-bold ${
                    isUnlocked ? "bg-emerald-100 text-emerald-700" : "bg-secondary text-muted-foreground"
                  }`}>
                    <Gift className="h-2.5 w-2.5" /> {brl(a.prize)}
                  </span>
                </div>
                <div className="mt-3 text-sm font-semibold">{a.title}</div>
                <div className="text-xs text-muted-foreground">{a.desc}</div>
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
}
