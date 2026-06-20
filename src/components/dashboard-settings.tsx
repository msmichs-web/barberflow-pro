import { useEffect, useRef, useState } from "react";
import { Settings2 } from "lucide-react";
import type { DashboardWidget } from "@/hooks/use-dashboard-prefs";

const LABELS: Record<DashboardWidget, string> = {
  kpis: "Indicadores do dia",
  quickSale: "Lançamento operacional",
  reconciliation: "Conferência de caixa",
  highlights: "Destaques do dia",
  operational: "Performance operacional",
  shortcuts: "Atalhos",
  activity: "Atividade de hoje",
  flow7d: "Fluxo 7 dias",
  report: "Relatório do mês",
};

export function DashboardSettings({
  prefs,
  onToggle,
  onReset,
  hidden,
}: {
  prefs: Record<DashboardWidget, boolean>;
  onToggle: (k: DashboardWidget) => void;
  onReset: () => void;
  hidden?: DashboardWidget[];
}) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const h = (e: MouseEvent) => {
      if (!ref.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", h);
    return () => document.removeEventListener("mousedown", h);
  }, [open]);

  const keys = (Object.keys(LABELS) as DashboardWidget[]).filter(
    (k) => !hidden?.includes(k),
  );

  return (
    <div className="relative" ref={ref}>
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        className="grid h-9 w-9 place-items-center rounded-full border bg-card text-muted-foreground transition hover:text-foreground"
        aria-label="Configurar painel"
      >
        <Settings2 className="h-4 w-4" />
      </button>
      {open && (
        <div className="absolute right-0 z-40 mt-2 w-64 rounded-2xl border bg-popover p-3 shadow-lg">
          <div className="mb-2 flex items-center justify-between">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
              Widgets
            </span>
            <button
              type="button"
              onClick={onReset}
              className="text-[11px] text-muted-foreground transition hover:text-foreground"
            >
              Restaurar
            </button>
          </div>
          <ul className="space-y-0.5">
            {keys.map((k) => (
              <li key={k}>
                <label className="flex cursor-pointer items-center justify-between gap-2 rounded-lg px-2 py-1.5 text-xs transition hover:bg-muted/60">
                  <span>{LABELS[k]}</span>
                  <input
                    type="checkbox"
                    checked={prefs[k]}
                    onChange={() => onToggle(k)}
                    className="h-4 w-4 accent-primary"
                  />
                </label>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
