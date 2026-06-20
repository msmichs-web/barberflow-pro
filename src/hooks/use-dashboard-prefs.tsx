import { useCallback, useEffect, useState } from "react";

export type DashboardWidget =
  | "kpis"
  | "quickSale"
  | "reconciliation"
  | "highlights"
  | "operational"
  | "shortcuts"
  | "activity"
  | "flow7d"
  | "report";

const DEFAULTS: Record<DashboardWidget, boolean> = {
  kpis: true,
  quickSale: true,
  reconciliation: false,
  highlights: true,
  operational: true,
  shortcuts: true,
  activity: true,
  flow7d: false,
  report: false,
};

const KEY = "dashboard-widgets-v1";

export function useDashboardPrefs() {
  const [prefs, setPrefs] = useState<Record<DashboardWidget, boolean>>(DEFAULTS);

  useEffect(() => {
    try {
      const raw = localStorage.getItem(KEY);
      if (raw) setPrefs({ ...DEFAULTS, ...JSON.parse(raw) });
    } catch {
      /* noop */
    }
  }, []);

  const toggle = useCallback((k: DashboardWidget) => {
    setPrefs((p) => {
      const next = { ...p, [k]: !p[k] };
      try {
        localStorage.setItem(KEY, JSON.stringify(next));
      } catch {
        /* noop */
      }
      return next;
    });
  }, []);

  const reset = useCallback(() => {
    try {
      localStorage.removeItem(KEY);
    } catch {
      /* noop */
    }
    setPrefs(DEFAULTS);
  }, []);

  return { prefs, toggle, reset };
}
