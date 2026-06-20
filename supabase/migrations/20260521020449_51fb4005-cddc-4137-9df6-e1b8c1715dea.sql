-- 1) Normalização de categoria nas entradas de caixa
CREATE OR REPLACE FUNCTION public.cash_flow_normalize_category()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
DECLARE
  v_norm text;
BEGIN
  IF NEW.type = 'in' AND NEW.category IS NOT NULL THEN
    v_norm := lower(unaccent_safe(NEW.category));
    -- mapear variações comuns para chaves canônicas
    NEW.category := CASE
      WHEN v_norm IN ('pix') THEN 'pix'
      WHEN v_norm IN ('credito', 'crédito', 'cartao credito', 'cartao de credito', 'cartão de crédito') THEN 'credito'
      WHEN v_norm IN ('debito', 'débito', 'cartao debito', 'cartao de debito', 'cartão de débito') THEN 'debito'
      WHEN v_norm IN ('dinheiro', 'cash', 'especie', 'espécie') THEN 'dinheiro'
      WHEN v_norm IN ('outros', 'outro', 'others') THEN 'outros'
      ELSE NEW.category
    END;
  END IF;
  RETURN NEW;
END;
$$;

-- helper unaccent simples (sem extensão extra)
CREATE OR REPLACE FUNCTION public.unaccent_safe(t text)
RETURNS text
LANGUAGE sql
IMMUTABLE
SET search_path = public
AS $$
  SELECT translate(
    coalesce(t,''),
    'áàâãäéèêëíìîïóòôõöúùûüçÁÀÂÃÄÉÈÊËÍÌÎÏÓÒÔÕÖÚÙÛÜÇ',
    'aaaaaeeeeiiiiooooouuuucAAAAAEEEEIIIIOOOOOUUUUC'
  );
$$;

DROP TRIGGER IF EXISTS trg_cash_flow_normalize_category ON public.cash_flow;
CREATE TRIGGER trg_cash_flow_normalize_category
BEFORE INSERT OR UPDATE OF category, type ON public.cash_flow
FOR EACH ROW
EXECUTE FUNCTION public.cash_flow_normalize_category();

-- 2) RPC de conferência caixa × faturamento
CREATE OR REPLACE FUNCTION public.get_cash_reconciliation(p_shop uuid, p_date date)
RETURNS jsonb
LANGUAGE plpgsql
STABLE SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_result jsonb;
  v_total_op numeric := 0;
  v_total_cash numeric := 0;
  v_closed boolean := false;
BEGIN
  IF NOT public.is_barbershop_member(auth.uid(), p_shop) THEN
    RAISE EXCEPTION 'Não autorizado';
  END IF;

  WITH ops AS (
    SELECT lower(coalesce(payment_method,'outros')) AS method, SUM(amount)::numeric AS total
    FROM public.transactions
    WHERE barbershop_id = p_shop
      AND occurred_at::date = p_date
    GROUP BY 1
  ),
  cash AS (
    SELECT lower(coalesce(category,'outros')) AS method, SUM(amount)::numeric AS total
    FROM public.cash_flow
    WHERE barbershop_id = p_shop
      AND date = p_date
      AND type = 'in'
    GROUP BY 1
  ),
  keys AS (
    SELECT unnest(ARRAY['pix','credito','debito','dinheiro','outros']) AS method
    UNION
    SELECT method FROM ops
    UNION
    SELECT method FROM cash
  ),
  merged AS (
    SELECT k.method,
      COALESCE(o.total, 0) AS operational,
      COALESCE(c.total, 0) AS cash,
      COALESCE(c.total, 0) - COALESCE(o.total, 0) AS diff
    FROM keys k
    LEFT JOIN ops o ON o.method = k.method
    LEFT JOIN cash c ON c.method = k.method
  )
  SELECT jsonb_build_object(
    'methods', COALESCE(jsonb_agg(to_jsonb(m) ORDER BY m.method), '[]'::jsonb),
    'total_operational', COALESCE(SUM(m.operational), 0),
    'total_cash', COALESCE(SUM(m.cash), 0),
    'total_diff', COALESCE(SUM(m.diff), 0)
  )
  INTO v_result
  FROM merged m;

  SELECT EXISTS(
    SELECT 1 FROM public.cash_flow
    WHERE barbershop_id = p_shop AND date = p_date AND type = 'in'
  ) INTO v_closed;

  RETURN v_result || jsonb_build_object('closed', v_closed, 'date', p_date);
END;
$$;