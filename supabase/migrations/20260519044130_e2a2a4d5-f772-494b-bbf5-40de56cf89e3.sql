
DROP TRIGGER IF EXISTS trg_mirror_achievement_to_cash_flow_ins ON public.achievements;
DROP TRIGGER IF EXISTS trg_mirror_achievement_to_cash_flow_del ON public.achievements;
DROP FUNCTION IF EXISTS public.mirror_achievement_to_cash_flow();

DELETE FROM public.cash_flow WHERE description LIKE 'auto:achievement:%';
