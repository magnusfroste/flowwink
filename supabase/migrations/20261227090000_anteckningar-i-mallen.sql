-- Notes in a template (2026-12-27).
--
-- A template is legal text with tokens, product sections and brackets, and the
-- people learning to write one had nowhere to say WHY a line is as it is. A
-- note is `{{!-- … --}}`, on its line or inside one, over as many lines as
-- it needs. It is the template's: every reader of a template's text reads it
-- without them — the renderer (the agreement, its documents, a draft written
-- again), the public terms page, the token and bracket checks, the product
-- sections and what a draft asks for. A note on a line of its own takes the
-- line with it, so a note between two table rows keeps the table whole. An
-- unclosed note stays visible and is named by the token check.
--
-- Notes are written for colleagues, so the templates are read by staff only:
-- "Authenticated view contract templates" let a signed-in customer read every
-- active template. Idempotent.
-- ============================================================================

CREATE OR REPLACE FUNCTION public._strip_template_comments(p_text text)
RETURNS text
LANGUAGE plpgsql IMMUTABLE SET search_path TO 'public'
AS $$
DECLARE
  t text := p_text;
  i int;          -- where the note starts
  e int;          -- the first character after it
  j int;
  ls int;         -- the start of its first line
  le int;         -- the end of its last line (the newline, or past the end)
BEGIN
  IF t IS NULL THEN RETURN NULL; END IF;
  LOOP
    i := strpos(t, '{{!--');
    EXIT WHEN i = 0;
    j := strpos(substr(t, i + 5), '--}}');
    EXIT WHEN j = 0;                       -- never closed: left as written
    e := i + 5 + j - 1 + 4;
    ls := i;
    WHILE ls > 1 AND substr(t, ls - 1, 1) IN (' ', E'\t') LOOP ls := ls - 1; END LOOP;
    le := e;
    WHILE le <= length(t) AND substr(t, le, 1) IN (' ', E'\t', E'\r') LOOP le := le + 1; END LOOP;
    IF (ls = 1 OR substr(t, ls - 1, 1) = E'\n') AND (le > length(t) OR substr(t, le, 1) = E'\n') THEN
      -- On lines of its own: the lines go too.
      t := substr(t, 1, ls - 1) || substr(t, le + 1);
    ELSE
      t := substr(t, 1, i - 1) || substr(t, e);
    END IF;
  END LOOP;
  RETURN t;
END;
$$;
GRANT EXECUTE ON FUNCTION public._strip_template_comments(text) TO authenticated, service_role;

CREATE OR REPLACE FUNCTION public._render_contract_tokens(p_body text, p_ctx jsonb)
RETURNS text
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO 'public'
AS $$
DECLARE
  v_body text;
  -- The agreement's own facts arrive in p_ctx; the supplier's and the site's
  -- are read here, from the one store every other surface reads.
  p_counterparty_name text := p_ctx->>'counterparty_name';
  p_counterparty_email text := p_ctx->>'counterparty_email';
  v_start date := COALESCE(NULLIF(p_ctx->>'start_date', '')::date, public.platform_today());
  v_end date := NULLIF(p_ctx->>'end_date', '')::date;
  v_value bigint := NULLIF(p_ctx->>'value_cents', '')::bigint;
  v_currency text := NULLIF(p_ctx->>'currency', '');
  v_title text := p_ctx->>'title';
  v_number text := NULLIF(p_ctx->>'contract_number', '');
  v_org text := NULLIF(trim(p_ctx->>'org_number'), '');
  v_cp_addr text := NULLIF(trim(p_ctx->>'counterparty_address'), '');
  v_quote_id uuid := CASE WHEN (p_ctx->>'quote_id') ~* '^[0-9a-f-]{36}$'
                          THEN (p_ctx->>'quote_id')::uuid END;
  v_site_url text;
  v_terms_slug text;
  v_profile jsonb;
  v_sup_name text;
  v_sup_org text;
  v_sup_addr text;
  v_sup_phone text;
  v_sup_email text;
  v_sup_signer text;
  v_lines jsonb;
  v_facts jsonb;
  v_seller_name text;
  v_seller_email text;
  v_sv boolean := lower(split_part(COALESCE(NULLIF(trim(p_ctx->>'language'), ''), 'sv'), '-', 1)) = 'sv';
