
alter function public.is_barbershop_owner(uuid, uuid) set search_path = public;
alter function public.is_barbershop_member(uuid, uuid) set search_path = public;
alter function public.touch_updated_at() set search_path = public;
alter function public.handle_new_user() set search_path = public;

revoke execute on function public.is_barbershop_owner(uuid, uuid) from public, anon, authenticated;
revoke execute on function public.is_barbershop_member(uuid, uuid) from public, anon, authenticated;
revoke execute on function public.touch_updated_at() from public, anon, authenticated;
revoke execute on function public.handle_new_user() from public, anon, authenticated;
