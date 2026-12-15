-- Villkorssidan visar villkoren, inte raden om en order (2026-12-15, optic).
--
-- 1. Villkoren är samma text som följer med ordern som bilaga, och börjar därför
--    med "Bilaga till Order nr [HUVUDAVTALETS NUMMER]". I ett avtal fyller
--    plattformen i numret; på villkorssidan finns ingen order, och besökaren
--    läste hakparentesen. get_public_terms lämnar raden utanför.
-- 2. Signeringssidan runt ett engelskt avtal talade sajtens språk. Uppslaget
--    svarar avtalets språk (mallens), och sidan läser det.
--
-- Idempotent: CREATE OR REPLACE; uppslaget får en ny kolumn och skapas om.

-- A short line that exists to name the order ("Annex to Order no. […]",
-- "**Till avtal:** […]") is left out, with the blank line after it. A number
-- inside running text keeps its sentence; the number reads as a blank.
CREATE OR REPLACE FUNCTION public._public_terms_body(p_body text)
RETURNS text
LANGUAGE sql IMMUTABLE SET search_path TO 'public'
AS $$
  SELECT replace(
    regexp_replace(p_body, '^[^\n]{0,60}\[HUVUDAVTALETS NUMMER\][*_.) \t\r]*$\n?\n?', '', 'gn'),
    '[HUVUDAVTALETS NUMMER]', '…');
$$;
REVOKE ALL ON FUNCTION public._public_terms_body(text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public._public_terms_body(text) TO service_role;

CREATE OR REPLACE FUNCTION public.get_public_terms()
RETURNS TABLE (
  id uuid,
  name text,
  description text,
  contract_type public.contract_type,
  language text,
  body_markdown text,
  updated_at timestamptz
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT t.id, t.name, NULL::text, t.contract_type, t.language,
         public._public_terms_body(t.body_markdown), t.updated_at
  FROM public.contract_templates t
  WHERE t.is_public AND t.is_active
  ORDER BY
    -- The general terms first, then the rest alphabetically.
    (t.name NOT ILIKE ALL (ARRAY['Allmänna%', 'General%'])), t.name;
$$;
GRANT EXECUTE ON FUNCTION public.get_public_terms() TO anon, authenticated, service_role;

DROP FUNCTION IF EXISTS public.get_public_contract(text);
CREATE FUNCTION public.get_public_contract(p_token text)
RETURNS TABLE(
  id uuid, title text, counterparty_name text, counterparty_email text,
  status public.contract_status, body_markdown text,
  signed_at timestamp with time zone, version integer, currency text,
  value_cents bigint, start_date date, end_date date,
  appendices jsonb, language text
)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public'
AS $$
  SELECT c.id, c.title, c.counterparty_name, c.counterparty_email, c.status,
         c.body_markdown, c.signed_at, c.version, c.currency, c.value_cents,
         c.start_date, c.end_date,
         coalesce((
           SELECT jsonb_agg(jsonb_build_object(
                    'id', d.id, 'label', d.label, 'title', d.title, 'kind', d.kind,
                    'body_markdown', d.body_markdown,
                    'file_name', d.file_name, 'file_url', d.file_url)
                  ORDER BY d.sort_order)
             FROM public.contract_documents d WHERE d.contract_id = c.id
         ), '[]'::jsonb) AS appendices,
         (SELECT t.language FROM public.contract_templates t WHERE t.id = c.template_id) AS language
    FROM public.contracts c
   WHERE public.token_is_plausible(p_token)
     AND c.accept_token IS NOT NULL
     AND c.accept_token = btrim(p_token)
   LIMIT 1;
$$;

REVOKE ALL ON FUNCTION public.get_public_contract(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_public_contract(text) TO anon, authenticated, service_role;

NOTIFY pgrst, 'reload schema';
