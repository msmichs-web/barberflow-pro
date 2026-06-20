DROP TRIGGER IF EXISTS a_tx_handle_new_transaction ON public.transactions;
DROP TRIGGER IF EXISTS z_tx_sync_revenue_goals ON public.transactions;
DROP TRIGGER IF EXISTS z_cash_flow_sync_shop_revenue_goals ON public.cash_flow;

CREATE OR REPLACE FUNCTION public.sync_revenue_goals_for_period(
  p_barbershop_id uuid,
  p_barber_id uuid,
  p_day date
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_revenue_metric_id uuid;
BEGIN
  IF p_barbershop_id IS NULL OR p_day IS NULL THEN
    RETURN;
  END IF;

  SELECT id INTO v_revenue_metric_id
  FROM public.metric_types
  WHERE barbershop_id = p_barbershop_id AND key = 'revenue'
  LIMIT 1;

  IF p_barber_id IS NOT NULL THEN
    UPDATE public.goals g
    SET current_value = COALESCE((
      SELECT SUM(t.amount)
      FROM public.transactions t
      WHERE t.barbershop_id = g.barbershop_id
        AND t.barber_id = p_barber_id
        AND t.occurred_at::date BETWEEN g.period_start AND g.period_end
    ), 0)
    WHERE g.barbershop_id = p_barbershop_id
      AND g.barber_id = p_barber_id
      AND p_day BETWEEN g.period_start AND g.period_end
      AND (g.metric_type_id = v_revenue_metric_id OR g.metric_type_id IS NULL)
      AND g.type <> 'campaign';
  END IF;

  UPDATE public.goals g
  SET current_value =
    COALESCE((
      SELECT SUM(t.amount)
      FROM public.transactions t
      WHERE t.barbershop_id = g.barbershop_id
        AND t.occurred_at::date BETWEEN g.period_start AND g.period_end
    ), 0)
    +
    COALESCE((
      SELECT SUM(cf.amount)
      FROM public.cash_flow cf
      WHERE cf.barbershop_id = g.barbershop_id
        AND cf.type = 'in'
        AND cf.date BETWEEN g.period_start AND g.period_end
    ), 0)
  WHERE g.barbershop_id = p_barbershop_id
    AND g.barber_id IS NULL
    AND p_day BETWEEN g.period_start AND g.period_end
    AND (g.metric_type_id = v_revenue_metric_id OR g.metric_type_id IS NULL)
    AND g.type <> 'campaign';
END;
$$;

CREATE OR REPLACE FUNCTION public.sync_revenue_goals_from_transaction()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_pct numeric;
BEGIN
  IF TG_OP = 'INSERT' THEN
    PERFORM public.sync_revenue_goals_for_period(NEW.barbershop_id, NEW.barber_id, NEW.occurred_at::date);
    PERFORM public.check_achievements(NEW.barber_id, NEW.barbershop_id);
    RETURN NEW;
  ELSIF TG_OP = 'UPDATE' THEN
    SELECT commission_pct INTO v_pct FROM public.barbers WHERE id = NEW.barber_id;
    v_pct := COALESCE(v_pct, 50);

    UPDATE public.commissions
    SET barber_id = NEW.barber_id,
        barbershop_id = NEW.barbershop_id,
        gross_value = NEW.amount,
        commission_pct = v_pct,
        commission_value = NEW.amount * v_pct / 100,
        period_month = to_char(NEW.occurred_at, 'YYYY-MM')
    WHERE transaction_id = NEW.id;

    PERFORM public.sync_revenue_goals_for_period(OLD.barbershop_id, OLD.barber_id, OLD.occurred_at::date);
    PERFORM public.sync_revenue_goals_for_period(NEW.barbershop_id, NEW.barber_id, NEW.occurred_at::date);
    PERFORM public.check_achievements(NEW.barber_id, NEW.barbershop_id);
    RETURN NEW;
  ELSE
    DELETE FROM public.commissions WHERE transaction_id = OLD.id;
    PERFORM public.sync_revenue_goals_for_period(OLD.barbershop_id, OLD.barber_id, OLD.occurred_at::date);
    RETURN OLD;
  END IF;
END;
$$;

CREATE OR REPLACE FUNCTION public.sync_shop_revenue_goals_from_cash_flow()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF TG_OP IN ('INSERT', 'UPDATE') THEN
    PERFORM public.sync_revenue_goals_for_period(NEW.barbershop_id, NULL, NEW.date);
  END IF;
  IF TG_OP IN ('UPDATE', 'DELETE') THEN
    PERFORM public.sync_revenue_goals_for_period(OLD.barbershop_id, NULL, OLD.date);
  END IF;

  IF TG_OP = 'DELETE' THEN
    RETURN OLD;
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER a_tx_handle_new_transaction
AFTER INSERT ON public.transactions
FOR EACH ROW
EXECUTE FUNCTION public.handle_new_transaction();

CREATE TRIGGER z_tx_sync_revenue_goals
AFTER INSERT OR UPDATE OR DELETE ON public.transactions
FOR EACH ROW
EXECUTE FUNCTION public.sync_revenue_goals_from_transaction();

CREATE TRIGGER z_cash_flow_sync_shop_revenue_goals
AFTER INSERT OR UPDATE OR DELETE ON public.cash_flow
FOR EACH ROW
EXECUTE FUNCTION public.sync_shop_revenue_goals_from_cash_flow();