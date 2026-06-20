
-- 1) Corrigir trigger: só somar em metas de faturamento (metric_type_id NULL ou = revenue)
CREATE OR REPLACE FUNCTION public.handle_new_transaction()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_pct numeric;
  v_yesterday date;
  v_revenue_metric_id uuid;
BEGIN
  SELECT commission_pct INTO v_pct FROM public.barbers WHERE id = NEW.barber_id;
  v_pct := COALESCE(v_pct, 50);

  INSERT INTO public.commissions (barbershop_id, barber_id, transaction_id, gross_value, commission_pct, commission_value, period_month)
  VALUES (NEW.barbershop_id, NEW.barber_id, NEW.id, NEW.amount, v_pct, NEW.amount * v_pct / 100, to_char(NEW.occurred_at, 'YYYY-MM'));

  SELECT id INTO v_revenue_metric_id FROM public.metric_types
    WHERE barbershop_id = NEW.barbershop_id AND key = 'revenue' LIMIT 1;

  -- Metas por barbeiro: só faturamento (metric_type nulo OU = revenue)
  UPDATE public.goals SET current_value = current_value + NEW.amount
   WHERE barber_id = NEW.barber_id
     AND barbershop_id = NEW.barbershop_id
     AND NEW.occurred_at::date BETWEEN period_start AND period_end
     AND (metric_type_id IS NULL OR metric_type_id = v_revenue_metric_id);

  -- Metas da loja (sem barbeiro): só faturamento
  IF v_revenue_metric_id IS NOT NULL THEN
    UPDATE public.goals SET current_value = current_value + NEW.amount
     WHERE barbershop_id = NEW.barbershop_id
       AND barber_id IS NULL
       AND metric_type_id = v_revenue_metric_id
       AND NEW.occurred_at::date BETWEEN period_start AND period_end;
  END IF;

  INSERT INTO public.xp_ledger (barber_id, barbershop_id, amount, reason, reference_id)
  VALUES (NEW.barber_id, NEW.barbershop_id, GREATEST(1, ROUND(NEW.amount))::int, 'Serviço lançado', NEW.id);

  v_yesterday := (NEW.occurred_at::date) - 1;
  INSERT INTO public.streaks (barber_id, barbershop_id, current_streak, longest_streak, last_service_date)
  VALUES (NEW.barber_id, NEW.barbershop_id, 1, 1, NEW.occurred_at::date)
  ON CONFLICT (barber_id) DO UPDATE
    SET current_streak = CASE
        WHEN public.streaks.last_service_date = NEW.occurred_at::date THEN public.streaks.current_streak
        WHEN public.streaks.last_service_date = v_yesterday THEN public.streaks.current_streak + 1
        ELSE 1
      END,
      longest_streak = GREATEST(public.streaks.longest_streak, CASE
        WHEN public.streaks.last_service_date = NEW.occurred_at::date THEN public.streaks.current_streak
        WHEN public.streaks.last_service_date = v_yesterday THEN public.streaks.current_streak + 1
        ELSE 1
      END),
      last_service_date = NEW.occurred_at::date,
      updated_at = now();

  PERFORM public.check_achievements(NEW.barber_id, NEW.barbershop_id);
  RETURN NEW;
END; $function$;

-- 2) Ressincronizar current_value de TODAS as metas de faturamento com transações reais do período
WITH revenue_metric AS (
  SELECT id, barbershop_id FROM public.metric_types WHERE key = 'revenue'
),
sums_by_barber AS (
  SELECT g.id AS goal_id, COALESCE(SUM(t.amount), 0) AS total
  FROM public.goals g
  LEFT JOIN public.transactions t
    ON t.barber_id = g.barber_id
   AND t.barbershop_id = g.barbershop_id
   AND t.occurred_at::date BETWEEN g.period_start AND g.period_end
  WHERE g.barber_id IS NOT NULL
    AND (
      g.metric_type_id IS NULL
      OR g.metric_type_id IN (SELECT id FROM revenue_metric WHERE barbershop_id = g.barbershop_id)
    )
  GROUP BY g.id
),
sums_by_shop AS (
  SELECT g.id AS goal_id, COALESCE(SUM(t.amount), 0) AS total
  FROM public.goals g
  LEFT JOIN public.transactions t
    ON t.barbershop_id = g.barbershop_id
   AND t.occurred_at::date BETWEEN g.period_start AND g.period_end
  WHERE g.barber_id IS NULL
    AND g.metric_type_id IN (SELECT id FROM revenue_metric WHERE barbershop_id = g.barbershop_id)
  GROUP BY g.id
)
UPDATE public.goals g
   SET current_value = COALESCE(s.total, 0)
  FROM (
    SELECT goal_id, total FROM sums_by_barber
    UNION ALL
    SELECT goal_id, total FROM sums_by_shop
  ) s
 WHERE g.id = s.goal_id;

