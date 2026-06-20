-- Correct company logo storage ownership checks to use the actual object path.
DROP POLICY IF EXISTS company_logos_owner_list ON storage.objects;
DROP POLICY IF EXISTS company_logos_owner_insert ON storage.objects;
DROP POLICY IF EXISTS company_logos_owner_update ON storage.objects;
DROP POLICY IF EXISTS company_logos_owner_delete ON storage.objects;

CREATE POLICY company_logos_owner_list
ON storage.objects
FOR SELECT
TO authenticated
USING (
  bucket_id = 'company-logos'
  AND EXISTS (
    SELECT 1
    FROM public.barbershops bs
    WHERE bs.owner_id = auth.uid()
      AND bs.id::text = (storage.foldername(storage.objects.name))[1]
  )
);

CREATE POLICY company_logos_owner_insert
ON storage.objects
FOR INSERT
TO authenticated
WITH CHECK (
  bucket_id = 'company-logos'
  AND EXISTS (
    SELECT 1
    FROM public.barbershops bs
    WHERE bs.owner_id = auth.uid()
      AND bs.id::text = (storage.foldername(storage.objects.name))[1]
  )
);

CREATE POLICY company_logos_owner_update
ON storage.objects
FOR UPDATE
TO authenticated
USING (
  bucket_id = 'company-logos'
  AND EXISTS (
    SELECT 1
    FROM public.barbershops bs
    WHERE bs.owner_id = auth.uid()
      AND bs.id::text = (storage.foldername(storage.objects.name))[1]
  )
)
WITH CHECK (
  bucket_id = 'company-logos'
  AND EXISTS (
    SELECT 1
    FROM public.barbershops bs
    WHERE bs.owner_id = auth.uid()
      AND bs.id::text = (storage.foldername(storage.objects.name))[1]
  )
);

CREATE POLICY company_logos_owner_delete
ON storage.objects
FOR DELETE
TO authenticated
USING (
  bucket_id = 'company-logos'
  AND EXISTS (
    SELECT 1
    FROM public.barbershops bs
    WHERE bs.owner_id = auth.uid()
      AND bs.id::text = (storage.foldername(storage.objects.name))[1]
  )
);

-- Authorize realtime topics used by the app for all published tables.
DROP POLICY IF EXISTS realtime_member_select ON realtime.messages;
DROP POLICY IF EXISTS realtime_member_insert ON realtime.messages;

CREATE POLICY realtime_member_select
ON realtime.messages
FOR SELECT
TO authenticated
USING (
  EXISTS (
    SELECT 1
    FROM public.barbershops b
    WHERE (
      realtime.messages.topic = 'tx-' || b.id::text
      OR realtime.messages.topic = 'rt-shop-' || b.id::text
      OR realtime.messages.topic = 'goals-' || b.id::text
      OR realtime.messages.topic = 'achievements-' || b.id::text
    )
    AND public.is_barbershop_member(auth.uid(), b.id)
  )
  OR realtime.messages.topic = 'notifications-' || auth.uid()::text
);

CREATE POLICY realtime_member_insert
ON realtime.messages
FOR INSERT
TO authenticated
WITH CHECK (
  EXISTS (
    SELECT 1
    FROM public.barbershops b
    WHERE (
      realtime.messages.topic = 'tx-' || b.id::text
      OR realtime.messages.topic = 'rt-shop-' || b.id::text
      OR realtime.messages.topic = 'goals-' || b.id::text
      OR realtime.messages.topic = 'achievements-' || b.id::text
    )
    AND public.is_barbershop_member(auth.uid(), b.id)
  )
  OR realtime.messages.topic = 'notifications-' || auth.uid()::text
);