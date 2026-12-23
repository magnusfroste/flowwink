-- ============================================================================
-- The wiki is staff's (2026-12-23).
--
-- The wiki's rules said "any signed-in account": SELECT and the revisions read
-- `auth.uid() IS NOT NULL`, INSERT and UPDATE were open to every
-- authenticated session, and three definer functions asked nothing more.
-- Customers have portal accounts since #1087, so a customer calling the API
-- could read — and write — the intranet. Now every door asks the role matrix:
-- reading is `can_view_module(.., 'wiki')`, writing `can_access_module`, and a
-- page that is not `internal` stays an admin's. The wiki's pictures (#1240)
-- follow the same rule instead of `is_staff`. Idempotent.
-- ============================================================================

-- Whether the caller may read a page's revisions: the page's own read rule.
CREATE OR REPLACE FUNCTION public.wiki_revision_readable(p_slug text)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path TO 'public'
AS $$
  SELECT auth.role() = 'service_role'
      OR public.has_role(auth.uid(), 'admin'::app_role)
      OR (public.can_view_module(auth.uid(), 'wiki')
          AND NOT EXISTS (SELECT 1 FROM public.wiki_pages w
                           WHERE w.slug = p_slug AND w.visibility <> 'internal'));
$$;
REVOKE ALL ON FUNCTION public.wiki_revision_readable(text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.wiki_revision_readable(text) TO authenticated, service_role;

DROP POLICY IF EXISTS "Wiki readable by authenticated" ON public.wiki_pages;
CREATE POLICY "Wiki readable by authenticated" ON public.wiki_pages FOR SELECT TO authenticated
  USING (
    public.has_role(auth.uid(), 'admin'::app_role)
    OR (public.can_view_module(auth.uid(), 'wiki') AND visibility = 'internal')
  );

DROP POLICY IF EXISTS "Wiki insert by authenticated" ON public.wiki_pages;
CREATE POLICY "Wiki insert by authenticated" ON public.wiki_pages FOR INSERT TO authenticated
  WITH CHECK (
    public.has_role(auth.uid(), 'admin'::app_role)
    OR public.can_access_module(auth.uid(), 'wiki')
  );

DROP POLICY IF EXISTS "Wiki update by authenticated" ON public.wiki_pages;
CREATE POLICY "Wiki update by authenticated" ON public.wiki_pages FOR UPDATE TO authenticated
  USING (
    public.has_role(auth.uid(), 'admin'::app_role)
    OR (public.can_access_module(auth.uid(), 'wiki') AND editable_by = 'authenticated')
  )
  WITH CHECK (
    public.has_role(auth.uid(), 'admin'::app_role)
    OR (public.can_access_module(auth.uid(), 'wiki') AND editable_by = 'authenticated')
  );

DROP POLICY IF EXISTS "Wiki revisions readable" ON public.wiki_page_revisions;
CREATE POLICY "Wiki revisions readable" ON public.wiki_page_revisions FOR SELECT TO authenticated
  USING (public.wiki_revision_readable(slug));

-- The history the browser reads: the same rule, in the function.
CREATE OR REPLACE FUNCTION public.wiki_page_history(p_action text, p_slug text DEFAULT NULL::text, p_revision_id uuid DEFAULT NULL::uuid, p_limit integer DEFAULT 20)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_rev public.wiki_page_revisions;
  v_rows jsonb;
  v_is_writer boolean;
BEGIN
  v_is_writer := auth.role() = 'service_role' OR can_access_module(auth.uid(),'wiki');
  -- Read: a person whose role may see the wiki — never any signed-in account,
  -- since customers have accounts (2026-12-23).
  IF NOT (v_is_writer OR can_view_module(auth.uid(),'wiki')) THEN
    RAISE EXCEPTION 'Not authorized';
  END IF;

  IF p_action = 'list' THEN
    IF p_slug IS NULL THEN RAISE EXCEPTION 'list requires p_slug'; END IF;
    SELECT COALESCE(jsonb_agg(r ORDER BY r.revision_no DESC), '[]'::jsonb) INTO v_rows
    FROM (
      SELECT rv.id, rv.slug, rv.title, rv.revision_no, rv.action, rv.edited_by, rv.edited_by_agent, rv.revised_at,
             length(rv.content_md) AS content_length,
             (SELECT COALESCE(pr.full_name, pr.email) FROM public.profiles pr WHERE pr.id = rv.edited_by) AS edited_by_name
      FROM public.wiki_page_revisions rv WHERE rv.slug = p_slug AND public.wiki_revision_readable(rv.slug)
      ORDER BY rv.revision_no DESC
      LIMIT LEAST(GREATEST(COALESCE(p_limit,20),1),100)
    ) r;
    RETURN jsonb_build_object('success', true, 'slug', p_slug, 'revisions', v_rows);

  ELSIF p_action = 'get' THEN
    IF p_revision_id IS NULL THEN RAISE EXCEPTION 'get requires p_revision_id'; END IF;
    SELECT * INTO v_rev FROM public.wiki_page_revisions WHERE id = p_revision_id;
    IF NOT FOUND OR NOT public.wiki_revision_readable(v_rev.slug) THEN
      RAISE EXCEPTION 'Revision % not found', p_revision_id;
    END IF;
    RETURN jsonb_build_object('success', true, 'revision', to_jsonb(v_rev));

  ELSIF p_action = 'restore' THEN
    IF NOT v_is_writer THEN
      RAISE EXCEPTION 'Requires the wiki module — an admin can grant it under Users → Role Permissions';
    END IF;
    IF p_revision_id IS NULL THEN RAISE EXCEPTION 'restore requires p_revision_id'; END IF;
    SELECT * INTO v_rev FROM public.wiki_page_revisions WHERE id = p_revision_id;
    IF NOT FOUND THEN RAISE EXCEPTION 'Revision % not found', p_revision_id; END IF;
    UPDATE public.wiki_pages
    SET title = v_rev.title, content_md = v_rev.content_md, updated_at = now(), updated_by = auth.uid(), updated_by_agent = NULL
    WHERE slug = v_rev.slug;
    IF NOT FOUND THEN
      -- Page was deleted — restore recreates it.
      INSERT INTO public.wiki_pages (slug, title, content_md, created_by, updated_by)
      VALUES (v_rev.slug, v_rev.title, v_rev.content_md, auth.uid(), auth.uid());
    END IF;
    RETURN jsonb_build_object('success', true, 'slug', v_rev.slug,
      'restored_revision_no', v_rev.revision_no);

  ELSE
    RAISE EXCEPTION 'Unknown action %. Use list|get|restore', p_action;
  END IF;
END;
$function$;
REVOKE ALL ON FUNCTION public.wiki_page_history(text, text, uuid, integer) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.wiki_page_history(text, text, uuid, integer) TO authenticated, service_role;

-- Hierarchy and permissions are changed by an agent (service role) or an
-- admin's skill call, never by the browser: no session may call them.
REVOKE EXECUTE ON FUNCTION public.manage_wiki_hierarchy FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.manage_wiki_permissions FROM PUBLIC, anon, authenticated;

-- The wiki's pictures: whoever may read the wiki reads them; whoever may
-- write it uploads.
DO $wiki_images$
DECLARE attempt int := 0;
BEGIN
  LOOP
    attempt := attempt + 1;
    BEGIN
      DROP POLICY IF EXISTS "wiki-images staff read" ON storage.objects;
      DROP POLICY IF EXISTS "wiki-images readers read" ON storage.objects;
      CREATE POLICY "wiki-images readers read" ON storage.objects
        FOR SELECT TO authenticated
        USING (bucket_id = 'wiki-images'::text AND public.can_view_module(auth.uid(), 'wiki'));

      DROP POLICY IF EXISTS "wiki-images staff upload" ON storage.objects;
      DROP POLICY IF EXISTS "wiki-images writers upload" ON storage.objects;
      CREATE POLICY "wiki-images writers upload" ON storage.objects
        FOR INSERT TO authenticated
        WITH CHECK (bucket_id = 'wiki-images'::text AND public.can_access_module(auth.uid(), 'wiki'));
      EXIT;
    EXCEPTION WHEN deadlock_detected THEN
      IF attempt >= 5 THEN RAISE; END IF;
      PERFORM pg_sleep(attempt * 2);
    END;
  END LOOP;
END $wiki_images$;

SELECT public.matrix_view_policies();
