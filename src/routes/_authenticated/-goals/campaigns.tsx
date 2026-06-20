import { useMemo, useState } from "react";
import { Gift, Trash2, Calendar, Crown, Trophy, Zap, Flame, Sparkles } from "lucide-react";

import { brl } from "@/lib/format";
import type { Barber, Goal, MetricType } from "./types";
import { todayISO } from "./types";

const fmt = (n: number, unit: MetricType["unit"]) =>
  unit === "count" ? `${Math.round(n)}` : brl(n);

function tierFor(pct: number) {
  if (pct >= 100) return { label: "Lendário", color: "from-amber-400 to-amber-600", icon: Crown };
  if (pct >= 75)  return { label: "Mestre",   color: "from-emerald-400 to-emerald-600", icon: Trophy };
  if (pct >= 50)  return { label: "Avançado", color: "from-sky-400 to-sky-600", icon: Zap };
  if (pct >= 25)  return { label: "Em ritmo", color: "from-violet-400 to-violet-600", icon: Flame };
  return { label: "Começando", color: "from-zinc-400 to-zinc-600", icon: Sparkles };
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

function CampaignCard({ goal, metric, barber, onRemove }: {
  goal: Goal; metric: MetricType; barber: Barber | null | undefined; onRemove: () => void;
}) {
  const target = Number(goal.target_amount);
  const done = Number(goal.current_value || 0);
  const pct = target > 0 ? Math.min(100, (done / target) * 100) : 0;
  const tier = tierFor(pct);
  const today = todayISO();
  const isActive = goal.period_start <= today && goal.period_end >= today;
  const isFuture = goal.period_start > today;
  const isPast = goal.period_end < today;
  const statusLabel = isFuture ? "Em breve" : isPast ? "Encerrada" : "Em andamento";
  const statusColor = isFuture ? "bg-sky-100 text-sky-700" : isPast ? "bg-zinc-100 text-zinc-600" : "bg-emerald-100 text-emerald-700";

  return (
    <li className="overflow-hidden rounded-2xl border bg-card shadow-sm">
      <div className={`h-1 w-full bg-gradient-to-r ${tier.color}`} />
      <div className="p-4">
        <div className="flex items-start justify-between gap-2">
          <div className="flex items-center gap-2">
            <div className={`grid h-9 w-9 place-items-center rounded-xl bg-gradient-to-br ${tier.color} text-white`}>
              <Gift className="h-4 w-4" />
            </div>
            <div className="min-w-0">
              <div className="text-sm font-semibold">{goal.title || `Campanha ${metric.name}`}</div>
              <div className="text-[11px] text-muted-foreground">
                {metric.name} · {barber ? barber.name : "Todos"}
              </div>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <span className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${statusColor}`}>{statusLabel}</span>
            <button onClick={onRemove} className="text-muted-foreground hover:text-destructive" aria-label="Remover">
              <Trash2 className="h-4 w-4" />
            </button>
          </div>
        </div>
        <div className="mt-3 flex items-end justify-between">
          <div className="font-display text-2xl font-semibold tabular-nums">{fmt(done, metric.unit)}</div>
          <div className="text-right">
            <div className="text-xs text-muted-foreground">de {fmt(target, metric.unit)}</div>
            <div className="text-xs font-semibold text-gold tabular-nums">{pct.toFixed(0)}%</div>
          </div>
        </div>
        <div className="mt-2 h-2 overflow-hidden rounded-full bg-secondary">
          <div className={`h-full bg-gradient-to-r ${tier.color} transition-all`} style={{ width: `${pct}%`, opacity: isActive ? 1 : 0.5 }} />
        </div>
        <div className="mt-2 flex items-center gap-1 text-[11px] text-muted-foreground">
          <Calendar className="h-3 w-3" />
          {new Date(goal.period_start + "T00:00").toLocaleDateString("pt-BR")} – {new Date(goal.period_end + "T00:00").toLocaleDateString("pt-BR")}
        </div>
      </div>
    </li>
  );
}

export default function CampaignsSelector({
  campaigns, metricTypes, barbers, onRemove,
}: {
  campaigns: Goal[];
  metricTypes: MetricType[];
  barbers: Barber[];
  onRemove: (id: string) => void;
}) {
  const today = todayISO();
  const sorted = useMemo(() => {
    const score = (g: Goal) => {
      if (g.period_start <= today && g.period_end >= today) return 0;
      if (g.period_start > today) return 1;
      return 2;
    };
    return [...campaigns].sort((a, b) => score(a) - score(b) || b.period_start.localeCompare(a.period_start));
  }, [campaigns, today]);

  const [selectedId, setSelectedId] = useState<string>("");

  if (campaigns.length === 0) {
    return <EmptyPanel icon={<Gift className="h-5 w-5" />} title="Nenhuma campanha ativa" hint="Crie desafios com período customizado: indicações, vendas, e mais." />;
  }

  const selected = sorted.find((g) => g.id === selectedId) ?? null;
  const activeCount = sorted.filter((g) => g.period_start <= today && g.period_end >= today).length;
  const futureCount = sorted.filter((g) => g.period_start > today).length;
  const pastCount = sorted.filter((g) => g.period_end < today).length;

  return (
    <div className="space-y-3">
      <div className="rounded-2xl border bg-card p-4">
        <div className="mb-2 flex items-center justify-between gap-2">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-muted-foreground">Selecionar campanha</p>
            <p className="text-[10px] text-muted-foreground">
              {activeCount} ativa{activeCount === 1 ? "" : "s"} · {futureCount} futura{futureCount === 1 ? "" : "s"} · {pastCount} encerrada{pastCount === 1 ? "" : "s"}
            </p>
          </div>
          <Gift className="h-4 w-4 text-gold" />
        </div>
        <select
          value={selectedId}
          onChange={(e) => setSelectedId(e.target.value)}
          className="w-full rounded-lg border bg-background px-3 py-2.5 text-sm font-medium outline-none focus:border-[color:var(--gold)]"
        >
          <option value="">Escolha uma campanha para visualizar…</option>
          {sorted.map((g) => {
            const mt = metricTypes.find((m) => m.id === g.metric_type_id);
            const status = g.period_start > today ? "Em breve" : g.period_end < today ? "Encerrada" : "Em andamento";
            return (
              <option key={g.id} value={g.id}>
                {g.title || mt?.name || "Campanha"} · {status}
              </option>
            );
          })}
        </select>
      </div>

      {selected ? (() => {
        const mt = metricTypes.find((m) => m.id === selected.metric_type_id);
        if (!mt) return null;
        const barber = selected.barber_id ? barbers.find((b) => b.id === selected.barber_id) : null;
        return (
          <ul>
            <CampaignCard goal={selected} metric={mt} barber={barber} onRemove={() => onRemove(selected.id)} />
          </ul>
        );
      })() : (
        <div className="rounded-2xl border border-dashed bg-card/40 p-8 text-center text-xs text-muted-foreground">
          Selecione uma campanha acima para ver o progresso.
        </div>
      )}
    </div>
  );
}