BEGIN
  IF p_body IS NULL THEN RETURN NULL; END IF;

  -- The canonical public URL — the setting FlowPilot and the MCP skills
  -- already use for absolute links.
  SELECT NULLIF(trim(value->>'siteUrl'), ''),
         COALESCE(NULLIF(trim(value->>'termsSlug'), ''), 'terms')
  INTO v_site_url, v_terms_slug
  FROM public.site_settings WHERE key = 'general';
  v_terms_slug := COALESCE(v_terms_slug, 'terms');

  -- ── the supplier's own master data ──────────────────────────────────────
  -- Same store the About page, the invoice footer and FlowPilot's identity all
  -- read. Registered name is preferred over display name: an agreement names
  -- the legal entity.
  SELECT value INTO v_profile FROM public.site_settings WHERE key = 'company_profile';
  v_sup_name  := COALESCE(NULLIF(trim(v_profile->>'legal_name'), ''),
                          NULLIF(trim(v_profile->>'company_name'), ''));
  v_sup_org   := NULLIF(trim(v_profile->>'org_number'), '');
  v_sup_phone := NULLIF(trim(v_profile->>'contact_phone'), '');
  v_sup_email := NULLIF(trim(v_profile->>'contact_email'), '');
  v_sup_signer := NULLIF(trim(v_profile->>'ceo'), '');
  -- Street, postal code and city are three fields and one line on paper.
  v_sup_addr := NULLIF(trim(concat_ws(', ',
    NULLIF(trim(v_profile->>'address'), ''),
    NULLIF(trim(concat_ws(' ', NULLIF(trim(v_profile->>'postal_code'), ''),
                               NULLIF(trim(v_profile->>'city'), ''))), ''),
    NULLIF(trim(v_profile->>'country'), '')
  )), '');

  -- A note in the template is the template's: it never reaches the agreement.
  v_body := public._strip_template_comments(p_body);
  v_body := replace(v_body, '{{counterparty.name}}', COALESCE(p_counterparty_name, ''));
  v_body := replace(v_body, '{{counterparty.email}}', COALESCE(p_counterparty_email, ''));
  v_body := replace(v_body, '{{today}}', to_char(COALESCE(NULLIF(current_setting('app.contract_today', true), '')::date, public.platform_today()), 'YYYY-MM-DD'));
  v_body := replace(v_body, '{{start_date}}', to_char(v_start, 'YYYY-MM-DD'));
  v_body := replace(v_body, '{{end_date}}', COALESCE(to_char(v_end, 'YYYY-MM-DD'), 'TBD'));
  -- NULL poisons replace(): one NULL argument nulls the ENTIRE body. The UI
  -- dialog always sends value_cents so this never fired from there — but an
  -- agent calling the RPC bare, against a template with no default value,
  -- got a contract with a NULL body and a success envelope. Unknown renders
  -- as the visible bracket, per the convention everywhere else in this body.
  v_body := replace(v_body, '{{value}}',
    COALESCE(public.format_business_amount(v_value::bigint), '[BELOPP]'));
  v_body := replace(v_body, '{{currency}}', COALESCE(v_currency, '[VALUTA]'));
  v_body := replace(v_body, '{{title}}', COALESCE(v_title, ''));

  -- The agreement can finally name itself.
  v_body := replace(v_body, '{{contract.number}}', COALESCE(v_number, '[AVTALSNR]'));
  v_body := replace(v_body, '[AVTALSNR]', COALESCE(v_number, '[AVTALSNR]'));

  IF v_org IS NOT NULL THEN
    v_body := replace(v_body, '{{counterparty.org_number}}', v_org);
    v_body := replace(v_body, '[KUNDENS ORGNR]', v_org);
  END IF;
  v_body := replace(v_body, '{{counterparty.org_number}}', '[KUNDENS ORGNR]');

  IF v_cp_addr IS NOT NULL THEN
    v_body := replace(v_body, '{{counterparty.address}}', v_cp_addr);
    v_body := replace(v_body, '[KUNDENS ADRESS]', v_cp_addr);
  END IF;
  v_body := replace(v_body, '{{counterparty.address}}', '[KUNDENS ADRESS]');

  IF position('{{counterparty.contact}}' in v_body) > 0 THEN
    v_body := replace(v_body, '{{counterparty.contact}}',
      COALESCE(public._contract_contact_person(p_counterparty_email, v_quote_id, p_counterparty_name, v_org IS NOT NULL),
               CASE WHEN v_sv THEN '[KUNDENS KONTAKTPERSON]' ELSE '[CUSTOMER CONTACT PERSON]' END));
  END IF;

  IF position('{{counterparty.phone}}' in v_body) > 0 THEN
    v_body := replace(v_body, '{{counterparty.phone}}',
      COALESCE(public._contract_contact_phone(p_counterparty_email, v_quote_id, NULLIF(p_ctx->>'company_id', '')::uuid),
               CASE WHEN v_sv THEN '[KUNDENS TELEFON]' ELSE '[CUSTOMER TELEPHONE]' END));
  END IF;

  -- The seller who holds the deal is the business's contact person.
  IF position('{{supplier.contact' in v_body) > 0 THEN
    SELECT s.name, s.email INTO v_seller_name, v_seller_email
      FROM public._contract_seller(v_quote_id, NULLIF(p_ctx->>'deal_id', '')::uuid, NULLIF(p_ctx->>'drafted_by', '')::uuid) s;
    v_body := replace(v_body, '{{supplier.contact}}',
      COALESCE(v_seller_name, CASE WHEN v_sv THEN '[VÅR KONTAKTPERSON]' ELSE '[OUR CONTACT PERSON]' END));
    v_body := replace(v_body, '{{supplier.contact_email}}',
      COALESCE(v_seller_email, CASE WHEN v_sv THEN '[VÅR KONTAKTPERSONS E-POST]' ELSE '[OUR CONTACT PERSON''S EMAIL]' END));
  END IF;

  -- Supplier side. Each guarded on its own: a profile filled in halfway should
  -- contribute the half it has, not nothing.
  IF v_sup_name IS NOT NULL THEN
    v_body := replace(v_body, '{{supplier.name}}', v_sup_name);
    v_body := replace(v_body, '[LEVERANTÖRENS FIRMA]', v_sup_name);
  END IF;
  IF v_sup_org IS NOT NULL THEN
    v_body := replace(v_body, '{{supplier.org_number}}', v_sup_org);
    v_body := replace(v_body, '[ORGNR]', v_sup_org);
  END IF;
  IF v_sup_addr IS NOT NULL THEN
    v_body := replace(v_body, '{{supplier.address}}', v_sup_addr);
    v_body := replace(v_body, '[ADRESS]', v_sup_addr);
  END IF;
  IF v_sup_phone IS NOT NULL THEN
    v_body := replace(v_body, '{{supplier.phone}}', v_sup_phone);
    v_body := replace(v_body, '[TELEFON]', v_sup_phone);
  END IF;
  IF v_sup_email IS NOT NULL THEN
    v_body := replace(v_body, '{{supplier.email}}', v_sup_email);
    v_body := replace(v_body, '[E-POST]', v_sup_email);
  END IF;
  IF v_sup_signer IS NOT NULL THEN
    v_body := replace(v_body, '{{supplier.signatory}}', v_sup_signer);
    v_body := replace(v_body, '[NAMN]', v_sup_signer);
  END IF;

  -- Anything still unresolved keeps its placeholder rather than going blank —
  -- the whole point. A signer must be able to see what is missing.
  v_body := replace(v_body, '{{supplier.name}}', '[LEVERANTÖRENS FIRMA]');
  v_body := replace(v_body, '{{supplier.org_number}}', '[ORGNR]');
  v_body := replace(v_body, '{{supplier.address}}', '[ADRESS]');
  v_body := replace(v_body, '{{supplier.phone}}', '[TELEFON]');
  v_body := replace(v_body, '{{supplier.email}}', '[E-POST]');
  v_body := replace(v_body, '{{supplier.signatory}}', '[NAMN]');

  -- The quote's agreed lines, in the agreement's language. Unknown renders as
  -- the visible bracket, like every other gap in this body.
  IF position('{{quote.lines}}' in v_body) > 0 THEN
    v_body := replace(v_body, '{{quote.lines}}',
      COALESCE(public._contract_quote_lines(v_quote_id, p_ctx->>'language'),
               -- No quote: the agreement's own lines, taken from its deal.
               CASE WHEN v_quote_id IS NULL
                    THEN public._contract_own_lines_text(p_ctx->'lines', v_currency, p_ctx->>'language') END,
               CASE WHEN v_sv THEN '[PRISER ENLIGT ACCEPTERAD OFFERT]' ELSE '[PRICES FROM THE ACCEPTED QUOTE]' END));
  END IF;

  IF v_site_url IS NOT NULL THEN
    v_body := replace(v_body, '{{terms_url}}', public.terms_page_url(v_site_url, v_terms_slug, p_ctx->>'language'));
    v_body := replace(v_body, '{{site_url}}', rtrim(v_site_url, '/'));
  END IF;
  -- Unset site URL: readable prose, never leftover markup.
  v_body := replace(v_body, '{{terms_url}}', CASE WHEN v_sv THEN 'Leverantörens webbplats' ELSE 'the supplier''s website' END);
  v_body := replace(v_body, '{{site_url}}', CASE WHEN v_sv THEN 'Leverantörens webbplats' ELSE 'the supplier''s website' END);

  -- For how long, and how often it is invoiced.
  v_body := replace(v_body, '{{term}}',
    COALESCE(public._contract_term_text(v_start, v_end, v_sv), CASE WHEN v_sv THEN '[LÖPTID]' ELSE '[TERM]' END));

  IF v_body LIKE '%{{billing_interval}}%' OR v_body LIKE '%{{line.%' OR v_body LIKE '%{{service.%'
     OR v_body ~* '\{\{\s*[#^]\s*product' THEN
    -- What was agreed: the quote's lines, else the agreement's own.
    -- Each line with what it knows at the order (the agreement's line_facts, else what
    -- its lines carry) and its product's order fields, which the rows print.
    v_facts := CASE WHEN jsonb_typeof(p_ctx->'line_facts') = 'object' THEN p_ctx->'line_facts'
                    ELSE public._agreed_line_facts(v_quote_id, p_ctx->'lines', '{}'::jsonb) END;
    SELECT jsonb_agg(jsonb_build_object('name', l.name, 'q', l.quantity, 'cents', l.amount_cents, 'c', l.cadence,
                              'p', p.name,
                              'f', COALESCE(v_facts->(l.n::text), '{}'::jsonb),
                              'fields', COALESCE((SELECT jsonb_agg(e) FROM jsonb_array_elements(COALESCE(p.delivery_fields, '[]'::jsonb)) e
                                                   WHERE e->>'known_at' = 'order'), '[]'::jsonb)) ORDER BY l.n)
      INTO v_lines
      FROM (SELECT * FROM public._quote_agreed_lines(v_quote_id) WHERE v_quote_id IS NOT NULL
            UNION ALL
            SELECT * FROM public._lines_agreed(p_ctx->'lines') WHERE v_quote_id IS NULL) l
      LEFT JOIN public.products p ON p.id = l.product_id;
    v_body := replace(v_body, '{{billing_interval}}',
      COALESCE(public._contract_interval_text(
                 -- Said for this agreement, else what its lines say. Monthly and yearly
                 -- fees together are invoiced by the month (_quote_recurring_fee).
                 COALESCE(NULLIF(p_ctx->>'billing_interval', ''),
                          (SELECT CASE WHEN bool_or(e->>'c' = 'month') THEN 'month'
                                       WHEN bool_or(e->>'c' = 'year') THEN 'year'
                                       ELSE 'once' END
                             FROM jsonb_array_elements(v_lines) e HAVING count(*) > 0)),
                 NULLIF(p_ctx->>'billing_interval_count', '')::integer, v_sv),
               CASE WHEN v_sv THEN '[FAKTURERINGSINTERVALL]' ELSE '[INVOICING INTERVAL]' END));
    v_body := public._expand_contract_lines(v_body, v_lines, v_sv);
  END IF;

  RETURN v_body;
