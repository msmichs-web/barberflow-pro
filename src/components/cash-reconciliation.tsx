import { useReconciliation, methodLabel, type ReconMethod } from "@/hooks/use-reconciliation";
import { brl, compactBrl } from "@/lib/format";
import { AlertTriangle, CheckCircle2, Wallet, Loader2 } from "lucide-react";

type Props = {
  shopId: string;
  date: string;
  compact?: boolean;
  onOpenCashflow?: () => void;
};

function statusFor(m: ReconMethod, closed: boolean) {
  if (!closed) return "neutral" as const;
  if (Math.abs(m.diff) < 0.005) return "ok" as const;
  const pct = m.operational > 0 ? Math.abs(m.diff) / m.operational : 1;
  if (pct <= 0.02) return "warn" as const;
  return "bad" as const;
}

export function CashReconciliation({ shopId, date, compact, onOpenCashflow }: Props) {
  const { data, isLoading } = useReconciliation(shopId, date);

  if (isLoading) {
    return (
      <div className="grid place-items-center rounded-2xl border bg-card p-6 text-xs text-muted-foreground">
        <Loader2 className="h-4 w-4 animate-spin" />
      </div>
    );
  }
  if (!data) return null;

  const visible = data.methods.filter(
    (m) => m.operational > 0 || m.cash > 0 || ["pix", "credito", "debito", "dinheiro"].includes(m.method),
  );

  const totalStatus = !data.closed
    ? "neutral"
    : Math.abs(data.total_diff) < 0.005
      ? "ok"
      : Math.abs(data.total_diff) / Math.max(1, data.total_operational) <= 0.02
        ? "warn"
        : "bad";

  return (
    <section className="rounded-2xl border bg-card p-4 shadow-soft">
      <div className="mb-3 flex items-start justify-between gap-3">
        <div>
          <p className="text-[11px] font-medium uppercase tracking-[0.18em] text-muted-foreground">Conferência</p>
          <h2 className="text-sm font-semibold">Caixa × Faturamento</h2>
          {!data.closed && (
            <p className="mt-0.5 text-[11px] text-muted-foreground">Caixa aberto — feche o dia para conferir.</p>
          )}
        </div>
        <StatusBadge status={totalStatus} value={data.total_diff} closed={data.closed} />
      </div>

      <div className="overflow-hidden rounded-xl border">
        <div className="grid grid-cols-4 gap-2 border-b bg-muted/40 px-3 py-1.5 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
          <div>Método</div>
          <div className="text-right">Operacional</div>
          <div className="text-right">Caixa real</div>
          <div className="text-right">Diferença</div>
        </div>
        {visible.map((m) => {
          const s = statusFor(m, data.closed);
          return (
            <div key={m.method} className="grid grid-cols-4 items-center gap-2 border-b px-3 py-2 text-xs last:border-b-0">
              <div className="font-medium">{methodLabel(m.method)}</div>
              <div className="text-right tabular-nums text-muted-foreground">{compact ? compactBrl(m.operational) : brl(m.operational)}</div>
              <div className="text-right tabular-nums text-muted-foreground">{compact ? compactBrl(m.cash) : brl(m.cash)}</div>
              <div className={`text-right tabular-nums font-semibold ${
                s === "ok" ? "text-emerald-700"
                : s === "warn" ? "text-amber-700"
                : s === "bad" ? "text-rose-700"
                : "text-muted-foreground"
              }`}>
                {s === "ok" && data.closed ? "✓" : (m.diff > 0 ? "+" : "") + (compact ? compactBrl(m.diff) : brl(m.diff))}
              </div>
            </div>
          );
        })}
      </div>

      {onOpenCashflow && (
        <button
          onClick={onOpenCashflow}
          className="mt-3 flex w-full items-center justify-center gap-1.5 rounded-xl border bg-background py-2 text-xs font-semibold text-foreground transition hover:bg-muted"
        >
          <Wallet className="h-3.5 w-3.5" />
          {data.closed ? "Ver caixa do dia" : "Fechar caixa agora"}
        </button>
      )}
    </section>
  );
}

function StatusBadge({ status, value, closed }: { status: "ok" | "warn" | "bad" | "neutral"; value: number; closed: boolean }) {
  if (!closed) {
    return (
      <span className="shrink-0 rounded-full bg-muted px-2.5 py-1 text-[11px] font-semibold text-muted-foreground">
        Aberto
      </span>
    );
  }
  if (status === "ok") {
    return (
      <span className="flex shrink-0 items-center gap-1 rounded-full bg-emerald-100 px-2.5 py-1 text-[11px] font-semibold text-emerald-700">
        <CheckCircle2 className="h-3 w-3" /> Conferido
      </span>
    );
  }
  return (
    <span className={`flex shrink-0 items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-semibold ${
      status === "warn" ? "bg-amber-100 text-amber-800" : "bg-rose-100 text-rose-700"
    }`}>
      <AlertTriangle className="h-3 w-3" />
      {(value > 0 ? "+" : "") + brl(value)}
    </span>
  );
}
