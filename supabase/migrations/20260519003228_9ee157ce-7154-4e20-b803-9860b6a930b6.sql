
-- 1. Extend existing tables
ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS phone text,
  ADD COLUMN IF NOT EXISTS avatar_url text,
  ADD COLUMN IF NOT EXISTS avatar_color text DEFAULT '#F5A623',
  ADD COLUMN IF NOT EXISTS role text NOT NULL DEFAULT 'owner' CHECK (role IN ('owner','manager','barber')),
  ADD COLUMN IF NOT EXISTS barbershop_id uuid;

ALTER TABLE public.barbershops
  ADD COLUMN IF NOT EXISTS phone text,
  ADD COLUMN IF NOT EXISTS address jsonb DEFAULT '{}'::jsonb,
  ADD COLUMN IF NOT EXISTS logo_url text,
  ADD COLUMN IF NOT EXISTS settings jsonb DEFAULT '{}'::jsonb;

ALTER TABLE public.barbers
  ADD COLUMN IF NOT EXISTS phone text,
  ADD COLUMN IF NOT EXISTS avatar_color text DEFAULT '#F5A623',
  ADD COLUMN IF NOT EXISTS specialty text;

ALTER TABLE public.transactions
  ADD COLUMN IF NOT EXISTS description text;

ALTER TABLE public.goals
  ADD COLUMN IF NOT EXISTS current_value numeric NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS type text NOT NULL DEFAULT 'monthly',
  ADD COLUMN IF NOT EXISTS title text;

-- 2. New tables
CREATE TABLE IF NOT EXISTS public.achievements (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  barbershop_id uuid NOT NULL,
  barber_id uuid NOT NULL,
  badge_key text NOT NULL,
  badge_name text NOT NULL,
  badge_description text,
  icon_name text,
  color text,
  xp_reward int NOT NULL DEFAULT 0,
  earned_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE(barber_id, badge_key)
);