END;
$$;

REVOKE ALL ON FUNCTION public._render_contract_tokens(text, jsonb) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public._render_contract_tokens(text, jsonb) TO service_role;

CREATE OR REPLACE FUNCTION public._contract_template_unrendered_tokens(p_body text)
RETURNS jsonb
LANGUAGE sql STABLE
AS $$
  SELECT COALESCE(jsonb_agg(DISTINCT t[1]), '[]'::jsonb)
         || CASE WHEN public._strip_template_comments(p_body) LIKE '%{{!--%'
                 THEN '["!-- (a comment that is never closed with --}})"]'::jsonb ELSE '[]'::jsonb END
  FROM regexp_matches(public._strip_template_comments(p_body), '\{\{([^}]+)\}\}', 'g') AS t
  WHERE t[1] !~* '^\s*[#^/]\s*product'
    AND t[1] !~ '^!--'
    AND t[1] NOT IN ('counterparty.name','counterparty.email','today',
                     'start_date','end_date','value','currency','title',
                     'counterparty.org_number','counterparty.address','counterparty.contact',
                     'counterparty.phone',
                     'supplier.name','supplier.org_number','supplier.address',
                     'supplier.phone','supplier.email','supplier.signatory',
                     'supplier.contact','supplier.contact_email',
                     'terms_url','site_url','quote.lines',
                     'contract.number','term','billing_interval',
                     'line.number','line.name','line.quantity','line.one_time_fee','line.recurring_fee','line.details',
                     'service.number','service.name','service.quantity','service.one_time_fee','service.recurring_fee','service.details')
    -- A line's field: {{line.<key>}} / {{service.<key>}} for a key some product's delivery fields carry.
    AND NOT (t[1] ~ '^(line|service)\.[a-z][a-z0-9_]*$'
             AND regexp_replace(t[1], '^(line|service)\.', '') = ANY(public._delivery_field_keys()));
