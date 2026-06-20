
-- 1) Segmento da empresa
ALTER TABLE public.barbershops
  ADD COLUMN IF NOT EXISTS segment text NOT NULL DEFAULT 'other';

-- 2) Caixa pessoal (privado por usuário)
CREATE TABLE IF NOT EXISTS public.personal_cash_flow (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL,
  barbershop_id uuid NOT NULL,
  type text NOT NULL CHECK (type IN ('in','out')),
  amount numeric NOT NULL,
  category text,
  description text,
  date date NOT NULL DEFAULT CURRENT_DATE,
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.personal_cash_flow ENABLE ROW LEVEL SECURITY;

CREATE POLICY "personal_cf_select_own"
  ON public.personal_cash_flow FOR SELECT
  USING (auth.uid() = user_id);

CREATE POLICY "personal_cf_insert_own"
  ON public.personal_cash_flow FOR INSERT
  WITH CHECK (auth.uid() = user_id);

CREATE POLICY "personal_cf_update_own"
  ON public.personal_cash_flow FOR UPDATE
  USING (auth.uid() = user_id);

CREATE POLICY "personal_cf_delete_own"
  ON public.personal_cash_flow FOR DELETE
  USING (auth.uid() = user_id);

CREATE INDEX IF NOT EXISTS idx_personal_cf_user_date
  ON public.personal_cash_flow (user_id, date DESC);

-- 3) Bucket público para logos das empresas
INSERT INTO storage.buckets (id, name, public)
VALUES ('company-logos', 'company-logos', true)
ON CONFLICT (id) DO NOTHING;

CREATE POLICY "company_logos_public_read"
  ON storage.objects FOR SELECT
  USING (bucket_id = 'company-logos');

CREATE POLICY "company_logos_authenticated_insert"
  ON storage.objects FOR INSERT
  WITH CHECK (bucket_id = 'company-logos' AND auth.uid() IS NOT NULL);

CREATE POLICY "company_logos_authenticated_update"
  ON storage.objects FOR UPDATE
  USING (bucket_id = 'company-logos' AND auth.uid() IS NOT NULL);

CREATE POLICY "company_logos_authenticated_delete"
  ON storage.objects FOR DELETE
  USING (bucket_id = 'company-logos' AND auth.uid() IS NOT NULL);
