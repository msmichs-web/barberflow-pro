import { useMemo, useState } from "react";
import { Area, AreaChart, CartesianGrid, Line, ResponsiveContainer, Tooltip, XAxis, YAxis, ReferenceLine } from "recharts";
import { brl, compactBrl } from "@/lib/format";

type Range = "daily" | "weekly" | "monthly";
type Tx = { amount: number; occurred_at: string };

export function GoalsEvolutionChart({
  transactions,
  monthTarget,
  monthRevenue,
}: {
  transactions: Tx[];
  monthTarget: number;
  monthRevenue: number;
}) {
  const [range, setRange] = useState<Range>("daily");

  const series = useMemo(() => {
    const now = new Date();
    if (range === "daily") {
      // últimos 14 dias
      const map = new Map<string, number>();
      for (let i = 13; i >= 0; i--) {
        const d = new Date(now); d.setDate(d.getDate() - i);
        map.set(d.toISOString().slice(0, 10), 0);
      }
      for (const t of transactions) {
        const k = t.occurred_at.slice(0, 10);
        if (map.has(k)) map.set(k, (map.get(k) ?? 0) + Number(t.amount));
      }
      return Array.from(map.entries()).map(([date, value]) => ({
        label: new Date(date + "T00:00:00").toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit" }),
        value,
      }));
    }
    if (range === "weekly") {
      // últimas 8 semanas (rolling)
      const buckets = new Map<string, { start: Date; end: Date; total: number }>();
      for (let i = 7; i >= 0; i--) {
        const end = new Date(now); end.setDate(end.getDate() - i * 7);
        const start = new Date(end); start.setDate(start.getDate() - 6);
        const key = start.toISOString().slice(0, 10);
        buckets.set(key, { start, end, total: 0 });
      }
      for (const t of transactions) {
        const td = new Date(t.occurred_at);
        for (const b of buckets.values()) {
          if (td >= b.start && td <= b.end) { b.total += Number(t.amount); break; }
        }
      }
      return Array.from(buckets.entries()).map(([_, b]) => ({
        label: `${b.start.toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit" })}`,
        value: b.total,
      }));
    }
    // monthly — últimos 6 meses
    const map = new Map<string, number>();
    for (let i = 5; i >= 0; i--) {
      const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
      const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
      map.set(key, 0);
    }
    for (const t of transactions) {
      const d = new Date(t.occurred_at);
      const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
      if (map.has(key)) map.set(key, (map.get(key) ?? 0) + Number(t.amount));
    }
    return Array.from(map.entries()).map(([key, value]) => {
      const [y, m] = key.split("-").map(Number);
      return {
        label: new Date(y, m - 1, 1).toLocaleDateString("pt-BR", { month: "short" }).replace(".", ""),
        value,
      };
    });
  }, [transactions, range]);

  // Linha de ritmo necessário no recorte diário
  const paceLine = useMemo(() => {
    if (range !== "daily" || monthTarget <= 0) return null;
    const now = new Date();
    const daysInMonth = new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate();
    return monthTarget / daysInMonth;
  }, [range, monthTarget]);

  const pct = monthTarget > 0 ? Math.min(100, (monthRevenue / monthTarget) * 100) : 0;
  const total = series.reduce((s, p) => s + p.value, 0);

  return (
    <section className="rounded-2xl border bg-card p-4 shadow-soft md:p-5">
      <div className="mb-3 flex flex-wrap items-end justify-between gap-3">
        <div className="min-w-0">
          <p className="text-[11px] font-medium uppercase tracking-[0.18em] text-muted-foreground">Evolução</p>
          <h2 className="text-base font-semibold">Desempenho</h2>
        </div>
        <div className="flex shrink-0 rounded-full border bg-background p-1 text-[11px] font-semibold">
          {(["daily", "weekly", "monthly"] as Range[]).map((r) => (
            <button
              key={r}
              onClick={() => setRange(r)}
              className={`rounded-full px-3 py-1.5 min-h-[32px] transition ${
                range === r ? "bg-primary text-primary-foreground" : "text-muted-foreground"
              }`}
            >
              {r === "daily" ? "Diário" : r === "weekly" ? "Semanal" : "Mensal"}
            </button>
          ))}
        </div>
      </div>

      <div className="grid gap-4 md:grid-cols-[1fr_auto] md:items-center">
        <div className="h-56 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={series} margin={{ top: 10, right: 8, left: -16, bottom: 0 }}>
              <defs>
                <linearGradient id="gEvo" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="var(--gold)" stopOpacity={0.45} />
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
              {paceLine !== null && (
                <ReferenceLine y={paceLine} stroke="var(--muted-foreground)" strokeDasharray="4 4" label={{ value: `Ritmo`, position: "right", fill: "var(--muted-foreground)", fontSize: 10 }} />
              )}
              <Area type="monotone" dataKey="value" stroke="var(--gold)" strokeWidth={2.5} fill="url(#gEvo)" />
            </AreaChart>
          </ResponsiveContainer>
        </div>

        {/* Círculo de progresso */}
        <div className="flex items-center justify-center md:flex-col md:gap-2">
          <ProgressRing pct={pct} />
          <div className="ml-4 md:ml-0 md:text-center">
            <div className="text-[10px] uppercase tracking-wider text-muted-foreground">Total período</div>
            <div className="font-num text-base font-semibold tabular-nums">{compactBrl(total)}</div>
          </div>
        </div>
      </div>
    </section>
  );
}

function ProgressRing({ pct }: { pct: number }) {
  const clamped = Math.max(0, Math.min(100, pct));
  const stroke = 8;
  const r = (50 - stroke / 2);
  const c = 2 * Math.PI * r;
  const offset = c * (1 - clamped / 100);
  const color = clamped >= 100 ? "text-emerald-500" : clamped >= 75 ? "text-amber-500" : clamped >= 40 ? "text-sky-500" : "text-violet-500";
  return (
    <div className={`relative ${color}`} style={{ width: 96, height: 96 }}>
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
      <div className="absolute inset-0 flex flex-col items-center justify-center">
        <span className="font-num text-lg font-bold tabular-nums text-foreground">{clamped.toFixed(0)}%</span>
        <span className="text-[9px] uppercase tracking-wider text-muted-foreground">Meta</span>
      </div>
    </div>
  );
}
