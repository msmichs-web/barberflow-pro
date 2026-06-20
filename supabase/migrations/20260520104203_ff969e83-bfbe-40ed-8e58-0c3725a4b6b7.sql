
-- Helper: gestor = dono da loja OU profile.role IN ('owner','manager') vinculado à loja
CREATE OR REPLACE FUNCTION public.is_barbershop_manager(_user uuid, _shop uuid)
RETURNS boolean
LANGUAGE sql
STABLE SECURITY DEFINER
SET search_path = public
AS $$
  SELECT
    public.is_barbershop_owner(_user, _shop)
    OR EXISTS (
      SELECT 1
      FROM public.profiles p
      WHERE p.id = _user
        AND p.barbershop_id = _shop
        AND p.role IN ('owner','manager')
    );
$$;

-- cash_flow: gestores podem CUD
DROP POLICY IF EXISTS cf_cud ON public.cash_flow;
DROP POLICY IF EXISTS cf_select ON public.cash_flow;

CREATE POLICY cf_select ON public.cash_flow
  FOR SELECT USING (public.is_barbershop_member(auth.uid(), barbershop_id));

CREATE POLICY cf_cud ON public.cash_flow
  FOR ALL
  USING (public.is_barbershop_manager(auth.uid(), barbershop_id))
  WITH CHECK (public.is_barbershop_manager(auth.uid(), barbershop_id));

-- goals: gestores podem CUD; membros podem ver
DROP POLICY IF EXISTS goals_cud_owner ON public.goals;
CREATE POLICY goals_cud_owner ON public.goals
  FOR ALL
  USING (public.is_barbershop_manager(auth.uid(), barbershop_id))
  WITH CHECK (public.is_barbershop_manager(auth.uid(), barbershop_id));

-- transactions: gestores fazem tudo; profissional só insere para si próprio
DROP POLICY IF EXISTS tx_cud_owner ON public.transactions;

CREATE POLICY tx_manage_manager ON public.transactions
  FOR ALL
  USING (public.is_barbershop_manager(auth.uid(), barbershop_id))
  WITH CHECK (public.is_barbershop_manager(auth.uid(), barbershop_id));

CREATE POLICY tx_insert_self ON public.transactions
  FOR INSERT
  WITH CHECK (
    public.is_barbershop_member(auth.uid(), barbershop_id)
    AND EXISTS (
      SELECT 1 FROM public.barbers b
      WHERE b.id = barber_id
        AND b.barbershop_id = barbershop_id
        AND b.profile_id = auth.uid()
    )
  );
