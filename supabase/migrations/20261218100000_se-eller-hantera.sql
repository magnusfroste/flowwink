-- See or manage: a grant in the role matrix has a level (2026-12-18).
--
-- A customer asks the salesperson about their invoice, not finance. The
-- salesperson could not see it: a grant was all or nothing, and Invoicing is
-- the finance people's to run. Now each grant in role_module_access is
-- 'view' or 'manage':
--
--   can_view_module(user, module)    — any grant (or admin): reads.
--   can_access_module(user, module)  — a 'manage' grant (or admin): writes,
--                                      and every other gate that asks it.
--
-- Every existing row is 'manage', so nobody loses anything. The read rules
-- follow from the write rules, never by hand: for every row-level policy that
-- asks can_access_module, matrix_view_policies() gives a SELECT policy that
-- asks can_view_module instead (a SELECT policy is rewritten in place, a
-- FOR ALL policy gets a "(view)" twin). A migration that adds such a policy
-- calls public.matrix_view_policies() at its end (a guard reads for it).
--
-- Sales is given Invoicing at 'view', in the defaults and on every live
-- matrix where sales holds no Invoicing grant at all.

-- 1. The level -----------------------------------------------------------------
ALTER TABLE public.role_module_access
  ADD COLUMN IF NOT EXISTS access_level text NOT NULL DEFAULT 'manage';
ALTER TABLE public.role_module_access_defaults
  ADD COLUMN IF NOT EXISTS access_level text NOT NULL DEFAULT 'manage';

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'role_module_access_level_check') THEN
    ALTER TABLE public.role_module_access
      ADD CONSTRAINT role_module_access_level_check CHECK (access_level IN ('view', 'manage'));
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'role_module_access_defaults_level_check') THEN
    ALTER TABLE public.role_module_access_defaults
      ADD CONSTRAINT role_module_access_defaults_level_check CHECK (access_level IN ('view', 'manage'));
  END IF;
END $$;

-- 2. The two questions -----------------------------------------------------------
CREATE OR REPLACE FUNCTION public.can_view_module(_user_id uuid, _module_id text)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path TO 'public'
AS $$
  SELECT public.session_mfa_ok(_user_id)
     AND (
       public.has_role(_user_id, 'admin'::app_role)
       OR EXISTS (
            SELECT 1
              FROM public.user_roles ur
              JOIN public.role_module_access rma ON rma.role = ur.role
             WHERE ur.user_id = _user_id
               AND rma.module_id = _module_id
          )
     );
$$;
GRANT EXECUTE ON FUNCTION public.can_view_module(uuid, text) TO authenticated, anon, service_role;

CREATE OR REPLACE FUNCTION public.can_access_module(_user_id uuid, _module_id text)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path TO 'public'
AS $$
  SELECT public.session_mfa_ok(_user_id)
     AND (
       public.has_role(_user_id, 'admin'::app_role)
       OR EXISTS (
            SELECT 1
              FROM public.user_roles ur
              JOIN public.role_module_access rma ON rma.role = ur.role
             WHERE ur.user_id = _user_id
               AND rma.module_id = _module_id
               AND rma.access_level = 'manage'
          )
     );
$$;
GRANT EXECUTE ON FUNCTION public.can_access_module(uuid, text) TO authenticated, anon, service_role;

-- 3. Reads follow the writes -------------------------------------------------------
-- Re-runnable: a SELECT policy already asking can_view_module is left as it is,
-- a "(view)" twin is rebuilt from its FOR ALL policy every run.
CREATE OR REPLACE FUNCTION public.matrix_view_policies()
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
DECLARE
  p record;
  v_twin text;
  v_roles text;
  v_qual text;
  n integer := 0;
BEGIN
  -- Rewrites policies: a migration (the owner), the service role or an admin.
  IF NOT (auth.role() = 'service_role'
          OR session_user IN ('postgres', 'supabase_admin')
          OR public.has_role(auth.uid(), 'admin'::app_role)) THEN
    RAISE EXCEPTION 'Only a migration, the service role or an admin rebuilds the read policies';
  END IF;

  FOR p IN
    SELECT schemaname, tablename, policyname, cmd, roles, qual
      FROM pg_policies
     WHERE schemaname = 'public'
       AND cmd IN ('SELECT', 'ALL')
       AND permissive = 'PERMISSIVE'
       AND qual ~ 'can_access_module\('
       AND policyname NOT LIKE '% (view)'
  LOOP
    v_qual := regexp_replace(p.qual, 'can_access_module\(', 'can_view_module(', 'g');
    IF p.cmd = 'SELECT' THEN
      EXECUTE format('ALTER POLICY %I ON %I.%I USING (%s)', p.policyname, p.schemaname, p.tablename, v_qual);
    ELSE
      v_twin := left(p.policyname, 56) || ' (view)';
      SELECT string_agg(CASE WHEN r = 'public' THEN 'public' ELSE quote_ident(r) END, ', ')
        INTO v_roles FROM unnest(p.roles) AS r;
      EXECUTE format('DROP POLICY IF EXISTS %I ON %I.%I', v_twin, p.schemaname, p.tablename);
      EXECUTE format('CREATE POLICY %I ON %I.%I AS PERMISSIVE FOR SELECT TO %s USING (%s)',
                     v_twin, p.schemaname, p.tablename, v_roles, v_qual);
    END IF;
    n := n + 1;
  END LOOP;
  RETURN n;
