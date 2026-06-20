
-- 1) Fix self-referential bug in transactions insert policy
DROP POLICY IF EXISTS tx_insert_self ON public.transactions;
CREATE POLICY tx_insert_self ON public.transactions
  FOR INSERT
  WITH CHECK (
    is_barbershop_member(auth.uid(), barbershop_id)
    AND EXISTS (
      SELECT 1 FROM public.barbers b
      WHERE b.id = transactions.barber_id
        AND b.barbershop_id = transactions.barbershop_id
        AND b.profile_id = auth.uid()
    )
  );

-- 2) Prevent role escalation: restrict profiles updates so users cannot change role/barbershop_id
DROP POLICY IF EXISTS profiles_update_own ON public.profiles;
CREATE POLICY profiles_update_own ON public.profiles
  FOR UPDATE
  USING (auth.uid() = id)
  WITH CHECK (
    auth.uid() = id
    AND role = (SELECT p.role FROM public.profiles p WHERE p.id = auth.uid())
    AND barbershop_id IS NOT DISTINCT FROM (SELECT p.barbershop_id FROM public.profiles p WHERE p.id = auth.uid())
  );

-- 3) Restrict storage policies on company-logos so only barbershop owners can write,
--    and only owners/members can list (avoid public listing of all files).
DROP POLICY IF EXISTS company_logos_public_read ON storage.objects;
DROP POLICY IF EXISTS company_logos_authenticated_insert ON storage.objects;
DROP POLICY IF EXISTS company_logos_authenticated_update ON storage.objects;
DROP POLICY IF EXISTS company_logos_authenticated_delete ON storage.objects;

-- Public read via URL still works because bucket is public; the SELECT policy
-- governs *listing*. Restrict listing to the owner of the barbershop in the path.
CREATE POLICY company_logos_owner_list ON storage.objects
  FOR SELECT
  USING (
    bucket_id = 'company-logos'
    AND auth.uid() IS NOT NULL
    AND EXISTS (
      SELECT 1 FROM public.barbershops bs
      WHERE bs.owner_id = auth.uid()
        AND bs.id::text = (storage.foldername(name))[1]
    )
  );

CREATE POLICY company_logos_owner_insert ON storage.objects
  FOR INSERT
  WITH CHECK (
    bucket_id = 'company-logos'
    AND EXISTS (
      SELECT 1 FROM public.barbershops bs
      WHERE bs.owner_id = auth.uid()
        AND bs.id::text = (storage.foldername(name))[1]
    )
  );

CREATE POLICY company_logos_owner_update ON storage.objects
  FOR UPDATE
  USING (
    bucket_id = 'company-logos'
    AND EXISTS (
      SELECT 1 FROM public.barbershops bs
      WHERE bs.owner_id = auth.uid()
        AND bs.id::text = (storage.foldername(name))[1]
    )
  )
  WITH CHECK (
    bucket_id = 'company-logos'
    AND EXISTS (
      SELECT 1 FROM public.barbershops bs
      WHERE bs.owner_id = auth.uid()
        AND bs.id::text = (storage.foldername(name))[1]
    )
  );

CREATE POLICY company_logos_owner_delete ON storage.objects
  FOR DELETE
  USING (
    bucket_id = 'company-logos'
    AND EXISTS (
      SELECT 1 FROM public.barbershops bs
      WHERE bs.owner_id = auth.uid()
        AND bs.id::text = (storage.foldername(name))[1]
    )
  );

-- 4) Revoke EXECUTE from anon on SECURITY DEFINER functions that should not be public.
REVOKE EXECUTE ON FUNCTION public.is_barbershop_member(uuid, uuid) FROM anon, public;
REVOKE EXECUTE ON FUNCTION public.is_barbershop_owner(uuid, uuid) FROM anon, public;
REVOKE EXECUTE ON FUNCTION public.is_barbershop_manager(uuid, uuid) FROM anon, public;
REVOKE EXECUTE ON FUNCTION public.get_ranking(uuid, text) FROM anon, public;
REVOKE EXECUTE ON FUNCTION public.get_dashboard_owner(uuid) FROM anon, public;
REVOKE EXECUTE ON FUNCTION public.get_dashboard_barber(uuid) FROM anon, public;
REVOKE EXECUTE ON FUNCTION public.get_cash_reconciliation(uuid, date) FROM anon, public;
REVOKE EXECUTE ON FUNCTION public.mark_achievement_paid(uuid) FROM anon, public;
REVOKE EXECUTE ON FUNCTION public.unmark_achievement_paid(uuid) FROM anon, public;
REVOKE EXECUTE ON FUNCTION public.close_cashflow_day(uuid, date, uuid) FROM anon, public;
REVOKE EXECUTE ON FUNCTION public.sync_revenue_goals_for_period(uuid, uuid, date) FROM anon, public;
REVOKE EXECUTE ON FUNCTION public.seed_default_metric_types(uuid) FROM anon, public;
REVOKE EXECUTE ON FUNCTION public.check_achievements(uuid, uuid) FROM anon, public;

GRANT EXECUTE ON FUNCTION public.is_barbershop_member(uuid, uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.is_barbershop_owner(uuid, uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.is_barbershop_manager(uuid, uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.get_ranking(uuid, text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.get_dashboard_owner(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.get_dashboard_barber(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.get_cash_reconciliation(uuid, date) TO authenticated;
GRANT EXECUTE ON FUNCTION public.mark_achievement_paid(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.unmark_achievement_paid(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.close_cashflow_day(uuid, date, uuid) TO authenticated;
