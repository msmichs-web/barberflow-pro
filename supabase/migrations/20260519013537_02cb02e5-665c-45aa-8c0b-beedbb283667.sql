
-- 1) metric_types table
CREATE TABLE public.metric_types (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  barbershop_id uuid NOT NULL,
  key text NOT NULL,
  name text NOT NULL,
  unit text NOT NULL DEFAULT 'BRL' CHECK (unit IN ('BRL','count','avg')),
  icon text,
  sort_order int NOT NULL DEFAULT 0,
  active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (barbershop_id, key)
);

ALTER TABLE public.metric_types ENABLE ROW LEVEL SECURITY;

CREATE POLICY "metric_types_select_members" ON public.metric_types
  FOR SELECT USING (public.is_barbershop_member(auth.uid(), barbershop_id));

CREATE POLICY "metric_types_cud_owner" ON public.metric_types
  FOR ALL USING (public.is_barbershop_owner(auth.uid(), barbershop_id))
  WITH CHECK (public.is_barbershop_owner(auth.uid(), barbershop_id));

-- 2) seed defaults helper
CREATE OR REPLACE FUNCTION public.seed_default_metric_types(p_shop uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  INSERT INTO public.metric_types (barbershop_id, key, name, unit, icon, sort_order) VALUES
    (p_shop, 'revenue',      'Faturamento',          'BRL',   'DollarSign', 1),
    (p_shop, 'products',     'Vendas de Produtos',   'BRL',   'ShoppingBag', 2),
    (p_shop, 'packages',     'Pacotes',              'BRL',   'Package',    3),
    (p_shop, 'avg_ticket',   'Ticket Médio',         'avg',   'Receipt',    4),
    (p_shop, 'appointments', 'Agendamentos',         'count', 'CalendarCheck', 5),
    (p_shop, 'reels',        'Reels / Vídeos',       'count', 'Video',      6)
  ON CONFLICT (barbershop_id, key) DO NOTHING;
END; $$;

-- 3) auto-seed on shop creation
CREATE OR REPLACE FUNCTION public.handle_new_barbershop()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  PERFORM public.seed_default_metric_types(NEW.id);
  RETURN NEW;
END; $$;

DROP TRIGGER IF EXISTS on_barbershop_created ON public.barbershops;
CREATE TRIGGER on_barbershop_created
  AFTER INSERT ON public.barbershops
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_barbershop();

-- 4) backfill for existing shops
DO $$
DECLARE r record;
BEGIN
  FOR r IN SELECT id FROM public.barbershops LOOP
    PERFORM public.seed_default_metric_types(r.id);
  END LOOP;
END $$;

-- 5) link goals to metric_type
ALTER TABLE public.goals ADD COLUMN IF NOT EXISTS metric_type_id uuid;

-- backfill existing goals to point to "revenue"
UPDATE public.goals g
SET metric_type_id = mt.id
FROM public.metric_types mt
WHERE g.barbershop_id = mt.barbershop_id
  AND mt.key = 'revenue'
  AND g.metric_type_id IS NULL;

CREATE INDEX IF NOT EXISTS idx_goals_metric_type ON public.goals(metric_type_id);
