import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";

export type ReconMethod = {
  method: string;
  operational: number;
  cash: number;
  diff: number;
};

export type Reconciliation = {
  methods: ReconMethod[];
  total_operational: number;
  total_cash: number;
  total_diff: number;
  closed: boolean;
  date: string;
};

export function useReconciliation(shopId: string | undefined, date: string) {
  return useQuery({
    queryKey: ["reconciliation", shopId, date],
    enabled: !!shopId,
    queryFn: async (): Promise<Reconciliation> => {
      const { data, error } = await supabase.rpc("get_cash_reconciliation", {
        p_shop: shopId!,
        p_date: date,
      });
      if (error) throw error;
      const raw = data as unknown as Reconciliation;
      const methods = (raw.methods ?? []).map((m) => ({
        ...m,
        operational: Number(m.operational || 0),
        cash: Number(m.cash || 0),
        diff: Number(m.diff || 0),
      }));
      return {
        methods,
        total_operational: Number(raw.total_operational || 0),
        total_cash: Number(raw.total_cash || 0),
        total_diff: Number(raw.total_diff || 0),
        closed: !!raw.closed,
        date: raw.date,
      };
    },
  });
}

const LABELS: Record<string, string> = {
  pix: "Pix",
  credito: "Crédito",
  debito: "Débito",
  dinheiro: "Dinheiro",
  outros: "Outros",
};
export const methodLabel = (k: string) => LABELS[k] ?? k;
