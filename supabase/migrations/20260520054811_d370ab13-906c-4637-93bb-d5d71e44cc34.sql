-- Corrigir chave da métrica Faturamento para 'revenue' (padrão usado em todo o app)
UPDATE public.metric_types
SET key = 'revenue'
WHERE key = 'faturamento';

-- Ressincronizar metas de faturamento do mês atual para todas as lojas
DO $$
DECLARE r record;
BEGIN
  FOR r IN
    SELECT DISTINCT g.barbershop_id, g.barber_id
    FROM public.goals g
    WHERE current_date BETWEEN g.period_start AND g.period_end
  LOOP
    PERFORM public.sync_revenue_goals_for_period(r.barbershop_id, r.barber_id, current_date);
  END LOOP;
END $$;