CREATE TABLE IF NOT EXISTS public.streaks (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  barber_id uuid NOT NULL UNIQUE,
  barbershop_id uuid NOT NULL,
  current_streak int NOT NULL DEFAULT 0,
  longest_streak int NOT NULL DEFAULT 0,
  last_service_date date,
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.xp_ledger (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  barber_id uuid NOT NULL,
  barbershop_id uuid NOT NULL,
  amount int NOT NULL,
  reason text NOT NULL,
  reference_id uuid,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.cash_flow (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  barbershop_id uuid NOT NULL,
  type text NOT NULL CHECK (type IN ('income','expense')),
  category text,
  amount numeric(10,2) NOT NULL,
  description text,
  date date NOT NULL DEFAULT current_date,
  created_at timestamptz NOT NULL DEFAULT now(),
  created_by uuid
);

CREATE TABLE IF NOT EXISTS public.commissions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  barbershop_id uuid NOT NULL,
  barber_id uuid NOT NULL,
  transaction_id uuid NOT NULL,
  gross_value numeric NOT NULL,
  commission_pct numeric NOT NULL,
  commission_value numeric NOT NULL,
  period_month text NOT NULL,
  paid boolean NOT NULL DEFAULT false,
  paid_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.service_types (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  barbershop_id uuid NOT NULL,
  name text NOT NULL,
  default_price numeric NOT NULL DEFAULT 0,
  active boolean NOT NULL DEFAULT true,
  sort_order int NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.notifications (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  barbershop_id uuid NOT NULL,
  user_id uuid NOT NULL,
  type text NOT NULL,
  title text NOT NULL,
  body text,
  read boolean NOT NULL DEFAULT false,
  data jsonb DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- 3. RLS
ALTER TABLE public.achievements ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.streaks ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.xp_ledger ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.cash_flow ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.commissions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.service_types ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.notifications ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS ach_select ON public.achievements;
DROP POLICY IF EXISTS ach_cud ON public.achievements;
CREATE POLICY ach_select ON public.achievements FOR SELECT USING (public.is_barbershop_member(auth.uid(), barbershop_id));
CREATE POLICY ach_cud ON public.achievements FOR ALL USING (public.is_barbershop_owner(auth.uid(), barbershop_id)) WITH CHECK (public.is_barbershop_member(auth.uid(), barbershop_id));

DROP POLICY IF EXISTS streaks_select ON public.streaks;
DROP POLICY IF EXISTS streaks_cud ON public.streaks;
CREATE POLICY streaks_select ON public.streaks FOR SELECT USING (public.is_barbershop_member(auth.uid(), barbershop_id));
CREATE POLICY streaks_cud ON public.streaks FOR ALL USING (public.is_barbershop_owner(auth.uid(), barbershop_id)) WITH CHECK (public.is_barbershop_member(auth.uid(), barbershop_id));

DROP POLICY IF EXISTS xp_select ON public.xp_ledger;
DROP POLICY IF EXISTS xp_cud ON public.xp_ledger;
CREATE POLICY xp_select ON public.xp_ledger FOR SELECT USING (public.is_barbershop_member(auth.uid(), barbershop_id));
CREATE POLICY xp_cud ON public.xp_ledger FOR ALL USING (public.is_barbershop_owner(auth.uid(), barbershop_id)) WITH CHECK (public.is_barbershop_member(auth.uid(), barbershop_id));

DROP POLICY IF EXISTS cf_select ON public.cash_flow;
DROP POLICY IF EXISTS cf_cud ON public.cash_flow;
CREATE POLICY cf_select ON public.cash_flow FOR SELECT USING (public.is_barbershop_owner(auth.uid(), barbershop_id));
CREATE POLICY cf_cud ON public.cash_flow FOR ALL USING (public.is_barbershop_owner(auth.uid(), barbershop_id)) WITH CHECK (public.is_barbershop_owner(auth.uid(), barbershop_id));

DROP POLICY IF EXISTS com_select ON public.commissions;
DROP POLICY IF EXISTS com_cud ON public.commissions;
CREATE POLICY com_select ON public.commissions FOR SELECT USING (public.is_barbershop_member(auth.uid(), barbershop_id));
CREATE POLICY com_cud ON public.commissions FOR ALL USING (public.is_barbershop_owner(auth.uid(), barbershop_id)) WITH CHECK (public.is_barbershop_member(auth.uid(), barbershop_id));

DROP POLICY IF EXISTS svc_select ON public.service_types;
DROP POLICY IF EXISTS svc_cud ON public.service_types;
CREATE POLICY svc_select ON public.service_types FOR SELECT USING (public.is_barbershop_member(auth.uid(), barbershop_id));
CREATE POLICY svc_cud ON public.service_types FOR ALL USING (public.is_barbershop_owner(auth.uid(), barbershop_id)) WITH CHECK (public.is_barbershop_owner(auth.uid(), barbershop_id));

DROP POLICY IF EXISTS notif_select ON public.notifications;
DROP POLICY IF EXISTS notif_update ON public.notifications;
DROP POLICY IF EXISTS notif_insert ON public.notifications;
CREATE POLICY notif_select ON public.notifications FOR SELECT USING (auth.uid() = user_id);
CREATE POLICY notif_update ON public.notifications FOR UPDATE USING (auth.uid() = user_id);
CREATE POLICY notif_insert ON public.notifications FOR INSERT WITH CHECK (public.is_barbershop_member(auth.uid(), barbershop_id));

-- 4. check_achievements
CREATE OR REPLACE FUNCTION public.check_achievements(p_barber_id uuid, p_barbershop_id uuid)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_count int; v_streak int; v_month_total numeric; v_distinct_days int;
BEGIN
  SELECT COUNT(*) INTO v_count FROM public.transactions WHERE barber_id = p_barber_id;
  IF v_count >= 1 THEN
    INSERT INTO public.achievements (barbershop_id, barber_id, badge_key, badge_name, badge_description, icon_name, color, xp_reward)
    VALUES (p_barbershop_id, p_barber_id, 'first_service', 'Primeiro Serviço', 'Você lançou seu primeiro serviço', 'Scissors', '#4CAF50', 100)
    ON CONFLICT (barber_id, badge_key) DO NOTHING;
  END IF;

  SELECT current_streak INTO v_streak FROM public.streaks WHERE barber_id = p_barber_id;
  IF COALESCE(v_streak,0) >= 7 THEN
    INSERT INTO public.achievements (barbershop_id, barber_id, badge_key, badge_name, badge_description, icon_name, color, xp_reward)
    VALUES (p_barbershop_id, p_barber_id, 'streak_7', '7 dias seguidos', 'Uma semana inteira atendendo', 'Flame', '#FF6B35', 500)
    ON CONFLICT (barber_id, badge_key) DO NOTHING;
  END IF;
  IF COALESCE(v_streak,0) >= 30 THEN
    INSERT INTO public.achievements (barbershop_id, barber_id, badge_key, badge_name, badge_description, icon_name, color, xp_reward)
    VALUES (p_barbershop_id, p_barber_id, 'streak_30', '30 dias seguidos', 'Um mês inteiro de constância', 'Flame', '#F5A623', 2000)
    ON CONFLICT (barber_id, badge_key) DO NOTHING;
  END IF;

  IF EXISTS (SELECT 1 FROM public.goals WHERE barber_id = p_barber_id
      AND current_value >= target_amount
      AND current_date BETWEEN period_start AND period_end) THEN
    INSERT INTO public.achievements (barbershop_id, barber_id, badge_key, badge_name, badge_description, icon_name, color, xp_reward)
    VALUES (p_barbershop_id, p_barber_id, 'goal_100', 'Meta Batida', '100% da meta do mês', 'Target', '#4CAF50', 1000)
    ON CONFLICT (barber_id, badge_key) DO NOTHING;
  END IF;

  IF EXISTS (SELECT 1 FROM public.goals WHERE barber_id = p_barber_id
      AND current_value >= target_amount * 1.2
      AND current_date BETWEEN period_start AND period_end) THEN
    INSERT INTO public.achievements (barbershop_id, barber_id, badge_key, badge_name, badge_description, icon_name, color, xp_reward)
    VALUES (p_barbershop_id, p_barber_id, 'goal_120', 'Superou a Meta', '120% da meta do mês', 'Trophy', '#F5A623', 1500)
    ON CONFLICT (barber_id, badge_key) DO NOTHING;
  END IF;

  SELECT COALESCE(SUM(amount),0) INTO v_month_total FROM public.transactions
   WHERE barber_id = p_barber_id AND date_trunc('month', occurred_at) = date_trunc('month', now());
  IF v_month_total >= 10000 THEN
    INSERT INTO public.achievements (barbershop_id, barber_id, badge_key, badge_name, badge_description, icon_name, color, xp_reward)
    VALUES (p_barbershop_id, p_barber_id, 'revenue_10k', 'R$ 10 mil no mês', 'Faturou mais de R$ 10 mil em um mês', 'TrendingUp', '#4CAF50', 2500)
    ON CONFLICT (barber_id, badge_key) DO NOTHING;
  END IF;

  SELECT COUNT(DISTINCT occurred_at::date) INTO v_distinct_days FROM public.transactions WHERE barber_id = p_barber_id;
  IF v_distinct_days >= 30 THEN
    INSERT INTO public.achievements (barbershop_id, barber_id, badge_key, badge_name, badge_description, icon_name, color, xp_reward)
    VALUES (p_barbershop_id, p_barber_id, 'veteran_30', 'Veterano', '30 dias diferentes atendendo', 'Award', '#9C27B0', 1500)
    ON CONFLICT (barber_id, badge_key) DO NOTHING;
  END IF;
END; $$;

-- 5. Trigger: handle_new_transaction
CREATE OR REPLACE FUNCTION public.handle_new_transaction()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_pct numeric;
  v_yesterday date;
BEGIN
  SELECT commission_pct INTO v_pct FROM public.barbers WHERE id = NEW.barber_id;
  v_pct := COALESCE(v_pct, 50);

  INSERT INTO public.commissions (barbershop_id, barber_id, transaction_id, gross_value, commission_pct, commission_value, period_month)
  VALUES (NEW.barbershop_id, NEW.barber_id, NEW.id, NEW.amount, v_pct, NEW.amount * v_pct / 100, to_char(NEW.occurred_at, 'YYYY-MM'));

  UPDATE public.goals SET current_value = current_value + NEW.amount
   WHERE barber_id = NEW.barber_id
     AND barbershop_id = NEW.barbershop_id
     AND NEW.occurred_at::date BETWEEN period_start AND period_end;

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
END; $$;

DROP TRIGGER IF EXISTS trg_handle_new_transaction ON public.transactions;
CREATE TRIGGER trg_handle_new_transaction AFTER INSERT ON public.transactions
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_transaction();

-- 6. get_ranking (rank_position to avoid reserved word)
CREATE OR REPLACE FUNCTION public.get_ranking(p_barbershop_id uuid, p_period text DEFAULT 'weekly')
RETURNS TABLE (barber_id uuid, name text, avatar_color text, total_revenue numeric, rank_position int)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  WITH bounds AS (
    SELECT CASE WHEN p_period = 'monthly' THEN date_trunc('month', now())
                ELSE date_trunc('week', now()) END AS start_at
  )
  SELECT b.id, b.name, b.avatar_color,
    COALESCE(SUM(t.amount), 0)::numeric AS total_revenue,
    ROW_NUMBER() OVER (ORDER BY COALESCE(SUM(t.amount),0) DESC)::int AS rank_position
  FROM public.barbers b
  LEFT JOIN public.transactions t ON t.barber_id = b.id AND t.occurred_at >= (SELECT start_at FROM bounds)
  WHERE b.barbershop_id = p_barbershop_id AND b.active = true
  GROUP BY b.id, b.name, b.avatar_color
  ORDER BY total_revenue DESC;
$$;

-- 7. get_dashboard_owner
CREATE OR REPLACE FUNCTION public.get_dashboard_owner(p_barbershop_id uuid)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_today numeric; v_yesterday numeric; v_week numeric; v_month numeric;
  v_best jsonb; v_team jsonb; v_max_prev numeric;
BEGIN
  SELECT COALESCE(SUM(amount),0) INTO v_today FROM public.transactions WHERE barbershop_id = p_barbershop_id AND occurred_at::date = current_date;
  SELECT COALESCE(SUM(amount),0) INTO v_yesterday FROM public.transactions WHERE barbershop_id = p_barbershop_id AND occurred_at::date = current_date - 1;
  SELECT COALESCE(SUM(amount),0) INTO v_week FROM public.transactions WHERE barbershop_id = p_barbershop_id AND occurred_at >= date_trunc('week', now());
  SELECT COALESCE(SUM(amount),0) INTO v_month FROM public.transactions WHERE barbershop_id = p_barbershop_id AND occurred_at >= date_trunc('month', now());

  SELECT to_jsonb(x) INTO v_best FROM (
    SELECT b.name, b.avatar_color, COALESCE(SUM(t.amount),0) AS total
    FROM public.barbers b LEFT JOIN public.transactions t ON t.barber_id = b.id AND t.occurred_at::date = current_date
    WHERE b.barbershop_id = p_barbershop_id AND b.active = true
    GROUP BY b.id, b.name, b.avatar_color ORDER BY total DESC LIMIT 1
  ) x;

  SELECT COALESCE(jsonb_agg(jsonb_build_object(
    'barber_id', y.id, 'name', y.name, 'avatar_color', y.avatar_color,
    'today', y.today, 'goal_pct', y.goal_pct
  ) ORDER BY y.today DESC), '[]'::jsonb) INTO v_team FROM (
    SELECT b.id, b.name, b.avatar_color,
      COALESCE((SELECT SUM(amount) FROM public.transactions WHERE barber_id = b.id AND occurred_at::date = current_date),0) AS today,
      COALESCE((SELECT (current_value/NULLIF(target_amount,0))*100 FROM public.goals WHERE barber_id = b.id AND current_date BETWEEN period_start AND period_end LIMIT 1),0) AS goal_pct
    FROM public.barbers b WHERE b.barbershop_id = p_barbershop_id AND b.active = true
  ) y;

  SELECT COALESCE(MAX(daily),0) INTO v_max_prev FROM (
    SELECT SUM(amount) AS daily FROM public.transactions WHERE barbershop_id = p_barbershop_id AND occurred_at::date < current_date
    GROUP BY occurred_at::date
  ) d;

  RETURN jsonb_build_object(
    'today_revenue', v_today,
    'yesterday_revenue', v_yesterday,
    'week_revenue', v_week,
    'month_revenue', v_month,
    'best_barber_today', v_best,
    'team_performance', v_team,
    'is_record', v_today > v_max_prev AND v_today > 0
  );
END; $$;

-- 8. get_dashboard_barber
CREATE OR REPLACE FUNCTION public.get_dashboard_barber(p_barber_id uuid)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_shop uuid; v_today numeric; v_month_total numeric; v_target numeric;
  v_pos int; v_xp int; v_streak int; v_days_passed int; v_days_left int;
BEGIN
  SELECT barbershop_id INTO v_shop FROM public.barbers WHERE id = p_barber_id;
  SELECT COALESCE(SUM(amount),0) INTO v_today FROM public.transactions WHERE barber_id = p_barber_id AND occurred_at::date = current_date;
  SELECT COALESCE(SUM(amount),0) INTO v_month_total FROM public.transactions WHERE barber_id = p_barber_id AND occurred_at >= date_trunc('month', now());
  SELECT COALESCE(target_amount,0) INTO v_target FROM public.goals WHERE barber_id = p_barber_id AND current_date BETWEEN period_start AND period_end LIMIT 1;
  SELECT r.rank_position INTO v_pos FROM public.get_ranking(v_shop, 'weekly') r WHERE r.barber_id = p_barber_id;
  SELECT COALESCE(SUM(amount),0)::int INTO v_xp FROM public.xp_ledger WHERE barber_id = p_barber_id;
  SELECT COALESCE(current_streak,0) INTO v_streak FROM public.streaks WHERE barber_id = p_barber_id;

  v_days_passed := EXTRACT(day FROM current_date)::int;
  v_days_left := GREATEST(1, ((date_trunc('month', now()) + interval '1 month - 1 day')::date - current_date + 1)::int);

  RETURN jsonb_build_object(
    'today_revenue', v_today,
    'month_total', v_month_total,
    'month_goal', v_target,
    'month_goal_pct', CASE WHEN v_target > 0 THEN ROUND((v_month_total/v_target)*100, 1) ELSE 0 END,
    'month_goal_remaining', GREATEST(0, v_target - v_month_total),
    'daily_avg_needed', CASE WHEN v_target > v_month_total THEN (v_target - v_month_total)/v_days_left ELSE 0 END,
    'daily_avg_so_far', v_month_total / GREATEST(1, v_days_passed),
    'projected_close', (v_month_total / GREATEST(1, v_days_passed)) * (v_days_passed + v_days_left),
    'week_ranking_position', COALESCE(v_pos, 0),
    'xp_total', v_xp,
    'current_streak', v_streak
  );
END; $$;

-- 9. barber_levels view
CREATE OR REPLACE VIEW public.barber_levels AS
WITH xp AS (
  SELECT barber_id, barbershop_id, COALESCE(SUM(amount),0) AS total_xp
  FROM public.xp_ledger GROUP BY barber_id, barbershop_id
)
SELECT
  xp.barber_id, xp.barbershop_id, xp.total_xp,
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
    WHEN total_xp >= 20000 THEN 0
    WHEN total_xp >= 10000 THEN 20000 - total_xp
    WHEN total_xp >= 6000  THEN 10000 - total_xp
    WHEN total_xp >= 3000  THEN 6000 - total_xp
    WHEN total_xp >= 1000  THEN 3000 - total_xp
    ELSE 1000 - total_xp
  END AS xp_to_next
FROM xp;

-- 10. Grants
GRANT EXECUTE ON FUNCTION public.check_achievements(uuid, uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.get_ranking(uuid, text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.get_dashboard_owner(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.get_dashboard_barber(uuid) TO authenticated;
GRANT SELECT ON public.barber_levels TO authenticated;

-- 11. Realtime
DO $$ BEGIN
  BEGIN ALTER PUBLICATION supabase_realtime ADD TABLE public.transactions; EXCEPTION WHEN duplicate_object THEN NULL; END;
  BEGIN ALTER PUBLICATION supabase_realtime ADD TABLE public.achievements; EXCEPTION WHEN duplicate_object THEN NULL; END;
  BEGIN ALTER PUBLICATION supabase_realtime ADD TABLE public.notifications; EXCEPTION WHEN duplicate_object THEN NULL; END;
  BEGIN ALTER PUBLICATION supabase_realtime ADD TABLE public.goals; EXCEPTION WHEN duplicate_object THEN NULL; END;
END $$;
