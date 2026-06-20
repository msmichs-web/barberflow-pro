
-- 1) Add optional metric_type_id to transactions to categorize sales
ALTER TABLE public.transactions
  ADD COLUMN IF NOT EXISTS metric_type_id uuid REFERENCES public.metric_types(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS idx_transactions_metric_type ON public.transactions(metric_type_id);
CREATE INDEX IF NOT EXISTS idx_transactions_shop_occurred ON public.transactions(barbershop_id, occurred_at);

-- 2) Rewrite sync_revenue_goals_for_period to handle ALL BRL metrics
--    (revenue uses sum of all transactions; other BRL metrics sum only matching metric_type_id)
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
    -- Revenue goal: sum all transactions of that barber
    UPDATE public.goals g
    SET current_value = COALESCE((
      SELECT SUM(t.amount) FROM public.transactions t
      WHERE t.barbershop_id = g.barbershop_id
        AND t.barber_id = p_barber_id
        AND t.occurred_at::date BETWEEN g.period_start AND g.period_end
    ), 0)
    WHERE g.barbershop_id = p_barbershop_id
      AND g.barber_id = p_barber_id
      AND p_day BETWEEN g.period_start AND g.period_end
      AND (g.metric_type_id = v_revenue_metric_id OR g.metric_type_id IS NULL)
      AND g.type <> 'campaign';

    -- Other BRL metrics: sum transactions tagged with that metric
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

  -- Shop-wide revenue goals (transactions + cash_flow in)
  UPDATE public.goals g
  SET current_value =
    COALESCE((
      SELECT SUM(t.amount) FROM public.transactions t
      WHERE t.barbershop_id = g.barbershop_id
        AND t.occurred_at::date BETWEEN g.period_start AND g.period_end
    ), 0)
    +
    COALESCE((
      SELECT SUM(cf.amount) FROM public.cash_flow cf
      WHERE cf.barbershop_id = g.barbershop_id
        AND cf.type = 'in'
        AND cf.date BETWEEN g.period_start AND g.period_end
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

-- 3) Ensure trigger exists on transactions to auto-sync goals
DROP TRIGGER IF EXISTS trg_transactions_sync_goals ON public.transactions;
CREATE TRIGGER trg_transactions_sync_goals
AFTER INSERT OR UPDATE OR DELETE ON public.transactions
FOR EACH ROW EXECUTE FUNCTION public.sync_revenue_goals_from_transaction();

-- 4) Ensure trigger exists on cash_flow for shop revenue
DROP TRIGGER IF EXISTS trg_cash_flow_sync_goals ON public.cash_flow;
CREATE TRIGGER trg_cash_flow_sync_goals
AFTER INSERT OR UPDATE OR DELETE ON public.cash_flow
FOR EACH ROW EXECUTE FUNCTION public.sync_shop_revenue_goals_from_cash_flow();

-- 5) Backfill: recompute current_value for all active BRL goals from existing transactions
DO $$
DECLARE r record;
BEGIN
  FOR r IN SELECT DISTINCT barbershop_id, barber_id, occurred_at::date AS d FROM public.transactions LOOP
    PERFORM public.sync_revenue_goals_for_period(r.barbershop_id, r.barber_id, r.d);
  END LOOP;
END $$;
