
-- Allow shop-level goals (no specific barber)
ALTER TABLE public.goals ALTER COLUMN barber_id DROP NOT NULL;

-- Update transaction trigger to also feed shop-level revenue goals
CREATE OR REPLACE FUNCTION public.handle_new_transaction()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_pct numeric;
  v_yesterday date;
  v_revenue_metric_id uuid;
BEGIN
  SELECT commission_pct INTO v_pct FROM public.barbers WHERE id = NEW.barber_id;
  v_pct := COALESCE(v_pct, 50);

  INSERT INTO public.commissions (barbershop_id, barber_id, transaction_id, gross_value, commission_pct, commission_value, period_month)
  VALUES (NEW.barbershop_id, NEW.barber_id, NEW.id, NEW.amount, v_pct, NEW.amount * v_pct / 100, to_char(NEW.occurred_at, 'YYYY-MM'));

  -- Per-barber revenue goals
  UPDATE public.goals SET current_value = current_value + NEW.amount
   WHERE barber_id = NEW.barber_id
     AND barbershop_id = NEW.barbershop_id
     AND NEW.occurred_at::date BETWEEN period_start AND period_end;

  -- Shop-level revenue goals (barber_id IS NULL) — only for revenue metric
  SELECT id INTO v_revenue_metric_id FROM public.metric_types
    WHERE barbershop_id = NEW.barbershop_id AND key = 'revenue' LIMIT 1;

  IF v_revenue_metric_id IS NOT NULL THEN
    UPDATE public.goals SET current_value = current_value + NEW.amount
     WHERE barbershop_id = NEW.barbershop_id
       AND barber_id IS NULL
       AND metric_type_id = v_revenue_metric_id
       AND NEW.occurred_at::date BETWEEN period_start AND period_end;
  END IF;

  INSERT INTO public.xp_ledger (barber_id, barbershop_id, amount, reason, reference_id)
  VALUES (NEW.barber_id, NEW.barbershop_id, GREATEST(1, ROUND(NEW.amount))::int, 'Serviço lançado', NEW.id);

  v_yesterday := (NEW.occurred_at::date) - 1;
  INSERT INTO public.streaks (barber_id, barbershop_id, current_streak, longest_streak, last_service_date)
  VALUES (NEW.barber_id, NEW.barbershop_id, 1, 1, NEW.occurred_at::date)
  ON CONFLICT (barber_id) DO UPDATE
    SET current_streak = CASE
        WHEN public.streaks.last_service_date = NEW.occurred_at::date THEN public.streaks.current_streak
        WHEN public.streaks.last_service_date = v_yesterday THEN public.streaks.current_streak + 1
        ELSE 1
      END,
      longest_streak = GREATEST(public.streaks.longest_streak, CASE
        WHEN public.streaks.last_service_date = NEW.occurred_at::date THEN public.streaks.current_streak
        WHEN public.streaks.last_service_date = v_yesterday THEN public.streaks.current_streak + 1
        ELSE 1
      END),
      last_service_date = NEW.occurred_at::date,
      updated_at = now();

  PERFORM public.check_achievements(NEW.barber_id, NEW.barbershop_id);
  RETURN NEW;
END; $function$;
