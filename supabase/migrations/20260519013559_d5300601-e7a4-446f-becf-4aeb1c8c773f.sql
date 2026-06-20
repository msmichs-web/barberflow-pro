
ALTER TABLE public.goals DROP CONSTRAINT IF EXISTS goals_barber_id_period_start_key;
ALTER TABLE public.goals ADD CONSTRAINT goals_barber_period_metric_unique
  UNIQUE (barber_id, period_start, metric_type_id);
