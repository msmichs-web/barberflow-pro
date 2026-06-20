
-- Remove a influência do cash_flow nas metas (Home não deve mexer em metas/ranking).
-- 1. Remove o trigger que sincronizava goals quando cash_flow mudava.
DROP TRIGGER IF EXISTS sync_shop_revenue_goals_cf_ins ON public.cash_flow;
DROP TRIGGER IF EXISTS sync_shop_revenue_goals_cf_upd ON public.cash_flow;
DROP TRIGGER IF EXISTS sync_shop_revenue_goals_cf_del ON public.cash_flow;
DROP TRIGGER IF EXISTS trg_sync_shop_revenue_goals_from_cash_flow ON public.cash_flow;

-- 2. Reescreve a função sync_revenue_goals_for_period removendo a soma do cash_flow nas metas da loja.
CREATE OR REPLACE FUNCTION public.sync_revenue_goals_for_period(p_barbershop_id uuid, p_barber_id uuid, p_day date)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_revenue_metric_id uuid;
BEGIN
  IF p_barbershop_id IS NULL OR p_day IS NULL THEN RETURN; END IF;

  SELECT id INTO v_revenue_metric_id
  FROM public.metric_types
  WHERE barbershop_id = p_barbershop_id AND key = 'revenue'
  LIMIT 1;

  -- Per-barber goals
  IF p_barber_id IS NOT NULL THEN
    UPDATE public.goals g
    SET current_value = COALESCE((
      SELECT SUM(t.amount) FROM public.transactions t
      WHERE t.barbershop_id = g.barbershop_id
        AND t.barber_id = p_barber_id
        AND t.occurred_at::date BETWEEN g.period_start AND g.period_end
        AND (t.metric_type_id IS NULL OR t.metric_type_id = v_revenue_metric_id)
    ), 0)
    WHERE g.barbershop_id = p_barbershop_id
      AND g.barber_id = p_barber_id
      AND p_day BETWEEN g.period_start AND g.period_end
      AND (g.metric_type_id = v_revenue_metric_id OR g.metric_type_id IS NULL)
      AND g.type <> 'campaign';

    UPDATE public.goals g
    SET current_value = COALESCE((
      SELECT SUM(t.amount) FROM public.transactions t
      WHERE t.barbershop_id = g.barbershop_id
        AND t.barber_id = p_barber_id
        AND t.metric_type_id = g.metric_type_id
        AND t.occurred_at::date BETWEEN g.period_start AND g.period_end
    ), 0)
    FROM public.metric_types mt
    WHERE g.metric_type_id = mt.id
      AND mt.unit = 'BRL'
      AND mt.key <> 'revenue'
      AND g.barbershop_id = p_barbershop_id
      AND g.barber_id = p_barber_id
      AND p_day BETWEEN g.period_start AND g.period_end
      AND g.type <> 'campaign';
  END IF;

  -- Shop-wide revenue goals (APENAS transactions; cash_flow NÃO conta)
  UPDATE public.goals g
  SET current_value = COALESCE((
    SELECT SUM(t.amount) FROM public.transactions t
    WHERE t.barbershop_id = g.barbershop_id
      AND t.occurred_at::date BETWEEN g.period_start AND g.period_end
      AND (t.metric_type_id IS NULL OR t.metric_type_id = v_revenue_metric_id)
  ), 0)
  WHERE g.barbershop_id = p_barbershop_id
    AND g.barber_id IS NULL
    AND p_day BETWEEN g.period_start AND g.period_end
    AND (g.metric_type_id = v_revenue_metric_id OR g.metric_type_id IS NULL)
    AND g.type <> 'campaign';

  -- Shop-wide other BRL metrics
  UPDATE public.goals g
  SET current_value = COALESCE((
    SELECT SUM(t.amount) FROM public.transactions t
    WHERE t.barbershop_id = g.barbershop_id
      AND t.metric_type_id = g.metric_type_id
      AND t.occurred_at::date BETWEEN g.period_start AND g.period_end
  ), 0)
  FROM public.metric_types mt
  WHERE g.metric_type_id = mt.id
    AND mt.unit = 'BRL'
    AND mt.key <> 'revenue'
    AND g.barbershop_id = p_barbershop_id
    AND g.barber_id IS NULL
    AND p_day BETWEEN g.period_start AND g.period_end
    AND g.type <> 'campaign';
END;
$function$;

-- 3. Re-sincroniza metas ativas para limpar valores acumulados de cash_flow.
DO $$
DECLARE r record;
BEGIN
  FOR r IN SELECT DISTINCT barbershop_id, period_start FROM public.goals
           WHERE current_date BETWEEN period_start AND period_end
  LOOP
    PERFORM public.sync_revenue_goals_for_period(r.barbershop_id, NULL, current_date);
  END LOOP;
END $$;
