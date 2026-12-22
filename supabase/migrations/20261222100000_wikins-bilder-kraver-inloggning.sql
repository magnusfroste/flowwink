-- ============================================================================
-- The wiki's pictures need a sign-in (2026-12-22).
--
-- A picture pasted or dropped into a wiki page is uploaded and linked in as
-- plain markdown. The wiki is internal, and the media library's bucket
-- (cms-images) is public — anyone with the address opens the file. So the
-- wiki's pictures have their own PRIVATE bucket: staff read and upload, an
-- admin or the uploader deletes. The page text carries a fixed path
-- (/admin/wiki-files/<name>), never a signed URL, so a link never expires; the
-- reader's session asks for a short-lived URL when the page is drawn
-- (src/lib/wiki-images.ts). Idempotent, retried on a deadlock with the
-- storage service as the fresh-install finalizer is.
-- ============================================================================
DO $wiki_images$
DECLARE attempt int := 0;
BEGIN
  LOOP
    attempt := attempt + 1;
    BEGIN
      INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
      VALUES ('wiki-images', 'wiki-images', false, 10485760,
              '{image/png,image/jpeg,image/webp,image/gif}'::text[])
      ON CONFLICT (id) DO UPDATE SET public = EXCLUDED.public,
        file_size_limit = EXCLUDED.file_size_limit,
        allowed_mime_types = EXCLUDED.allowed_mime_types;

      DROP POLICY IF EXISTS "wiki-images staff read" ON storage.objects;
      CREATE POLICY "wiki-images staff read" ON storage.objects
        FOR SELECT TO authenticated
        USING (bucket_id = 'wiki-images'::text AND public.is_staff(auth.uid()));

      DROP POLICY IF EXISTS "wiki-images staff upload" ON storage.objects;
      CREATE POLICY "wiki-images staff upload" ON storage.objects
        FOR INSERT TO authenticated
        WITH CHECK (bucket_id = 'wiki-images'::text AND public.is_staff(auth.uid()));

      DROP POLICY IF EXISTS "wiki-images owner or admin delete" ON storage.objects;
      CREATE POLICY "wiki-images owner or admin delete" ON storage.objects
        FOR DELETE TO authenticated
        USING (bucket_id = 'wiki-images'::text
               AND (owner = auth.uid() OR public.has_role(auth.uid(), 'admin'::public.app_role)));
      EXIT;
    EXCEPTION WHEN deadlock_detected THEN
      IF attempt >= 5 THEN RAISE; END IF;
      PERFORM pg_sleep(attempt * 2);
    END;
  END LOOP;
END $wiki_images$;
