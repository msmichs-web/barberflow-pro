import { useEffect } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";

/**
 * Mantém metas, transações e caixa sincronizados em tempo real.
 * Sempre que uma transação operacional é lançada (de qualquer dispositivo),
 * o trigger no banco atualiza goals.current_value e este hook invalida
 * as queries do dashboard/metas — fechando o ciclo
 * operacional → metas → indicadores sem ação manual.
 */
export function useRealtimeSync(shopId: string | null | undefined) {
  const qc = useQueryClient();

  useEffect(() => {
    if (!shopId) return;
    const filter = `barbershop_id=eq.${shopId}`;
    const invalidate = () => {
      qc.invalidateQueries({ queryKey: ["goals_all"] });
      qc.invalidateQueries({ queryKey: ["goals"] });
      qc.invalidateQueries({ queryKey: ["tx_month_by_barber"] });
      qc.invalidateQueries({ queryKey: ["month_ach"] });
      qc.invalidateQueries({ queryKey: ["goals_month_ach"] });
      qc.invalidateQueries({ queryKey: ["cash_today"] });
      qc.invalidateQueries({ queryKey: ["cash_month"] });
      qc.invalidateQueries({ queryKey: ["dashboard"] });
      qc.invalidateQueries({ queryKey: ["ranking"] });
    };
    const ch = supabase
      .channel(`rt-shop-${shopId}`)
      .on("postgres_changes", { event: "*", schema: "public", table: "transactions", filter }, invalidate)
      .on("postgres_changes", { event: "*", schema: "public", table: "goals", filter }, invalidate)
      .subscribe();
    return () => {
      supabase.removeChannel(ch);
    };
  }, [shopId, qc]);
}
