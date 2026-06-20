
-- Revoke anon EXECUTE on every public SECURITY DEFINER function
REVOKE EXECUTE ON FUNCTION public.is_barbershop_member(uuid, uuid) FROM anon;
REVOKE EXECUTE ON FUNCTION public.is_barbershop_owner(uuid, uuid) FROM anon;
REVOKE EXECUTE ON FUNCTION public.is_barbershop_manager(uuid, uuid) FROM anon;
REVOKE EXECUTE ON FUNCTION public.get_dashboard_owner(uuid) FROM anon, authenticated, PUBLIC;
REVOKE EXECUTE ON FUNCTION public.get_dashboard_barber(uuid) FROM anon, authenticated, PUBLIC;
REVOKE EXECUTE ON FUNCTION public.get_ranking(uuid, text) FROM anon, authenticated, PUBLIC;
REVOKE EXECUTE ON FUNCTION public.unmark_achievement_paid(uuid) FROM anon, authenticated, PUBLIC;
REVOKE EXECUTE ON FUNCTION public.mark_achievement_paid(uuid) FROM anon, PUBLIC;

-- mark_achievement_paid is the only client-callable RPC; keep it for authenticated only
GRANT EXECUTE ON FUNCTION public.mark_achievement_paid(uuid) TO authenticated;

-- is_barbershop_* are referenced inside RLS USING expressions; keep executable for authenticated
GRANT EXECUTE ON FUNCTION public.is_barbershop_member(uuid, uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.is_barbershop_owner(uuid, uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.is_barbershop_manager(uuid, uuid) TO authenticated;
