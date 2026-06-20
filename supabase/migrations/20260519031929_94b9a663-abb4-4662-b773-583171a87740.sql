
-- 1) Coluna de prêmio em R$ na tabela de conquistas
ALTER TABLE public.achievements
  ADD COLUMN IF NOT EXISTS prize_amount numeric NOT NULL DEFAULT 0;

-- 2) Backfill: define prêmios padrão para conquistas já desbloqueadas
UPDATE public.achievements SET prize_amount = CASE badge_key
  WHEN 'first_service' THEN 20
  WHEN 'streak_7'      THEN 40
  WHEN 'streak_30'     THEN 150
  WHEN 'goal_100'      THEN 50
  WHEN 'goal_120'      THEN 100
  WHEN 'revenue_10k'   THEN 150
  WHEN 'veteran_30'    THEN 80
  ELSE 0 END
WHERE prize_amount = 0;

-- 3) Atualiza check_achievements para gravar o prize_amount junto
CREATE OR REPLACE FUNCTION public.check_achievements(p_barber_id uuid, p_barbershop_id uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_count int; v_streak int; v_month_total numeric; v_distinct_days int;
BEGIN
  SELECT COUNT(*) INTO v_count FROM public.transactions WHERE barber_id = p_barber_id;
  IF v_count >= 1 THEN
    INSERT INTO public.achievements (barbershop_id, barber_id, badge_key, badge_name, badge_description, icon_name, color, xp_reward, prize_amount)
    VALUES (p_barbershop_id, p_barber_id, 'first_service', 'Primeiro Serviço', 'Você lançou seu primeiro serviço', 'Scissors', '#4CAF50', 100, 20)
    ON CONFLICT (barber_id, badge_key) DO NOTHING;
  END IF;

  SELECT current_streak INTO v_streak FROM public.streaks WHERE barber_id = p_barber_id;
  IF COALESCE(v_streak,0) >= 7 THEN
    INSERT INTO public.achievements (barbershop_id, barber_id, badge_key, badge_name, badge_description, icon_name, color, xp_reward, prize_amount)
    VALUES (p_barbershop_id, p_barber_id, 'streak_7', '7 dias seguidos', 'Uma semana inteira atendendo', 'Flame', '#FF6B35', 500, 40)
    ON CONFLICT (barber_id, badge_key) DO NOTHING;
  END IF;
  IF COALESCE(v_streak,0) >= 30 THEN
    INSERT INTO public.achievements (barbershop_id, barber_id, badge_key, badge_name, badge_description, icon_name, color, xp_reward, prize_amount)
    VALUES (p_barbershop_id, p_barber_id, 'streak_30', '30 dias seguidos', 'Um mês inteiro de constância', 'Flame', '#F5A623', 2000, 150)
    ON CONFLICT (barber_id, badge_key) DO NOTHING;
  END IF;

  IF EXISTS (SELECT 1 FROM public.goals WHERE barber_id = p_barber_id
      AND current_value >= target_amount
      AND current_date BETWEEN period_start AND period_end) THEN
    INSERT INTO public.achievements (barbershop_id, barber_id, badge_key, badge_name, badge_description, icon_name, color, xp_reward, prize_amount)
    VALUES (p_barbershop_id, p_barber_id, 'goal_100', 'Meta Batida', '100% da meta do mês', 'Target', '#4CAF50', 1000, 50)
    ON CONFLICT (barber_id, badge_key) DO NOTHING;
  END IF;

  IF EXISTS (SELECT 1 FROM public.goals WHERE barber_id = p_barber_id
      AND current_value >= target_amount * 1.2
      AND current_date BETWEEN period_start AND period_end) THEN
    INSERT INTO public.achievements (barbershop_id, barber_id, badge_key, badge_name, badge_description, icon_name, color, xp_reward, prize_amount)
    VALUES (p_barbershop_id, p_barber_id, 'goal_120', 'Superou a Meta', '120% da meta do mês', 'Trophy', '#F5A623', 1500, 100)
    ON CONFLICT (barber_id, badge_key) DO NOTHING;
  END IF;

  SELECT COALESCE(SUM(amount),0) INTO v_month_total FROM public.transactions
   WHERE barber_id = p_barber_id AND date_trunc('month', occurred_at) = date_trunc('month', now());
  IF v_month_total >= 10000 THEN
    INSERT INTO public.achievements (barbershop_id, barber_id, badge_key, badge_name, badge_description, icon_name, color, xp_reward, prize_amount)
    VALUES (p_barbershop_id, p_barber_id, 'revenue_10k', 'R$ 10 mil no mês', 'Faturou mais de R$ 10 mil em um mês', 'TrendingUp', '#4CAF50', 2500, 150)
    ON CONFLICT (barber_id, badge_key) DO NOTHING;
  END IF;

  SELECT COUNT(DISTINCT occurred_at::date) INTO v_distinct_days FROM public.transactions WHERE barber_id = p_barber_id;
  IF v_distinct_days >= 30 THEN
    INSERT INTO public.achievements (barbershop_id, barber_id, badge_key, badge_name, badge_description, icon_name, color, xp_reward, prize_amount)
    VALUES (p_barbershop_id, p_barber_id, 'veteran_30', 'Veterano', '30 dias diferentes atendendo', 'Award', '#9C27B0', 1500, 80)
    ON CONFLICT (barber_id, badge_key) DO NOTHING;
  END IF;
END; $function$;
