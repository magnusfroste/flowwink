-- The page every printed document is on (2026-12-21).
--
-- `site_settings.document_page` = { paper: 'A4' | 'Letter', margin_mm } —
-- the sheet an agreement and a template are written on in the admin, the
-- customer's printout of an agreement, a quote or an invoice (@page), and
-- the invoice PDF. Nothing stored is A4 with 25 mm margins
-- (src/lib/document-page.ts).
--
-- The customer reads it without an account: the agreement, quote and invoice
-- pages print with it. So the key joins the anon allowlist (the key ring,
-- 20260823120000; last redefined in 20260903130000). It holds a paper name
-- and a number — no secret can live in it.
--
-- No row is written: a missing row is the default.

DO $$
DECLARE v_keys text[];
BEGIN
  SELECT array_agg(DISTINCT k ORDER BY k) INTO v_keys FROM (
    SELECT unnest(ARRAY[
      'aeo','blog','branding','chat','cookie_banner','cookie_consent_v2',
      'custom_scripts','customer_portal','demo_mode','document_page','general',
      'maintenance','modules','performance','platform_locale','quotes',
      'sandbox_mode','seo','site_languages','store','ui_text'
    ]) AS k
  ) s;

  DROP POLICY IF EXISTS "Public site config is readable" ON public.site_settings;
  EXECUTE format(
    'CREATE POLICY "Public site config is readable" ON public.site_settings '
    'FOR SELECT TO public USING (key = ANY (%L))', v_keys);
END $$;

-- ── Proved where it runs ────────────────────────────────────────────────────
-- The policy carries the new key and still every key it carried before.
DO $$
DECLARE v_qual text;
BEGIN
  SELECT pg_get_expr(p.polqual, p.polrelid) INTO v_qual
    FROM pg_policy p
   WHERE p.polrelid = 'public.site_settings'::regclass
     AND p.polname = 'Public site config is readable';
  IF v_qual IS NULL THEN
    RAISE EXCEPTION 'site_settings: the public allowlist policy is missing';
  END IF;
  IF position('document_page' IN v_qual) = 0 OR position('site_languages' IN v_qual) = 0
     OR position('ui_text' IN v_qual) = 0 THEN
    RAISE EXCEPTION 'site_settings: the public allowlist lost a key: %', v_qual;
  END IF;
END $$;