END;
$$;
REVOKE ALL ON FUNCTION public.matrix_view_policies() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.matrix_view_policies() TO service_role;

SELECT public.matrix_view_policies();

-- A read function the browser calls asks the read question.
DO $$
DECLARE
  v_def text;
BEGIN
  SELECT pg_get_functiondef(p.oid) INTO v_def
    FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
   WHERE n.nspname = 'public' AND p.proname = 'ar_aging_report'
   LIMIT 1;
  IF v_def IS NOT NULL AND v_def ~ 'can_access_module\(auth\.uid\(\), *''invoicing''\)' THEN
    EXECUTE regexp_replace(v_def, 'can_access_module\(auth\.uid\(\), *''invoicing''\)',
                           'can_view_module(auth.uid(), ''invoicing'')', 'g');
  END IF;
END $$;

-- 4. Resetting a role keeps the levels ---------------------------------------------
CREATE OR REPLACE FUNCTION public.reset_role_module_access(_role public.app_role)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
BEGIN
  IF NOT public.has_role(auth.uid(), 'admin') THEN
    RAISE EXCEPTION 'Only admins can reset role permissions';
  END IF;

  DELETE FROM public.role_module_access WHERE role = _role;

  INSERT INTO public.role_module_access (role, module_id, access_level)
  SELECT role, module_id, access_level
  FROM public.role_module_access_defaults
  WHERE role = _role
  ON CONFLICT DO NOTHING;

  INSERT INTO public.audit_logs (action, entity_type, user_id, metadata)
  VALUES ('role_module_access.reset_role', 'role_module_access', auth.uid(), jsonb_build_object('role', _role));
END;
$$;

CREATE OR REPLACE FUNCTION public.reset_all_role_module_access()
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
BEGIN
  IF NOT public.has_role(auth.uid(), 'admin') THEN
    RAISE EXCEPTION 'Only admins can reset role permissions';
  END IF;

  DELETE FROM public.role_module_access;

  INSERT INTO public.role_module_access (role, module_id, access_level)
  SELECT role, module_id, access_level FROM public.role_module_access_defaults
  ON CONFLICT DO NOTHING;

  INSERT INTO public.audit_logs (action, entity_type, user_id, metadata)
  VALUES ('role_module_access.reset_all', 'role_module_access', auth.uid(), '{}'::jsonb);
END;
$$;

-- 5. Sales sees the invoices ---------------------------------------------------------
INSERT INTO public.role_module_access_defaults (role, module_id, access_level)
VALUES ('sales'::public.app_role, 'invoicing', 'view')
ON CONFLICT (role, module_id) DO NOTHING;

INSERT INTO public.role_module_access (role, module_id, access_level)
SELECT 'sales'::public.app_role, 'invoicing', 'view'
 WHERE NOT EXISTS (SELECT 1 FROM public.role_module_access
                    WHERE role = 'sales'::public.app_role AND module_id = 'invoicing');

-- 6. Proof (structural: it touches no row of the instance's own) ------------------
DO $$
DECLARE
  v_missing integer;
BEGIN
  SELECT count(*) INTO v_missing
    FROM pg_policies a
   WHERE a.schemaname = 'public' AND a.cmd = 'ALL' AND a.permissive = 'PERMISSIVE'
     AND a.qual ~ 'can_access_module\(' AND a.policyname NOT LIKE '% (view)'
     AND NOT EXISTS (SELECT 1 FROM pg_policies b
                      WHERE b.schemaname = a.schemaname AND b.tablename = a.tablename
                        AND b.policyname = left(a.policyname, 56) || ' (view)'
                        AND b.cmd = 'SELECT' AND b.qual ~ 'can_view_module\(');
  IF v_missing > 0 THEN
    RAISE EXCEPTION 'see-or-manage: % module policies have no read twin', v_missing;
  END IF;

  IF EXISTS (SELECT 1 FROM pg_policies
              WHERE schemaname = 'public' AND cmd = 'SELECT' AND permissive = 'PERMISSIVE'
                AND qual ~ 'can_access_module\(') THEN
    RAISE EXCEPTION 'see-or-manage: a read policy still asks the write question';
  END IF;

  IF public.can_view_module('00000000-0000-0000-0000-000000000000'::uuid, 'invoicing')
     OR public.can_access_module('00000000-0000-0000-0000-000000000000'::uuid, 'invoicing') THEN
    RAISE EXCEPTION 'see-or-manage: a stranger may read invoices';
  END IF;
END $$;
