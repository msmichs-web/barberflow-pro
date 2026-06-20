
ALTER TABLE public.cash_flow DROP CONSTRAINT IF EXISTS cash_flow_type_check;
ALTER TABLE public.cash_flow ADD CONSTRAINT cash_flow_type_check CHECK (type IN ('in','out'));

CREATE OR REPLACE FUNCTION public.mirror_achievement_to_cash_flow()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_barber_name text;
BEGIN
  IF TG_OP = 'INSERT' THEN
    IF COALESCE(NEW.prize_amount, 0) > 0 THEN
      SELECT name INTO v_barber_name FROM public.barbers WHERE id = NEW.barber_id;
      INSERT INTO public.cash_flow (barbershop_id, type, category, amount, description, date)
      VALUES (
        NEW.barbershop_id, 'out', 'Premiação', NEW.prize_amount,
        'auto:achievement:' || NEW.id::text || ' · ' || COALESCE(v_barber_name,'') || ' · ' || NEW.badge_name,
        NEW.earned_at::date
      );
    END IF;
    RETURN NEW;
  ELSIF TG_OP = 'DELETE' THEN
    DELETE FROM public.cash_flow
     WHERE barbershop_id = OLD.barbershop_id
       AND description LIKE 'auto:achievement:' || OLD.id::text || '%';
    RETURN OLD;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_mirror_achievement_to_cash_flow_ins ON public.achievements;
CREATE TRIGGER trg_mirror_achievement_to_cash_flow_ins
AFTER INSERT ON public.achievements
FOR EACH ROW EXECUTE FUNCTION public.mirror_achievement_to_cash_flow();

DROP TRIGGER IF EXISTS trg_mirror_achievement_to_cash_flow_del ON public.achievements;
CREATE TRIGGER trg_mirror_achievement_to_cash_flow_del
AFTER DELETE ON public.achievements
FOR EACH ROW EXECUTE FUNCTION public.mirror_achievement_to_cash_flow();

INSERT INTO public.cash_flow (barbershop_id, type, category, amount, description, date)
SELECT a.barbershop_id, 'out', 'Premiação', a.prize_amount,
       'auto:achievement:' || a.id::text || ' · ' || COALESCE(b.name,'') || ' · ' || a.badge_name,
       a.earned_at::date
FROM public.achievements a
LEFT JOIN public.barbers b ON b.id = a.barber_id
WHERE COALESCE(a.prize_amount, 0) > 0
  AND NOT EXISTS (
    SELECT 1 FROM public.cash_flow cf
    WHERE cf.barbershop_id = a.barbershop_id
      AND cf.description LIKE 'auto:achievement:' || a.id::text || '%'
  );