-- Zera metas que NÃO são de faturamento (foram poluídas pelo trigger antigo)
UPDATE public.goals g
   SET current_value = 0
 WHERE g.metric_type_id IS NOT NULL
   AND g.metric_type_id NOT IN (
     SELECT id FROM public.metric_types WHERE key = 'revenue' AND barbershop_id = g.barbershop_id
   );

-- 3) Atualizar nomes das conquistas existentes para o catálogo atual
UPDATE public.achievements SET badge_name = 'Meta Mensal Concluída', badge_description = '100% da meta do mês' WHERE badge_key = 'goal_100';
UPDATE public.achievements SET badge_name = 'Super Meta', badge_description = 'Ultrapassou a meta mensal' WHERE badge_key = 'goal_120';
UPDATE public.achievements SET badge_name = 'Elite de Faturamento', badge_description = 'Faturou R$ 10.000 em um mês' WHERE badge_key = 'revenue_10k';
UPDATE public.achievements SET badge_name = 'Primeiro Serviço', badge_description = 'Registrou o 1º atendimento' WHERE badge_key = 'first_service';
UPDATE public.achievements SET badge_name = 'Veterano', badge_description = '30 dias diferentes atendendo' WHERE badge_key = 'veteran_30';
UPDATE public.achievements SET badge_name = '7 dias seguidos', badge_description = 'Uma semana inteira atendendo' WHERE badge_key = 'streak_7';
UPDATE public.achievements SET badge_name = '30 dias seguidos', badge_description = 'Um mês inteiro de constância' WHERE badge_key = 'streak_30';
UPDATE public.achievements SET badge_name = 'Campanha Concluída', badge_description = 'Você completou uma campanha' WHERE badge_key LIKE 'campaign_%';

-- 4) Recalcular prize_amount das conquistas de meta usando o bonus_amount configurado na meta atual (quando > 0)
UPDATE public.achievements a
   SET prize_amount = sub.bonus
  FROM (
    SELECT a2.id AS ach_id,
           COALESCE(NULLIF(MAX(g.bonus_amount), 0), 50) AS bonus
      FROM public.achievements a2
      JOIN public.goals g
        ON g.barber_id = a2.barber_id
       AND g.barbershop_id = a2.barbershop_id
       AND g.type <> 'campaign'
       AND a2.earned_at::date BETWEEN g.period_start AND g.period_end
     WHERE a2.badge_key = 'goal_100'
     GROUP BY a2.id
  ) sub
 WHERE a.id = sub.ach_id;

UPDATE public.achievements a
   SET prize_amount = sub.bonus
  FROM (
    SELECT a2.id AS ach_id,
           COALESCE(NULLIF(MAX(g.bonus_amount), 0), 100) * 2 AS bonus
      FROM public.achievements a2
      JOIN public.goals g
        ON g.barber_id = a2.barber_id
       AND g.barbershop_id = a2.barbershop_id
       AND g.type <> 'campaign'
       AND a2.earned_at::date BETWEEN g.period_start AND g.period_end
     WHERE a2.badge_key = 'goal_120'
     GROUP BY a2.id
  ) sub
 WHERE a.id = sub.ach_id;

-- 5) Atualizar prize_amount de conquistas de campanha com o bonus da campanha vinculada
UPDATE public.achievements a
   SET prize_amount = COALESCE(g.bonus_amount, 0)
  FROM public.goals g
 WHERE a.badge_key = ('campaign_' || g.id::text);
