
ALTER TABLE public.achievements
  ADD COLUMN IF NOT EXISTS paid_at timestamptz,
  ADD COLUMN IF NOT EXISTS paid_cash_flow_id uuid;

ALTER TABLE public.barbers
  ADD COLUMN IF NOT EXISTS commission_rates jsonb NOT NULL DEFAULT '{}'::jsonb;

CREATE OR REPLACE FUNCTION public.mark_achievement_paid(p_ach_id uuid)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_ach record;
  v_barber text;
  v_cf_id uuid;
BEGIN
  SELECT a.*, b.name AS barber_name
    INTO v_ach
  FROM public.achievements a
  LEFT JOIN public.barbers b ON b.id = a.barber_id
  WHERE a.id = p_ach_id;

  IF v_ach IS NULL THEN RAISE EXCEPTION 'Achievement not found'; END IF;
  IF NOT public.is_barbershop_owner(auth.uid(), v_ach.barbershop_id) THEN
    RAISE EXCEPTION 'Not authorized';
  END IF;
  IF v_ach.paid_at IS NOT NULL THEN RETURN v_ach.paid_cash_flow_id; END IF;
  IF COALESCE(v_ach.prize_amount, 0) <= 0 THEN RETURN NULL; END IF;

  INSERT INTO public.cash_flow (barbershop_id, type, category, amount, description, date, created_by)
  VALUES (v_ach.barbershop_id, 'out', 'Premiação', v_ach.prize_amount,
          COALESCE(v_ach.barber_name, '') || ' · ' || v_ach.badge_name,
          current_date, auth.uid())
  RETURNING id INTO v_cf_id;

  UPDATE public.achievements
    SET paid_at = now(), paid_cash_flow_id = v_cf_id
  WHERE id = p_ach_id;

  RETURN v_cf_id;
END; $$;

CREATE OR REPLACE FUNCTION public.unmark_achievement_paid(p_ach_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_ach record;
BEGIN
  SELECT * INTO v_ach FROM public.achievements WHERE id = p_ach_id;
  IF v_ach IS NULL THEN RETURN; END IF;
  IF NOT public.is_barbershop_owner(auth.uid(), v_ach.barbershop_id) THEN
    RAISE EXCEPTION 'Not authorized';
  END IF;

  IF v_ach.paid_cash_flow_id IS NOT NULL THEN
    DELETE FROM public.cash_flow WHERE id = v_ach.paid_cash_flow_id;
  END IF;
  UPDATE public.achievements
    SET paid_at = NULL, paid_cash_flow_id = NULL
  WHERE id = p_ach_id;
END; $$;
