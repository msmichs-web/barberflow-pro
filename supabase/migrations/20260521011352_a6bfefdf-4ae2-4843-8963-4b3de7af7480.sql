
-- 1) Tighten WITH CHECK on sensitive tables: only owners/managers can write
DROP POLICY IF EXISTS ach_cud ON public.achievements;
CREATE POLICY ach_cud ON public.achievements
  FOR ALL
  USING (public.is_barbershop_manager(auth.uid(), barbershop_id))
  WITH CHECK (public.is_barbershop_manager(auth.uid(), barbershop_id));

DROP POLICY IF EXISTS streaks_cud ON public.streaks;
CREATE POLICY streaks_cud ON public.streaks
  FOR ALL
  USING (public.is_barbershop_manager(auth.uid(), barbershop_id))
  WITH CHECK (public.is_barbershop_manager(auth.uid(), barbershop_id));

DROP POLICY IF EXISTS xp_cud ON public.xp_ledger;
CREATE POLICY xp_cud ON public.xp_ledger
  FOR ALL
  USING (public.is_barbershop_manager(auth.uid(), barbershop_id))
  WITH CHECK (public.is_barbershop_manager(auth.uid(), barbershop_id));

DROP POLICY IF EXISTS com_cud ON public.commissions;
CREATE POLICY com_cud ON public.commissions
  FOR ALL
  USING (public.is_barbershop_manager(auth.uid(), barbershop_id))
  WITH CHECK (public.is_barbershop_manager(auth.uid(), barbershop_id));

-- 2) Notifications: allow user to delete own
DROP POLICY IF EXISTS notif_delete_own ON public.notifications;
CREATE POLICY notif_delete_own ON public.notifications
  FOR DELETE
  USING (auth.uid() = user_id);

-- 3) Profiles: allow members of same barbershop to read each other
DROP POLICY IF EXISTS profiles_select_members ON public.profiles;
CREATE POLICY profiles_select_members ON public.profiles
  FOR SELECT
  USING (
    auth.uid() = id
    OR (
      barbershop_id IS NOT NULL
      AND public.is_barbershop_member(auth.uid(), barbershop_id)
    )
  );
-- keep profiles_select_own as fallback (covers null barbershop_id)

-- 4) Recreate barber_levels as SECURITY INVOKER view
DROP VIEW IF EXISTS public.barber_levels;
CREATE VIEW public.barber_levels
WITH (security_invoker = true)
AS
WITH xp AS (
  SELECT xp_ledger.barber_id,
         xp_ledger.barbershop_id,
         COALESCE(sum(xp_ledger.amount), 0::bigint) AS total_xp
  FROM public.xp_ledger
  GROUP BY xp_ledger.barber_id, xp_ledger.barbershop_id
)
SELECT barber_id,
       barbershop_id,
       total_xp,
       CASE
         WHEN total_xp >= 20000 THEN 6
         WHEN total_xp >= 10000 THEN 5
         WHEN total_xp >= 6000  THEN 4
         WHEN total_xp >= 3000  THEN 3
         WHEN total_xp >= 1000  THEN 2
         ELSE 1
       END AS level_number,
       CASE
         WHEN total_xp >= 20000 THEN 'Lenda'
         WHEN total_xp >= 10000 THEN 'Mestre'
         WHEN total_xp >= 6000  THEN 'Expert'
         WHEN total_xp >= 3000  THEN 'Profissional'
         WHEN total_xp >= 1000  THEN 'Barbeiro'
         ELSE 'Iniciante'
       END AS level_name,
       CASE
         WHEN total_xp >= 20000 THEN 0::bigint
         WHEN total_xp >= 10000 THEN 20000 - total_xp
         WHEN total_xp >= 6000  THEN 10000 - total_xp
         WHEN total_xp >= 3000  THEN 6000  - total_xp
         WHEN total_xp >= 1000  THEN 3000  - total_xp
         ELSE 1000 - total_xp
       END AS xp_to_next
FROM xp;

-- 5) Revoke EXECUTE from public on internal SECURITY DEFINER helpers
REVOKE EXECUTE ON FUNCTION public.handle_new_user() FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.handle_new_transaction() FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.handle_new_barbershop() FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.touch_updated_at() FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.sync_revenue_goals_from_transaction() FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.sync_shop_revenue_goals_from_cash_flow() FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.sync_revenue_goals_for_period(uuid, uuid, date) FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.check_achievements(uuid, uuid) FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.seed_default_metric_types(uuid) FROM PUBLIC, anon, authenticated;

-- 6) Realtime: restrict subscriptions on realtime.messages to barbershop members
ALTER TABLE IF EXISTS realtime.messages ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS realtime_member_select ON realtime.messages;
CREATE POLICY realtime_member_select ON realtime.messages
  FOR SELECT
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.barbershops b
      WHERE topic = 'tx-' || b.id::text
        AND public.is_barbershop_member(auth.uid(), b.id)
    )
  );

DROP POLICY IF EXISTS realtime_member_insert ON realtime.messages;
CREATE POLICY realtime_member_insert ON realtime.messages
  FOR INSERT
  TO authenticated
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.barbershops b
      WHERE topic = 'tx-' || b.id::text
        AND public.is_barbershop_member(auth.uid(), b.id)
    )
  );
