-- The Projects page's Changes tab answered "permission denied for function
-- project_person_name" for everyone, admin included (Magnus on Optic,
-- 2026-12-19). project_changes runs as the caller and names each actor
-- through project_person_name, a DEFINER function 20261029120000 judged
-- "never called by the browser" and revoked from authenticated. The browser
-- does call it — through project_changes.
--
-- Granted back, and the function now guards its own body: a name is answered
-- to the service role and to whoever may see Projects; anyone else gets NULL.
-- A name is not HR data, but a list of names is not for every session either.

CREATE OR REPLACE FUNCTION public.project_person_name(p_user_id uuid)
RETURNS text LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public' AS $$
  SELECT CASE WHEN auth.role() = 'service_role' OR public.can_view_module(auth.uid(), 'projects') THEN
    COALESCE(
      (SELECT NULLIF(btrim(e.name), '') FROM public.employees e WHERE e.user_id = p_user_id LIMIT 1),
      (SELECT COALESCE(NULLIF(btrim(pr.full_name), ''), NULLIF(btrim(pr.email), '')) FROM public.profiles pr WHERE pr.id = p_user_id))
  END;
$$;

REVOKE ALL ON FUNCTION public.project_person_name(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.project_person_name(uuid) TO authenticated, service_role;
