import { useMemo } from "react";
import { brl, compactBrl } from "@/lib/format";

export type TeamRankRow = {
  id: string;
  name: string;
  avatar_color: string | null;
  revenue: number;
  target: number;
  appointments: number;
  prevRevenue?: number;
  forecast?: number;
};

function initials(name: string) {
  return name.split(" ").filter(Boolean).slice(0, 2).map((w) => w[0]?.toUpperCase()).join("");
}

export function TeamRankingList({
  rows,
  onSelect,
  selectedId,
}: {
  rows: TeamRankRow[];
  onSelect?: (id: string) => void;
  selectedId?: string | null;
}) {
  const ranked = useMemo(() => {
    const list = rows.map((r) => {
      const pct = r.target > 0 ? Math.min(999, (r.revenue / r.target) * 100) : 0;
      const trend = r.prevRevenue && r.prevRevenue > 0 ? ((r.revenue - r.prevRevenue) / r.prevRevenue) * 100 : 0;
      const ticket = r.appointments > 0 ? r.revenue / r.appointments : 0;
      return { ...r, pct, trend, ticket };
    });
    list.sort((a, b) => (b.revenue - a.revenue));
    return list;
  }, [rows]);

  if (ranked.length === 0) {
    return (
      <div className="rounded-xl border border-dashed bg-card/40 p-6 text-center text-xs text-muted-foreground">
        Sem profissionais ativos.
      </div>
    );
  }

  return (
    <ul className="divide-y divide-border/60 overflow-hidden rounded-xl border bg-card">
      {ranked.map((r, i) => {
        const pos = i + 1;
        const isSelected = selectedId === r.id;
        const barColor =
          r.pct >= 100 ? "bg-emerald-500"
          : r.pct >= 75 ? "bg-amber-500"
          : r.pct >= 40 ? "bg-sky-500"
          : "bg-violet-500";
        const trendCls = r.trend > 0 ? "text-emerald-600" : r.trend < 0 ? "text-rose-600" : "text-muted-foreground";
        const trendStr = r.trend === 0 ? "—" : `${r.trend > 0 ? "+" : ""}${r.trend.toFixed(0)}%`;

        return (
          <li key={r.id}>
            <button
              type="button"
              onClick={() => onSelect?.(r.id)}
              className={`flex w-full items-center gap-3 px-4 py-3 text-left transition hover:bg-muted/40 ${
                isSelected ? "bg-muted/60" : ""
              }`}
            >
              {/* posição + avatar compactos */}
              <span className="w-5 shrink-0 text-center font-num text-xs font-semibold tabular-nums text-muted-foreground">
                {pos}
              </span>
              <span
                className="grid h-8 w-8 shrink-0 place-items-center rounded-full text-[10px] font-semibold text-white"
                style={{ background: r.avatar_color || "var(--muted-foreground)" }}
              >
                {initials(r.name)}
              </span>

              <div className="min-w-0 flex-1">
                <div className="flex items-baseline justify-between gap-2">
                  <span className="truncate text-sm font-medium">{r.name}</span>
                  <span className="shrink-0 font-num text-sm font-semibold tabular-nums">{brl(r.revenue)}</span>
                </div>
                <div className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-muted-foreground tabular-nums">
                  <span className="font-medium text-foreground/80">{r.pct.toFixed(0)}% meta</span>
                  {typeof r.forecast === "number" && r.forecast > 0 && (
                    <>
                      <span className="text-border">·</span>
                      <span>Prev. <span className="font-medium text-foreground/80">{compactBrl(r.forecast)}</span></span>
                    </>
                  )}
                  <span className="text-border">·</span>
                  <span className={`font-medium ${trendCls}`}>{trendStr}</span>
                </div>
                <div className="mt-2 h-1 overflow-hidden rounded-full bg-secondary">
                  <div
                    className={`h-full ${barColor} transition-all`}
                    style={{ width: `${Math.max(2, Math.min(100, r.pct))}%` }}
                  />
                </div>
              </div>
            </button>
          </li>
        );
      })}
    </ul>
  );
}
