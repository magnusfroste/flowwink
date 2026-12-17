-- Ordern följer sina produkter.
--
-- Optic sells fibre, colocation, internet and a private AI service on one order
-- (2026-12-17). The order asked every customer for a route and a hand-over
-- point, an AI customer too, and the product specification of each service was
-- a document the seller had to remember to attach. Now:
--
--   · A part of a template between {{#product A, B}} and {{/product}} is in the
--     agreement only when an agreed line is one of those products;
--     {{^product A}} … {{/product}} only when none is. Inside a section, the
--     {{line.*}} and {{service.*}} rows are that section's lines, with the
--     numbers they carry everywhere else.
--   · A document can belong to products (contract_templates.product_ids). An
--     agreement is born with the documents of the products it was agreed on,
--     in its own language where one exists, beside those its template attaches.
--
-- A product named in a section that the shop does not have is answered on save
-- (unknown_products), never guessed at. Idempotent.
-- ============================================================================

ALTER TABLE public.contract_templates ADD COLUMN IF NOT EXISTS product_ids uuid[] NOT NULL DEFAULT '{}';
COMMENT ON COLUMN public.contract_templates.product_ids IS
  'The products this document belongs to: an agreement on one of them is born with it attached (contract_brings_its_documents).';

-- ── 1. A section marker is no token ─────────────────────────────────────────
CREATE OR REPLACE FUNCTION public._contract_template_unrendered_tokens(p_body text)
RETURNS jsonb
LANGUAGE sql STABLE
AS $$
  SELECT COALESCE(jsonb_agg(DISTINCT t[1]), '[]'::jsonb)
  FROM regexp_matches(p_body, '\{\{([^}]+)\}\}', 'g') AS t
  WHERE t[1] !~* '^\s*[#^/]\s*product'
    AND t[1] NOT IN ('counterparty.name','counterparty.email','today',
                     'start_date','end_date','value','currency','title',
                     'counterparty.org_number','counterparty.address','counterparty.contact',
                     'counterparty.phone',
                     'supplier.name','supplier.org_number','supplier.address',
                     'supplier.phone','supplier.email','supplier.signatory',
                     'supplier.contact','supplier.contact_email',
                     'terms_url','site_url','quote.lines',
                     'contract.number','term','billing_interval',
                     'line.number','line.name','line.quantity','line.one_time_fee','line.recurring_fee',
                     'service.number','service.name','service.quantity','service.one_time_fee','service.recurring_fee');
$$;

-- The names a template's sections ask for, as written.
CREATE OR REPLACE FUNCTION public._contract_section_products(p_body text)
RETURNS text[]
LANGUAGE sql IMMUTABLE SET search_path TO 'public'
AS $$
  SELECT COALESCE(array_agg(DISTINCT btrim(n)), '{}')
    FROM regexp_matches(COALESCE(p_body, ''), '\{\{\s*[#^]\s*product\s+([^}]*)\}\}', 'gi') AS m,
         unnest(regexp_split_to_array(m[1], '\s*[,|]\s*')) AS n
   WHERE btrim(n) <> '';
$$;

-- Those the shop has no product called.
CREATE OR REPLACE FUNCTION public._contract_template_unknown_products(p_body text)
RETURNS jsonb
LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public'
AS $$
  SELECT COALESCE(jsonb_agg(n ORDER BY n), '[]'::jsonb)
    FROM unnest(public._contract_section_products(p_body)) AS n
   WHERE NOT EXISTS (SELECT 1 FROM public.products p WHERE lower(btrim(p.name)) = lower(n));
$$;
REVOKE ALL ON FUNCTION public._contract_template_unknown_products(text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public._contract_template_unknown_products(text) TO authenticated, service_role;

-- ── 2. Sections and rows ────────────────────────────────────────────────────
-- p_lines: [{name, q, cents, c, p}] where p is the line's product name. A
-- marker stands on a line of its own. A section that is off keeps nothing,
-- the sections inside it included; an unclosed one runs to the end.
CREATE OR REPLACE FUNCTION public._expand_contract_lines(p_body text, p_lines jsonb, p_sv boolean)
RETURNS text
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO 'public'
AS $$
DECLARE
  v_row text;
  v_out text[] := '{}';
  v_l record;
  v_new text;
  v_prefix text;
  v_services boolean;
  v_any_recurring boolean;
  v_amount text := CASE WHEN p_sv THEN '[BELOPP]' ELSE '[AMOUNT]' END;
  v_m text[];
  v_names text[];
  v_has boolean;
  v_on boolean[] := '{}';      -- one per open section: is it in the agreement
  v_scope text[] := '{}';      -- one per open section: the products its rows are ('' = every line)
  v_filter text[];             -- the innermost {{#product}}'s products, NULL outside any
  v_sel jsonb;                 -- the lines in reach, each with its number
  i int;
BEGIN
  IF p_body IS NULL THEN RETURN NULL; END IF;
  FOREACH v_row IN ARRAY string_to_array(p_body, E'\n') LOOP
    v_m := regexp_match(v_row, '^\s*\{\{\s*([#^])\s*product\s+([^}]*)\}\}\s*$', 'i');
    IF v_m IS NOT NULL THEN
      SELECT array_agg(lower(btrim(n))) INTO v_names
        FROM unnest(regexp_split_to_array(v_m[2], '\s*[,|]\s*')) n WHERE btrim(n) <> '';
      v_has := EXISTS (SELECT 1 FROM jsonb_array_elements(COALESCE(p_lines, '[]'::jsonb)) e
                        WHERE lower(btrim(COALESCE(e->>'p', ''))) = ANY(COALESCE(v_names, '{}')));
      v_on := v_on || (CASE WHEN v_m[1] = '#' THEN v_has ELSE NOT v_has END);
      v_scope := v_scope || CASE WHEN v_m[1] = '#' THEN array_to_string(v_names, E'\x1f') ELSE '' END;
      CONTINUE;
    END IF;
    IF v_row ~* '^\s*\{\{\s*/\s*product\s*\}\}\s*$' THEN
      IF cardinality(v_on) > 0 THEN
        v_on := v_on[1:cardinality(v_on) - 1];
        v_scope := v_scope[1:cardinality(v_scope) - 1];
      END IF;
      CONTINUE;
    END IF;
    IF false = ANY(v_on) THEN CONTINUE; END IF;

    IF v_row NOT LIKE '%{{line.%' AND v_row NOT LIKE '%{{service.%' THEN
      v_out := v_out || v_row;
      CONTINUE;
    END IF;

    -- The rows of the innermost section that names products, else every line.
    v_filter := NULL;
    FOR i IN REVERSE cardinality(v_scope)..1 LOOP
      IF v_scope[i] <> '' THEN v_filter := string_to_array(v_scope[i], E'\x1f'); EXIT; END IF;
    END LOOP;
    SELECT jsonb_agg(e.li || jsonb_build_object('n', e.n) ORDER BY e.n) INTO v_sel
      FROM jsonb_array_elements(COALESCE(p_lines, '[]'::jsonb)) WITH ORDINALITY AS e(li, n)
     WHERE v_filter IS NULL OR lower(btrim(COALESCE(e.li->>'p', ''))) = ANY(v_filter);
    v_any_recurring := EXISTS (SELECT 1 FROM jsonb_array_elements(COALESCE(v_sel, '[]'::jsonb)) e WHERE e->>'c' IN ('month', 'year'));
    v_services := v_row LIKE '%{{service.%' AND v_any_recurring;

    FOR v_l IN
      SELECT (e->>'n')::bigint AS n, e->>'name' AS name, (e->>'q')::numeric AS q, (e->>'cents')::bigint AS cents, e->>'c' AS c
        FROM jsonb_array_elements(COALESCE(v_sel, '[]'::jsonb)) AS e
       WHERE NOT v_services OR e->>'c' IN ('month', 'year')
      UNION ALL
      -- Nothing agreed: the row stands once, and says what is missing.
      SELECT 1, NULL, NULL, NULL, NULL WHERE COALESCE(jsonb_array_length(v_sel), 0) = 0
      ORDER BY 1
    LOOP
      v_new := v_row;
      FOREACH v_prefix IN ARRAY ARRAY['line', 'service'] LOOP
        v_new := replace(v_new, '{{' || v_prefix || '.number}}', v_l.n::text);
        v_new := replace(v_new, '{{' || v_prefix || '.quantity}}',
          COALESCE(public._fmt_qty_sv(v_l.q), CASE WHEN p_sv THEN '[ANTAL]' ELSE '[QUANTITY]' END));
        v_new := replace(v_new, '{{' || v_prefix || '.one_time_fee}}',
          CASE WHEN v_l.c IS NULL THEN v_amount
               WHEN v_l.c IN ('month', 'year') THEN '–'
               ELSE COALESCE(public._fmt_amount_sv(v_l.cents), v_amount) END);
        v_new := replace(v_new, '{{' || v_prefix || '.recurring_fee}}',
          CASE WHEN v_l.c IS NULL THEN v_amount
               WHEN v_l.c = 'month' THEN COALESCE(public._fmt_amount_sv(v_l.cents) || CASE WHEN p_sv THEN ' per månad' ELSE ' per month' END, v_amount)
               WHEN v_l.c = 'year' THEN COALESCE(public._fmt_amount_sv(v_l.cents) || CASE WHEN p_sv THEN ' per år' ELSE ' per year' END, v_amount)
               ELSE '–' END);
        -- The name last: it is free text, and nothing in it is a token. A "|" would end the cell.
        v_new := replace(v_new, '{{' || v_prefix || '.name}}',
          COALESCE(replace(NULLIF(v_l.name, ''), '|', '\|'), CASE WHEN p_sv THEN '[TJÄNST]' ELSE '[SERVICE]' END));
      END LOOP;
      v_out := v_out || v_new;
    END LOOP;
  END LOOP;
  RETURN array_to_string(v_out, E'\n');
END;
$$;
REVOKE ALL ON FUNCTION public._expand_contract_lines(text, jsonb, boolean) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public._expand_contract_lines(text, jsonb, boolean) TO service_role;

-- ── 3. The renderer ─────────────────────────────────────────────────────────
-- The body of 20261217180000; each line carries its product's name, and a
-- template with sections is expanded even when it has no row.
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

  v_body := p_body;
  v_body := replace(v_body, '{{counterparty.name}}', COALESCE(p_counterparty_name, ''));
  v_body := replace(v_body, '{{counterparty.email}}', COALESCE(p_counterparty_email, ''));
  v_body := replace(v_body, '{{today}}', to_char(public.platform_today(), 'YYYY-MM-DD'));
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
    SELECT jsonb_agg(jsonb_build_object('name', l.name, 'q', l.quantity, 'cents', l.amount_cents, 'c', l.cadence,
                              'p', (SELECT p.name FROM public.products p WHERE p.id = l.product_id)) ORDER BY l.n)
      INTO v_lines
      FROM (SELECT * FROM public._quote_agreed_lines(v_quote_id) WHERE v_quote_id IS NOT NULL
            UNION ALL
            SELECT * FROM public._lines_agreed(p_ctx->'lines') WHERE v_quote_id IS NULL) l;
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

-- ── 4. Born with its products' documents ────────────────────────────────────
-- The body of 20261215160000, and after the template's own documents those
-- that belong to the agreed products: in the agreement's language where the
-- product has one, else what it has. Each once, in the order of the lines.
CREATE OR REPLACE FUNCTION public.contract_brings_its_documents()
RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $$
DECLARE
  v_tpl public.contract_templates%ROWTYPE;
BEGIN
  SELECT * INTO v_tpl FROM public.contract_templates WHERE id = NEW.template_id;
  IF v_tpl.id IS NULL THEN RETURN NULL; END IF;

  INSERT INTO public.contract_documents
    (contract_id, kind, label, body_markdown, sort_order, template_id, uploaded_by, version)
  SELECT NEW.id, 'document', t.name, public._render_appendix_body(t.body_markdown, NEW.id),
         u.n, t.id, auth.uid(), 1
    FROM unnest(v_tpl.attached_template_ids) WITH ORDINALITY AS u(id, n)
    JOIN public.contract_templates t ON t.id = u.id;

  INSERT INTO public.contract_documents
    (contract_id, kind, label, body_markdown, sort_order, template_id, uploaded_by, version)
  SELECT NEW.id, 'document', k.name, public._render_appendix_body(k.body_markdown, NEW.id),
         cardinality(v_tpl.attached_template_ids) + row_number() OVER (ORDER BY k.first_line, k.name), k.id, auth.uid(), 1
    FROM (
      SELECT t.id, t.name, t.body_markdown, min(c.first_line) AS first_line
        FROM (SELECT l.product_id, min(l.n) AS first_line
                FROM public._contract_agreed_lines(NEW.id) l WHERE l.product_id IS NOT NULL
               GROUP BY l.product_id) c
        JOIN public.contract_templates t
          ON c.product_id = ANY(t.product_ids) AND t.is_active AND t.id <> v_tpl.id
         AND NOT t.id = ANY(v_tpl.attached_template_ids)
       WHERE t.language = v_tpl.language
          OR NOT EXISTS (SELECT 1 FROM public.contract_templates o
                          WHERE c.product_id = ANY(o.product_ids) AND o.is_active AND o.id <> v_tpl.id
                            AND o.language = v_tpl.language)
       GROUP BY t.id, t.name, t.body_markdown
    ) k;
  RETURN NULL;
END;
$$;
REVOKE ALL ON FUNCTION public.contract_brings_its_documents() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS contract_brings_its_documents_trg ON public.contracts;
CREATE TRIGGER contract_brings_its_documents_trg
  AFTER INSERT ON public.contracts
  FOR EACH ROW WHEN (NEW.template_id IS NOT NULL AND NEW.status = 'draft')
  EXECUTE FUNCTION public.contract_brings_its_documents();

-- ── 5. The template skill: products, and what its sections ask for ─────────
-- The body of 20261215190000 with p_products. An unknown action is the caller's
-- mistake (INVALID_INPUT), not a broken skill.
DROP FUNCTION IF EXISTS public.manage_contract_template(text, text, text, text, text, text, text, text, text, integer, bigint, boolean, boolean, boolean, text[]);

CREATE OR REPLACE FUNCTION public._contract_template_products(p_ids uuid[])
RETURNS jsonb
LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public'
AS $$
  SELECT COALESCE(jsonb_agg(jsonb_build_object('id', p.id, 'name', p.name) ORDER BY u.n), '[]'::jsonb)
    FROM unnest(COALESCE(p_ids, '{}')) WITH ORDINALITY AS u(id, n) JOIN public.products p ON p.id = u.id;
$$;
REVOKE ALL ON FUNCTION public._contract_template_products(uuid[]) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public._contract_template_products(uuid[]) TO service_role;

CREATE OR REPLACE FUNCTION public.manage_contract_template(
  p_action text,
  p_template text DEFAULT NULL,
  p_name text DEFAULT NULL,
  p_description text DEFAULT NULL,
  p_contract_type text DEFAULT NULL,
  p_language text DEFAULT NULL,
  p_body_markdown text DEFAULT NULL,
  p_currency text DEFAULT NULL,
  p_renewal_type text DEFAULT NULL,
  p_renewal_notice_days integer DEFAULT NULL,
  p_value_cents bigint DEFAULT NULL,
  p_is_default boolean DEFAULT NULL,
  p_is_active boolean DEFAULT NULL,
  p_is_public boolean DEFAULT NULL,
  p_attached_templates text[] DEFAULT NULL,
  p_products text[] DEFAULT NULL
) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
DECLARE
  v_row public.contract_templates%ROWTYPE;
  v_type public.contract_type;
  v_renewal public.renewal_type;
  v_valid_types text;
  v_open text[];
  v_attached uuid[];
  v_products uuid[];
  v_ref text;
  v_ref_id uuid;
BEGIN
  -- The MCP gateway runs RPC skills with the service key, so auth.uid() is NULL
  -- inside this function — without the service_role escape an operator only
  -- ever sees "Only admins…".
  IF NOT (auth.role() = 'service_role' OR has_role(auth.uid(), 'admin')) THEN
    RAISE EXCEPTION 'Only admins can manage contract templates';
  END IF;

  SELECT string_agg(enumlabel, ', ' ORDER BY enumsortorder) INTO v_valid_types
  FROM pg_enum e JOIN pg_type t ON t.oid = e.enumtypid WHERE t.typname = 'contract_type';

  -- ── Resolve an existing template: id, or name (exact then unique prefix) ──
  IF p_template IS NOT NULL AND trim(p_template) <> '' THEN
    SELECT * INTO v_row FROM public.contract_templates
    WHERE id = CASE WHEN p_template ~* '^[0-9a-f-]{36}$' THEN p_template::uuid END
    LIMIT 1;

    IF v_row.id IS NULL THEN
      SELECT * INTO v_row FROM public.contract_templates
      WHERE lower(name) = lower(trim(p_template)) LIMIT 1;
    END IF;

    IF v_row.id IS NULL THEN
      -- Unique prefix only. Ambiguity must be an error, never a silent pick —
      -- editing the wrong agreement body is not something a retry reveals.
      IF (SELECT count(*) FROM public.contract_templates
          WHERE lower(name) LIKE lower(trim(p_template)) || '%') = 1 THEN
        SELECT * INTO v_row FROM public.contract_templates
        WHERE lower(name) LIKE lower(trim(p_template)) || '%' LIMIT 1;
      ELSIF (SELECT count(*) FROM public.contract_templates
             WHERE lower(name) LIKE lower(trim(p_template)) || '%') > 1 THEN
        RETURN jsonb_build_object('error',
          'Several templates start with "' || p_template || '": ' ||
          (SELECT string_agg(name, ' | ' ORDER BY name) FROM public.contract_templates
           WHERE lower(name) LIKE lower(trim(p_template)) || '%') ||
          '. Pass the full name or the id.');
      END IF;
    END IF;
  END IF;

  -- ── Documents every agreement from this template brings, in order ────────
  IF p_attached_templates IS NOT NULL AND p_action IN ('create', 'update') THEN
    v_attached := '{}';
    FOREACH v_ref IN ARRAY p_attached_templates LOOP
      SELECT id INTO v_ref_id FROM public.contract_templates
       WHERE is_active AND (id::text = lower(trim(v_ref)) OR lower(name) = lower(trim(v_ref))) LIMIT 1;
      IF v_ref_id IS NULL THEN
        RETURN jsonb_build_object('success', false, 'code', 'INVALID_INPUT',
          'error', 'attached_templates: no active template is called "' || COALESCE(v_ref, '') || '".',
          'hint', 'Pass exact names or ids from list_contract_templates.');
      END IF;
      IF v_ref_id = v_row.id THEN
        RETURN jsonb_build_object('success', false, 'code', 'INVALID_INPUT',
          'error', 'A template cannot attach itself.');
      END IF;
      IF NOT v_ref_id = ANY(v_attached) THEN v_attached := v_attached || v_ref_id; END IF;
    END LOOP;
  END IF;

  -- ── The products a document belongs to: an agreement on one brings it ─────
  IF p_products IS NOT NULL AND p_action IN ('create', 'update') THEN
    v_products := '{}';
    FOREACH v_ref IN ARRAY p_products LOOP
      SELECT id INTO v_ref_id FROM public.products
       WHERE id::text = lower(trim(v_ref)) OR lower(btrim(name)) = lower(trim(v_ref))
       ORDER BY is_active DESC LIMIT 1;
      IF v_ref_id IS NULL THEN
        RETURN jsonb_build_object('success', false, 'code', 'INVALID_INPUT',
          'error', 'products: the shop has no product called "' || COALESCE(v_ref, '') || '".',
          'hint', 'Pass exact product names or ids from manage_product list.');
      END IF;
      IF NOT v_ref_id = ANY(v_products) THEN v_products := v_products || v_ref_id; END IF;
    END LOOP;
  END IF;

  -- ── get ──────────────────────────────────────────────────────────────────
  IF p_action = 'get' THEN
    IF v_row.id IS NULL THEN
      RETURN jsonb_build_object('error',
        'Template not found: ' || COALESCE(p_template, '(none passed)') ||
        '. Run list_contract_templates to see the names.');
    END IF;
    RETURN jsonb_build_object(
      'id', v_row.id, 'name', v_row.name, 'description', v_row.description,
      'contract_type', v_row.contract_type, 'language', v_row.language,
      'body_markdown', v_row.body_markdown, 'currency', v_row.default_currency,
      'renewal_type', v_row.default_renewal_type,
      'renewal_notice_days', v_row.default_renewal_notice_days,
      'value_cents', v_row.default_value_cents,
      'is_default', v_row.is_default, 'is_active', v_row.is_active,
      'is_public', v_row.is_public,
      'attached_templates', public._contract_attached_templates(v_row.attached_template_ids),
      'products', public._contract_template_products(v_row.product_ids),
      'unknown_products', public._contract_template_unknown_products(v_row.body_markdown));

  -- ── create ───────────────────────────────────────────────────────────────
  ELSIF p_action = 'create' THEN
    IF p_name IS NULL OR trim(p_name) = '' THEN
      RETURN jsonb_build_object('error', 'name is required for create');
    END IF;
    IF p_body_markdown IS NULL OR trim(p_body_markdown) = '' THEN
      RETURN jsonb_build_object('error',
        'body_markdown is required for create — a template with no body would produce blank agreements.');
    END IF;

    -- Idempotent for agents that retry: an existing name returns that row
    -- rather than a duplicate-key error they would read as "cannot create".
    SELECT * INTO v_row FROM public.contract_templates
    WHERE lower(name) = lower(trim(p_name)) LIMIT 1;
    IF v_row.id IS NOT NULL THEN
      RETURN jsonb_build_object('id', v_row.id, 'name', v_row.name,
        'already_existed', true,
        'hint', 'Use action=update to change the body of an existing template.');
    END IF;

    BEGIN
      v_type := COALESCE(NULLIF(trim(p_contract_type), ''), 'service')::public.contract_type;
    EXCEPTION WHEN others THEN
      RETURN jsonb_build_object('error',
        'Unknown contract_type "' || p_contract_type || '". Valid: ' || v_valid_types);
    END;
    BEGIN
      v_renewal := COALESCE(NULLIF(trim(p_renewal_type), ''), 'manual')::public.renewal_type;
    EXCEPTION WHEN others THEN
      RETURN jsonb_build_object('error',
        'Unknown renewal_type "' || p_renewal_type || '". Valid: none, auto, manual');
    END;

    -- Publishing is the customer reading it. A person in the admin is warned
    -- and decides; an agent does not put an undecided figure on the website.
    IF p_is_public THEN
      v_open := public._contract_template_open_brackets(p_body_markdown);
      IF cardinality(v_open) > 0 THEN
        RETURN jsonb_build_object('success', false, 'code', 'INVALID_INPUT',
          'error', 'Not published: the text still has undecided [brackets]: ' ||
                   array_to_string(v_open[1:8], ' ') ||
                   CASE WHEN cardinality(v_open) > 8 THEN ' … (' || cardinality(v_open) || ' in all)' ELSE '' END,
          'hint', 'Decide them in body_markdown first, or leave is_public out to save it unpublished.',
          'open_brackets', to_jsonb(v_open));
      END IF;
    END IF;

    INSERT INTO public.contract_templates
      (name, description, contract_type, language, body_markdown, default_currency,
       default_renewal_type, default_renewal_notice_days, default_value_cents,
       is_default, is_active, is_public, attached_template_ids, product_ids, created_by)
    VALUES (trim(p_name), NULLIF(trim(p_description), ''), v_type,
            COALESCE(NULLIF(trim(p_language), ''),
                     (SELECT NULLIF(lower(split_part(value->>'default', '-', 1)), '')
                        FROM public.site_settings WHERE key = 'site_languages'),
                     (SELECT NULLIF(lower(split_part(value->>'default_locale', '-', 1)), '')
                        FROM public.site_settings WHERE key = 'platform_locale'), 'en'), p_body_markdown,
            COALESCE(NULLIF(trim(p_currency), ''), public.business_currency()),
            v_renewal, COALESCE(p_renewal_notice_days, 90), p_value_cents,
            COALESCE(p_is_default, false), COALESCE(p_is_active, true),
            COALESCE(p_is_public, false), COALESCE(v_attached, '{}'), COALESCE(v_products, '{}'),
            COALESCE(auth.uid(),
                     (SELECT user_id FROM public.user_roles WHERE role = 'admin'
                      ORDER BY created_at LIMIT 1)))
    RETURNING * INTO v_row;

    RETURN jsonb_build_object('id', v_row.id, 'name', v_row.name,
      'contract_type', v_row.contract_type, 'language', v_row.language,
      'body_length', length(v_row.body_markdown),
      'unrendered_tokens', public._contract_template_unrendered_tokens(v_row.body_markdown),
      'is_public', v_row.is_public,
      'attached_templates', public._contract_attached_templates(v_row.attached_template_ids),
      'products', public._contract_template_products(v_row.product_ids),
      'unknown_products', public._contract_template_unknown_products(v_row.body_markdown),
      'already_existed', false);

  -- ── update ───────────────────────────────────────────────────────────────
  ELSIF p_action = 'update' THEN
    IF v_row.id IS NULL THEN
      RETURN jsonb_build_object('error',
        'Template not found: ' || COALESCE(p_template, '(none passed)') ||
        '. Pass template = the exact name or id.');
    END IF;
    IF p_body_markdown IS NOT NULL AND trim(p_body_markdown) = '' THEN
      RETURN jsonb_build_object('error',
        'Refusing to blank body_markdown. Omit the field to leave it unchanged.');
    END IF;

    IF p_contract_type IS NOT NULL AND trim(p_contract_type) <> '' THEN
      BEGIN
        v_type := trim(p_contract_type)::public.contract_type;
      EXCEPTION WHEN others THEN
        RETURN jsonb_build_object('error',
          'Unknown contract_type "' || p_contract_type || '". Valid: ' || v_valid_types);
      END;
    ELSE
      v_type := v_row.contract_type;
    END IF;

    IF p_renewal_type IS NOT NULL AND trim(p_renewal_type) <> '' THEN
      BEGIN
        v_renewal := trim(p_renewal_type)::public.renewal_type;
      EXCEPTION WHEN others THEN
        RETURN jsonb_build_object('error',
          'Unknown renewal_type "' || p_renewal_type || '". Valid: none, auto, manual');
      END;
    ELSE
      v_renewal := v_row.default_renewal_type;
    END IF;

    -- Publishing is the customer reading it. A person in the admin is warned
    -- and decides; an agent does not put an undecided figure on the website.
    IF COALESCE(p_is_public, v_row.is_public)
       AND (NOT v_row.is_public OR p_body_markdown IS NOT NULL) THEN
      v_open := public._contract_template_open_brackets(COALESCE(p_body_markdown, v_row.body_markdown));
      IF cardinality(v_open) > 0 THEN
        RETURN jsonb_build_object('success', false, 'code', 'INVALID_INPUT',
          'error', 'Not published: the text still has undecided [brackets]: ' ||
                   array_to_string(v_open[1:8], ' ') ||
                   CASE WHEN cardinality(v_open) > 8 THEN ' … (' || cardinality(v_open) || ' in all)' ELSE '' END,
          'hint', 'Decide them in body_markdown first, or leave is_public out to save it unpublished.',
          'open_brackets', to_jsonb(v_open));
      END IF;
    END IF;

    UPDATE public.contract_templates SET
      name = COALESCE(NULLIF(trim(p_name), ''), name),
      description = COALESCE(NULLIF(trim(p_description), ''), description),
      contract_type = v_type,
      language = COALESCE(NULLIF(trim(p_language), ''), language),
      body_markdown = COALESCE(p_body_markdown, body_markdown),
      default_currency = COALESCE(NULLIF(trim(p_currency), ''), default_currency),
      default_renewal_type = v_renewal,
      default_renewal_notice_days = COALESCE(p_renewal_notice_days, default_renewal_notice_days),
      default_value_cents = COALESCE(p_value_cents, default_value_cents),
      is_default = COALESCE(p_is_default, is_default),
      is_active = COALESCE(p_is_active, is_active),
      is_public = COALESCE(p_is_public, is_public),
      attached_template_ids = COALESCE(v_attached, attached_template_ids),
      product_ids = COALESCE(v_products, product_ids),
      updated_at = now()
    WHERE id = v_row.id
    RETURNING * INTO v_row;

    -- Read the row back. A status that describes the intention rather than the
    -- stored row is how a silent no-op passes for a successful write.
    RETURN jsonb_build_object('id', v_row.id, 'name', v_row.name,
      'contract_type', v_row.contract_type, 'language', v_row.language,
      'body_length', length(v_row.body_markdown),
      'is_active', v_row.is_active, 'is_public', v_row.is_public,
      'attached_templates', public._contract_attached_templates(v_row.attached_template_ids),
      'products', public._contract_template_products(v_row.product_ids),
      'unrendered_tokens', public._contract_template_unrendered_tokens(v_row.body_markdown),
      'unknown_products', public._contract_template_unknown_products(v_row.body_markdown), 'updated', true);

  -- ── archive ──────────────────────────────────────────────────────────────
  -- Deactivate, never DELETE: contracts already created from a template keep
  -- their own rendered body, but the template row is the provenance of every
  -- agreement signed from it.
  ELSIF p_action IN ('archive', 'delete') THEN
    IF v_row.id IS NULL THEN
      RETURN jsonb_build_object('error',
        'Template not found: ' || COALESCE(p_template, '(none passed)'));
    END IF;
    UPDATE public.contract_templates SET is_active = false, updated_at = now()
    WHERE id = v_row.id RETURNING * INTO v_row;
    RETURN jsonb_build_object('id', v_row.id, 'name', v_row.name,
      'is_active', v_row.is_active, 'archived', true,
      'note', 'Templates are archived, not deleted — they are the provenance of every contract signed from them. Set is_active = true to restore.');

  ELSE
    RETURN jsonb_build_object('success', false, 'code', 'INVALID_INPUT', 'error',
      'Unknown action "' || COALESCE(p_action, '(null)') || '". Use get, create, update or archive.',
      'hint', 'list_contract_templates lists the templates.');
  END IF;
END;
$$;
REVOKE ALL ON FUNCTION public.manage_contract_template(text, text, text, text, text, text, text, text, text, integer, bigint, boolean, boolean, boolean, text[], text[]) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.manage_contract_template(text, text, text, text, text, text, text, text, text, integer, bigint, boolean, boolean, boolean, text[], text[]) TO authenticated, service_role;

NOTIFY pgrst, 'reload schema';
