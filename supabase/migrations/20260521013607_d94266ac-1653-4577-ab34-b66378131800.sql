
-- 1. Vínculo cash_flow <-> transactions
ALTER TABLE public.transactions
  ADD COLUMN IF NOT EXISTS cash_flow_id uuid;

CREATE INDEX IF NOT EXISTS idx_transactions_cash_flow_id
  ON public.transactions(cash_flow_id);

ALTER TABLE public.cash_flow
  ADD COLUMN IF NOT EXISTS closed_at timestamptz;

-- 2. RPC: fechar caixa do dia
CREATE OR REPLACE FUNCTION public.close_cashflow_day(
  p_shop uuid,
  p_date date,
  p_barber_id uuid
) RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_count int := 0;
  v_metric_id uuid;
  r record;
BEGIN
  IF NOT public.is_barbershop_manager(auth.uid(), p_shop) THEN
    RAISE EXCEPTION 'Não autorizado';
  END IF;

  IF NOT EXISTS (SELECT 1 FROM public.barbers WHERE id = p_barber_id AND barbershop_id = p_shop) THEN
    RAISE EXCEPTION 'Profissional inválido';
  END IF;

  SELECT id INTO v_metric_id FROM public.metric_types
   WHERE barbershop_id = p_shop AND key = 'revenue' LIMIT 1;

  FOR r IN
    SELECT id, amount, category, description
    FROM public.cash_flow
    WHERE barbershop_id = p_shop
      AND date = p_date
      AND type = 'in'
      AND closed_at IS NULL
      AND amount > 0
  LOOP
    INSERT INTO public.transactions
      (barbershop_id, barber_id, amount, payment_method, service_name, description, occurred_at, metric_type_id, cash_flow_id, created_by)
    VALUES
      (p_shop, p_barber_id, r.amount,
       lower(coalesce(r.category, 'cash')),
       'Caixa ' || to_char(p_date, 'DD/MM'),
       r.description,
       (p_date::timestamp + time '12:00')::timestamptz,
       v_metric_id, r.id, auth.uid());

    UPDATE public.cash_flow SET closed_at = now() WHERE id = r.id;
    v_count := v_count + 1;
  END LOOP;

  RETURN v_count;
END;
$$;

REVOKE EXECUTE ON FUNCTION public.close_cashflow_day(uuid, date, uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.close_cashflow_day(uuid, date, uuid) TO authenticated;

-- 3. Cleanup: apagar linha fechada do caixa apaga a transação filha
CREATE OR REPLACE FUNCTION public.cash_flow_delete_cleanup()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF OLD.closed_at IS NOT NULL THEN
    DELETE FROM public.transactions WHERE cash_flow_id = OLD.id;
  END IF;
  RETURN OLD;
END;
$$;

DROP TRIGGER IF EXISTS trg_cash_flow_delete_cleanup ON public.cash_flow;
CREATE TRIGGER trg_cash_flow_delete_cleanup
  BEFORE DELETE ON public.cash_flow
  FOR EACH ROW EXECUTE FUNCTION public.cash_flow_delete_cleanup();

-- 4. Reset solicitado: apagar todas as transactions
DELETE FROM public.transactions;

-- ressincronizar metas do mês atual (zera revenue de todas as goals ativas)
DO $$
DECLARE r record;
BEGIN
  FOR r IN
    SELECT DISTINCT barbershop_id, barber_id, period_start
    FROM public.goals
    WHERE current_date BETWEEN period_start AND period_end
  LOOP
    PERFORM public.sync_revenue_goals_for_period(r.barbershop_id, r.barber_id, current_date);
  END LOOP;
END $$;
