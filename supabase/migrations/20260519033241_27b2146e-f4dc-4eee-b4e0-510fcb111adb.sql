ALTER TABLE public.goals ADD COLUMN IF NOT EXISTS bonus_amount numeric NOT NULL DEFAULT 0;

CREATE OR REPLACE FUNCTION public.check_achievements(p_barber_id uuid, p_barbershop_id uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_count int; v_streak int; v_month_total numeric; v_distinct_days int;
  v_goal_bonus numeric; v_super_bonus numeric; v_camp record;
BEGIN
  SELECT COUNT(*) INTO v_count FROM public.transactions WHERE barber_id = p_barber_id;
  IF v_count >= 1 THEN
    INSERT INTO public.achievements (barbershop_id, barber_id, badge_key, badge_name, badge_description, icon_name, color, xp_reward, prize_amount)
    VALUES (p_barbershop_id, p_barber_id, 'first_service', 'Primeiro Serviço', 'Você lançou seu primeiro serviço', 'Scissors', '#4CAF50', 0, 20)
    ON CONFLICT (barber_id, badge_key) DO NOTHING;
  END IF;

  SELECT current_streak INTO v_streak FROM public.streaks WHERE barber_id = p_barber_id;
  IF COALESCE(v_streak,0) >= 7 THEN
    INSERT INTO public.achievements (barbershop_id, barber_id, badge_key, badge_name, badge_description, icon_name, color, xp_reward, prize_amount)
    VALUES (p_barbershop_id, p_barber_id, 'streak_7', '7 dias seguidos', 'Uma semana inteira atendendo', 'Flame', '#FF6B35', 0, 40)
    ON CONFLICT (barber_id, badge_key) DO NOTHING;
  END IF;
  IF COALESCE(v_streak,0) >= 30 THEN
    INSERT INTO public.achievements (barbershop_id, barber_id, badge_key, badge_name, badge_description, icon_name, color, xp_reward, prize_amount)
    VALUES (p_barbershop_id, p_barber_id, 'streak_30', '30 dias seguidos', 'Um mês inteiro de constância', 'Flame', '#F5A623', 0, 150)
    ON CONFLICT (barber_id, badge_key) DO NOTHING;
  END IF;

  -- Meta mensal 100% — usa bonus_amount configurado na meta
  SELECT COALESCE(MAX(bonus_amount), 50) INTO v_goal_bonus FROM public.goals
   WHERE barber_id = p_barber_id
     AND type <> 'campaign'
     AND target_amount > 0
     AND current_value >= target_amount
     AND current_date BETWEEN period_start AND period_end;

  IF EXISTS (SELECT 1 FROM public.goals WHERE barber_id = p_barber_id
      AND type <> 'campaign'
      AND target_amount > 0
      AND current_value >= target_amount
      AND current_date BETWEEN period_start AND period_end) THEN
    INSERT INTO public.achievements (barbershop_id, barber_id, badge_key, badge_name, badge_description, icon_name, color, xp_reward, prize_amount)
    VALUES (p_barbershop_id, p_barber_id, 'goal_100', 'Meta Concluída', '100% da meta do mês', 'Target', '#4CAF50', 0, COALESCE(v_goal_bonus, 50))
    ON CONFLICT (barber_id, badge_key) DO NOTHING;
  END IF;

  -- Super meta (>= 120%)
  SELECT COALESCE(MAX(bonus_amount), 100) INTO v_super_bonus FROM public.goals
   WHERE barber_id = p_barber_id
     AND type <> 'campaign'
     AND target_amount > 0
     AND current_value >= target_amount * 1.2
     AND current_date BETWEEN period_start AND period_end;

  IF EXISTS (SELECT 1 FROM public.goals WHERE barber_id = p_barber_id
      AND type <> 'campaign'
      AND target_amount > 0
      AND current_value >= target_amount * 1.2
      AND current_date BETWEEN period_start AND period_end) THEN
    INSERT INTO public.achievements (barbershop_id, barber_id, badge_key, badge_name, badge_description, icon_name, color, xp_reward, prize_amount)
    VALUES (p_barbershop_id, p_barber_id, 'goal_120', 'Super Meta', 'Ultrapassou a meta mensal', 'Trophy', '#F5A623', 0, COALESCE(v_super_bonus, 100) * 2)
    ON CONFLICT (barber_id, badge_key) DO NOTHING;
  END IF;

  -- Campanha concluída (qualquer campanha do profissional atingida)
  FOR v_camp IN
    SELECT id, bonus_amount FROM public.goals
     WHERE barber_id = p_barber_id
       AND type = 'campaign'
       AND target_amount > 0
       AND current_value >= target_amount
  LOOP
    INSERT INTO public.achievements (barbershop_id, barber_id, badge_key, badge_name, badge_description, icon_name, color, xp_reward, prize_amount)
    VALUES (p_barbershop_id, p_barber_id, 'campaign_' || v_camp.id::text, 'Campanha Concluída', 'Você completou uma campanha', 'Gift', '#9C27B0', 0, COALESCE(v_camp.bonus_amount, 0))
    ON CONFLICT (barber_id, badge_key) DO NOTHING;
  END LOOP;

  SELECT COALESCE(SUM(amount),0) INTO v_month_total FROM public.transactions
   WHERE barber_id = p_barber_id AND date_trunc('month', occurred_at) = date_trunc('month', now());
  IF v_month_total >= 10000 THEN
    INSERT INTO public.achievements (barbershop_id, barber_id, badge_key, badge_name, badge_description, icon_name, color, xp_reward, prize_amount)
    VALUES (p_barbershop_id, p_barber_id, 'revenue_10k', 'Elite de Faturamento', 'Faturou mais de R$ 10 mil em um mês', 'TrendingUp', '#4CAF50', 0, 150)
    ON CONFLICT (barber_id, badge_key) DO NOTHING;
  END IF;

  SELECT COUNT(DISTINCT occurred_at::date) INTO v_distinct_days FROM public.transactions WHERE barber_id = p_barber_id;
  IF v_distinct_days >= 30 THEN
    INSERT INTO public.achievements (barbershop_id, barber_id, badge_key, badge_name, badge_description, icon_name, color, xp_reward, prize_amount)
    VALUES (p_barbershop_id, p_barber_id, 'veteran_30', 'Veterano', '30 dias diferentes atendendo', 'Award', '#9C27B0', 0, 80)
    ON CONFLICT (barber_id, badge_key) DO NOTHING;
  END IF;
END; $function$;