$$;



CREATE OR REPLACE FUNCTION public._contract_section_products(p_body text)
RETURNS text[]
LANGUAGE sql IMMUTABLE SET search_path TO 'public'
AS $$
  SELECT COALESCE(array_agg(DISTINCT btrim(n)), '{}')
    FROM regexp_matches(COALESCE(public._strip_template_comments(p_body), ''), '\{\{\s*[#^]\s*product\s+([^}]*)\}\}', 'gi') AS m,
         unnest(regexp_split_to_array(m[1], '\s*[,|]\s*')) AS n
   WHERE btrim(n) <> '';
$$;



CREATE OR REPLACE FUNCTION public._contract_template_open_brackets(p_body text)
RETURNS text[]
LANGUAGE sql IMMUTABLE SET search_path TO 'public'
AS $$
  SELECT COALESCE(array_agg(DISTINCT m[1]), '{}')
    FROM regexp_matches(COALESCE(public._strip_template_comments(p_body), ''), '(\[[^]\[\n]{1,160}\])(?!\()', 'g') AS m
   WHERE m[1] !~ '^\[(\s|x|X|\^.*)\]$'
     AND m[1] <> '[HUVUDAVTALETS NUMMER]';
$$;

REVOKE ALL ON FUNCTION public._contract_template_open_brackets(text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public._contract_template_open_brackets(text) TO service_role;

CREATE OR REPLACE FUNCTION public._public_terms_body(p_body text)
RETURNS text
LANGUAGE sql IMMUTABLE SET search_path TO 'public'
AS $$
  SELECT regexp_replace(
           replace(
             regexp_replace(
               regexp_replace(public._strip_template_comments(p_body), '^[^\n]{0,60}\[HUVUDAVTALETS NUMMER\][*_.) \t\r]*$\n?\n?', '', 'gn'),
               '^[^\n{]{0,60}\{\{\s*contract\.number\s*\}\}[*_.) \t\r]*$\n?\n?', '', 'gn'),
             '[HUVUDAVTALETS NUMMER]', '…'),
           '\{\{\s*contract\.number\s*\}\}', '…', 'g');
$$;

REVOKE ALL ON FUNCTION public._public_terms_body(text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public._public_terms_body(text) TO service_role;

CREATE OR REPLACE FUNCTION public.contract_draft_asks(
  p_template_id uuid,
  p_quote_id uuid DEFAULT NULL,
  p_counterparty_name text DEFAULT NULL,
  p_company_id uuid DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO 'public'
AS $$
DECLARE
  v_text text;
  v_company public.companies%ROWTYPE;
  v_asks text[] := '{}';
BEGIN
  IF NOT (auth.role() = 'service_role' OR public.can_access_module(auth.uid(), 'contracts')) THEN
    RAISE EXCEPTION 'contract_draft_asks: not allowed for this caller' USING ERRCODE = 'insufficient_privilege';
  END IF;

  SELECT string_agg(COALESCE(t.body_markdown, ''), E'\n') INTO v_text
    FROM public.contract_templates m
    JOIN public.contract_templates t ON t.id = m.id OR t.id = ANY(m.attached_template_ids)
   WHERE m.id = p_template_id;
  v_text := public._strip_template_comments(v_text);
  IF v_text IS NULL THEN
    RAISE EXCEPTION 'Template not found: %', p_template_id;
  END IF;

  SELECT * INTO v_company FROM public.companies
   WHERE id = public._contract_company_for(p_company_id, p_quote_id, p_counterparty_name);

  IF (position('{{counterparty.org_number}}' in v_text) > 0 OR position('[KUNDENS ORGNR]' in v_text) > 0)
     AND NULLIF(trim(v_company.org_number), '') IS NULL THEN
    v_asks := v_asks || 'org_number'::text;
  END IF;
  IF (position('{{counterparty.address}}' in v_text) > 0 OR position('[KUNDENS ADRESS]' in v_text) > 0)
     AND NULLIF(trim(v_company.address), '') IS NULL THEN
    v_asks := v_asks || 'address'::text;
  END IF;

  RETURN jsonb_build_object(
    'asks', to_jsonb(v_asks),
    'company', CASE WHEN v_company.id IS NULL THEN NULL
                    ELSE jsonb_build_object('id', v_company.id, 'name', v_company.name) END);
END;
$$;

REVOKE ALL ON FUNCTION public.contract_draft_asks(uuid, uuid, text, uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.contract_draft_asks(uuid, uuid, text, uuid) TO authenticated, service_role;

-- ── Templates are read by staff ─────────────────────────────────────────────
DROP POLICY IF EXISTS "Authenticated view contract templates" ON public.contract_templates;
CREATE POLICY "Authenticated view contract templates" ON public.contract_templates
  FOR SELECT TO authenticated
  USING (public.is_staff(auth.uid()) AND (is_active = true OR public.has_role(auth.uid(), 'admin'::public.app_role)));

-- Proof: pure functions, no rows touched.
DO $$
DECLARE
  v text;
BEGIN
  v := public._strip_template_comments(E'| A | B |\n|---|---|\n{{!-- the rows follow --}}\n| 1 | 2 |');
  IF v <> E'| A | B |\n|---|---|\n| 1 | 2 |' THEN RAISE EXCEPTION 'a note on its own line: %', v; END IF;
  v := public._strip_template_comments(E'Text {{!-- inline --}}here.');
  IF v <> 'Text here.' THEN RAISE EXCEPTION 'an inline note: %', v; END IF;
  v := public._strip_template_comments(E'# T\n\n{{!-- one\n  two {{service.details}} [Label]\n--}}\n\nBody');
  IF v <> E'# T\n\n\nBody' THEN RAISE EXCEPTION 'a note over lines: %', v; END IF;
  v := public._strip_template_comments('Open {{!-- never closed');
  IF v <> 'Open {{!-- never closed' THEN RAISE EXCEPTION 'an unclosed note: %', v; END IF;
  IF cardinality(public._contract_template_open_brackets(E'{{!-- write [Label] here --}}\nText')) <> 0 THEN
    RAISE EXCEPTION 'a bracket in a note is not undecided';
  END IF;
  IF public._contract_template_unrendered_tokens(E'{{!-- {{nope}} --}}') <> '[]'::jsonb THEN
    RAISE EXCEPTION 'a token in a note is not unknown';
  END IF;
  IF public._contract_template_unrendered_tokens('{{!-- open') = '[]'::jsonb THEN
    RAISE EXCEPTION 'an unclosed note is named';
  END IF;
END;
$$;

NOTIFY pgrst, 'reload schema';
