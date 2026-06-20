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
  AND auth.uid()::text = (storage.foldername(storage.objects.name))[1]
);

CREATE POLICY company_logos_owner_insert
ON storage.objects
FOR INSERT
TO authenticated
WITH CHECK (
  bucket_id = 'company-logos'
  AND auth.uid()::text = (storage.foldername(storage.objects.name))[1]
);

CREATE POLICY company_logos_owner_update
ON storage.objects
FOR UPDATE
TO authenticated
USING (
  bucket_id = 'company-logos'
  AND auth.uid()::text = (storage.foldername(storage.objects.name))[1]
)
WITH CHECK (
  bucket_id = 'company-logos'
  AND auth.uid()::text = (storage.foldername(storage.objects.name))[1]
);

CREATE POLICY company_logos_owner_delete
ON storage.objects
FOR DELETE
TO authenticated
USING (
  bucket_id = 'company-logos'
  AND auth.uid()::text = (storage.foldername(storage.objects.name))[1]
);