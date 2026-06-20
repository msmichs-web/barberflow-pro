export type MetricType = { id: string; key: string; name: string; unit: "BRL" | "count" | "avg" };
export type Barber = { id: string; name: string; avatar_color: string | null; commission_pct?: number; commission_rates?: Record<string, number> | null; profile_id?: string | null };
export type Goal = {
  id: string;
  barber_id: string | null;
  metric_type_id: string;
  target_amount: number;
  current_value: number;
  period_start: string;
  period_end: string;
  type: string;
  title: string | null;
  bonus_amount: number | null;
};

export const todayISO = () => new Date().toISOString().slice(0, 10);
