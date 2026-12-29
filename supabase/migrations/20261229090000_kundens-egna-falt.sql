-- The customer's own fields (2026-12-29).
--
-- A product says what each delivery of it holds (delivery_fields); the
-- customer had only what the companies table happens to have columns for. An
-- order names where the invoices go and whom to call about a fault or a
-- security incident, and a business in another trade asks other things of its
-- customer (a fiscal year, a VAT period, a licence number). So:
--
--   · The platform's fields, which most businesses ask (_platform_customer_fields):
--     invoice_address, invoice_reference, technical_contact, security_contact,
--     signatory — labelled in Swedish and English.
--   · The business's own, and its changes to the platform's, in
--     site_settings.customer_fields = {fields: [{key, label, type, options,
--     required}]} (checked by _normalize_customer_fields, on the row).
--   · customer_field_defs(lang) is the one list of both. Every field is a token,
--     {{counterparty.<key>}}, filled from the company: a required one left
--     empty prints [its label] and holds the send, an optional one "–".
--   · The values are the company's: companies.customer_facts, written through
--     set_customer_facts (merges, checks each value by type, refuses a key that
--     is no field).
--
-- No line names a trade or a product. Idempotent.

ALTER TABLE public.companies ADD COLUMN IF NOT EXISTS customer_facts jsonb NOT NULL DEFAULT '{}'::jsonb;
COMMENT ON COLUMN public.companies.customer_facts IS
  'The values of the customer fields ({key: value}), by customer_field_defs. Written through set_customer_facts; printed in agreements as {{counterparty.<key>}}.';

-- The fields the platform brings. Keys are English ids; labels the reader's.
CREATE OR REPLACE FUNCTION public._platform_customer_fields(p_lang text)
RETURNS jsonb
LANGUAGE sql IMMUTABLE
AS $$
  SELECT jsonb_agg(jsonb_build_object('key', k, 'label', CASE WHEN p_lang = 'sv' THEN sv ELSE en END,
                                      'type', 'text', 'required', false, 'standard', true) ORDER BY n)
    FROM (VALUES
      (1, 'invoice_address',   'Invoice address (email or e-invoice address)', 'Fakturaadress (e-post eller e-fakturaadress)'),
      (2, 'invoice_reference', 'Invoice reference',                            'Fakturareferens'),
      (3, 'technical_contact', 'Technical contact (name, email, telephone)',   'Teknisk kontakt (namn, e-post, telefon)'),
      (4, 'security_contact',  'Security contact (name, email, telephone)',    'Säkerhetskontakt (namn, e-post, telefon)'),
      (5, 'signatory',         'Authorised signatory',                         'Firmatecknare')
    ) AS f(n, k, en, sv);
$$;

-- Keys a customer field may not take: the tokens the company already fills.
CREATE OR REPLACE FUNCTION public._customer_field_reserved_keys()
RETURNS text[] LANGUAGE sql IMMUTABLE
AS $$ SELECT ARRAY['name','email','org_number','address','contact','phone']::text[] $$;

-- The business's list, checked. Same rules as a product's delivery fields.
CREATE OR REPLACE FUNCTION public._normalize_customer_fields(p_value jsonb)
RETURNS jsonb
LANGUAGE plpgsql IMMUTABLE SET search_path TO 'public'
AS $$
DECLARE
  f jsonb;
  v_out jsonb := '[]'::jsonb;
  v_keys text[] := '{}';
  v_key text;
  v_type text;
  v_std text[] := ARRAY['invoice_address','invoice_reference','technical_contact','security_contact','signatory'];
  v_fields jsonb := CASE WHEN jsonb_typeof(p_value) = 'array' THEN p_value ELSE p_value->'fields' END;
BEGIN
  IF v_fields IS NULL OR v_fields = 'null'::jsonb THEN RETURN jsonb_build_object('fields', '[]'::jsonb); END IF;
  IF jsonb_typeof(v_fields) <> 'array' THEN
    RAISE EXCEPTION 'customer_fields is {"fields": [{"key":"fiscal_year_end","label":"Fiscal year end","type":"date"}]}';
  END IF;
  FOR f IN SELECT * FROM jsonb_array_elements(v_fields) LOOP
    IF jsonb_typeof(f) <> 'object' THEN RAISE EXCEPTION 'Each customer field is an object with key and label'; END IF;
    v_key := COALESCE(NULLIF(btrim(f->>'key'), ''),
      btrim(regexp_replace(lower(translate(COALESCE(f->>'label', ''), 'åäöéü', 'aaoeu')), '[^a-z0-9]+', '_', 'g'), '_'));
    IF v_key !~ '^[a-z][a-z0-9_]{0,39}$' THEN
      RAISE EXCEPTION 'Customer field key "%" must start with a letter and hold only a-z, 0-9 and _ (at most 40)', v_key;
    END IF;
    IF v_key = ANY(public._customer_field_reserved_keys()) THEN
      RAISE EXCEPTION 'Customer field key "%" is the company''s own: {{counterparty.%}} is filled already', v_key, v_key;
    END IF;
    IF v_key = ANY(v_keys) THEN RAISE EXCEPTION 'Customer field key "%" is used twice', v_key; END IF;
    v_keys := v_keys || v_key;
    IF NULLIF(btrim(f->>'label'), '') IS NULL AND NOT v_key = ANY(v_std) THEN
      RAISE EXCEPTION 'Customer field "%" needs a label', v_key;
    END IF;
    v_type := COALESCE(NULLIF(lower(btrim(f->>'type')), ''), 'text');
    IF v_type NOT IN ('text','email','phone','date','number','choice') THEN
      RAISE EXCEPTION 'Customer field "%": type is text, email, phone, date, number or choice — not %', v_key, v_type;
    END IF;
    IF v_type = 'choice' AND (jsonb_typeof(f->'options') IS DISTINCT FROM 'array' OR jsonb_array_length(f->'options') = 0) THEN
      RAISE EXCEPTION 'Customer field "%" is a choice and needs options, e.g. ["Monthly","Quarterly"]', v_key;
    END IF;
    v_out := v_out || jsonb_build_array(jsonb_strip_nulls(jsonb_build_object(
      'key', v_key,
      'label', NULLIF(btrim(f->>'label'), ''),
      'type', v_type,
      'options', CASE WHEN v_type = 'choice' THEN f->'options' END,
      'required', COALESCE((f->>'required')::boolean, false))));
  END LOOP;
  RETURN jsonb_build_object('fields', v_out);
END;
$$;

CREATE OR REPLACE FUNCTION public.site_settings_customer_fields_are_checked()
RETURNS trigger LANGUAGE plpgsql SET search_path TO 'public'
AS $$
BEGIN
  IF NEW.key = 'customer_fields' THEN
    NEW.value := public._normalize_customer_fields(NEW.value);
  END IF;
  RETURN NEW;
END;
$$;
DROP TRIGGER IF EXISTS site_settings_customer_fields_are_checked ON public.site_settings;
CREATE TRIGGER site_settings_customer_fields_are_checked
  BEFORE INSERT OR UPDATE OF value ON public.site_settings
  FOR EACH ROW WHEN (NEW.key = 'customer_fields')
  EXECUTE FUNCTION public.site_settings_customer_fields_are_checked();

-- The one list: the platform's fields, the business's changes to them, then its own.
CREATE OR REPLACE FUNCTION public._customer_field_defs(p_lang text)
RETURNS jsonb
LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public'
AS $$
  WITH own AS (
    SELECT e AS f, n FROM public.site_settings s,
      jsonb_array_elements(COALESCE(s.value->'fields', '[]'::jsonb)) WITH ORDINALITY AS x(e, n)
     WHERE s.key = 'customer_fields'
  ), std AS (
    SELECT e AS f, n FROM jsonb_array_elements(public._platform_customer_fields(p_lang)) WITH ORDINALITY AS x(e, n)
  )
  SELECT COALESCE(jsonb_agg(f ORDER BY grp, n), '[]'::jsonb) FROM (
    SELECT 0 AS grp, std.n, std.f || COALESCE(jsonb_strip_nulls(own.f), '{}'::jsonb) || '{"standard": true}'::jsonb AS f
      FROM std LEFT JOIN own ON own.f->>'key' = std.f->>'key'
    UNION ALL
    SELECT 1, own.n, own.f || '{"standard": false}'::jsonb
      FROM own WHERE NOT EXISTS (SELECT 1 FROM std WHERE std.f->>'key' = own.f->>'key')
  ) all_fields;
$$;
REVOKE ALL ON FUNCTION public._customer_field_defs(text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public._customer_field_defs(text) TO service_role;

CREATE OR REPLACE FUNCTION public._customer_field_keys()
RETURNS text[]
LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public'
AS $$
  SELECT COALESCE(array_agg(e->>'key'), '{}') FROM jsonb_array_elements(public._customer_field_defs('en')) e;
$$;
-- Keys only, read by the template check a staff session runs.
REVOKE ALL ON FUNCTION public._customer_field_keys() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public._customer_field_keys() TO authenticated, service_role;

-- For staff and agents: the fields, in a language (default the site's).
CREATE OR REPLACE FUNCTION public.customer_field_defs(p_lang text DEFAULT NULL)
RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO 'public'
AS $$
DECLARE v_lang text;
BEGIN
  IF NOT (auth.role() = 'service_role' OR public.is_staff(auth.uid())) THEN
    RAISE EXCEPTION 'Only staff read the customer fields';
  END IF;
  v_lang := lower(split_part(COALESCE(NULLIF(btrim(p_lang), ''),
    (SELECT value->>'default' FROM public.site_settings WHERE key = 'site_languages'), 'en'), '-', 1));
  RETURN public._customer_field_defs(CASE WHEN v_lang = 'sv' THEN 'sv' ELSE 'en' END);
END;
$$;
REVOKE ALL ON FUNCTION public.customer_field_defs(text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.customer_field_defs(text) TO authenticated, service_role;

-- One value, checked against its field. Answers the text to store, or raises.
CREATE OR REPLACE FUNCTION public._customer_fact_checked(p_field jsonb, p_value text)
RETURNS text
LANGUAGE plpgsql IMMUTABLE SET search_path TO 'public'
AS $$
DECLARE v text := NULLIF(btrim(p_value), ''); v_type text := COALESCE(p_field->>'type', 'text');
BEGIN
  IF v IS NULL THEN RETURN NULL; END IF;
  IF v_type = 'email' AND v !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' THEN
    RAISE EXCEPTION '%: "%" is not an email address', p_field->>'label', v;
  ELSIF v_type = 'phone' AND v !~ '^\+?[0-9][0-9 ()-]{4,}$' THEN
    RAISE EXCEPTION '%: "%" is not a telephone number', p_field->>'label', v;
  ELSIF v_type = 'number' AND v !~ '^-?[0-9]+([.,][0-9]+)?$' THEN
    RAISE EXCEPTION '%: "%" is not a number', p_field->>'label', v;
  ELSIF v_type = 'date' THEN
    BEGIN v := (v::date)::text;
    EXCEPTION WHEN others THEN RAISE EXCEPTION '%: "%" is not a date (YYYY-MM-DD)', p_field->>'label', v; END;
  ELSIF v_type = 'choice' AND NOT (p_field->'options') ? v THEN
    RAISE EXCEPTION '%: "%" is not one of %', p_field->>'label', v, p_field->'options';
  END IF;
  RETURN v;
END;
$$;

-- Writes a company's values: merges, an empty value removes the field's.
CREATE OR REPLACE FUNCTION public.set_customer_facts(p_company_id uuid, p_values jsonb)
RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $$
DECLARE
  v_defs jsonb := public._customer_field_defs('en');
  v_facts jsonb;
  v_def jsonb;
  k text;
  v_text text;
BEGIN
  IF NOT (auth.role() = 'service_role' OR public.can_access_module(auth.uid(), 'companies')) THEN
    RAISE EXCEPTION 'Only staff with Companies write a customer''s fields';
  END IF;
  IF p_values IS NULL OR jsonb_typeof(p_values) <> 'object' THEN
    RAISE EXCEPTION 'p_values is {"<field key>": "<value>"}';
  END IF;
  SELECT customer_facts INTO v_facts FROM public.companies WHERE id = p_company_id FOR UPDATE;
  IF NOT FOUND THEN RETURN jsonb_build_object('found', false, 'error', format('No company with id %s', p_company_id)); END IF;
  FOR k IN SELECT jsonb_object_keys(p_values) LOOP
    SELECT e INTO v_def FROM jsonb_array_elements(v_defs) e WHERE e->>'key' = k;
    IF v_def IS NULL THEN
      RAISE EXCEPTION 'No customer field "%". The fields: %', k,
        (SELECT string_agg(e->>'key', ', ') FROM jsonb_array_elements(v_defs) e);
    END IF;
    v_text := public._customer_fact_checked(v_def, CASE WHEN jsonb_typeof(p_values->k) = 'null' THEN NULL ELSE p_values->>k END);
    v_facts := CASE WHEN v_text IS NULL THEN v_facts - k ELSE v_facts || jsonb_build_object(k, v_text) END;
  END LOOP;
  UPDATE public.companies SET customer_facts = v_facts, updated_at = now() WHERE id = p_company_id;
  RETURN jsonb_build_object('company_id', p_company_id, 'customer_facts', v_facts);
END;
$$;
REVOKE ALL ON FUNCTION public.set_customer_facts(uuid, jsonb) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.set_customer_facts(uuid, jsonb) TO authenticated, service_role;

-- ── The renderer: the body of 20261227090000 with the customer's fields ─────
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
  v_cfacts jsonb;
  v_cf jsonb;
  v_cf_token text;
  v_cf_value text;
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

  -- The customer's own fields: the platform's and the ones this business
  -- added (customer_field_defs), each a token {{counterparty.<key>}}. The
  -- value is the company's; a required one left empty is its [label], which
  -- holds the send, an optional one a dash.
  IF position('{{counterparty.' in v_body) > 0 THEN
    SELECT COALESCE(c.customer_facts, '{}'::jsonb) INTO v_cfacts
      FROM public.companies c WHERE c.id = NULLIF(p_ctx->>'company_id', '')::uuid;
    v_cfacts := COALESCE(v_cfacts, '{}'::jsonb);
    FOR v_cf IN SELECT * FROM jsonb_array_elements(public._customer_field_defs(CASE WHEN v_sv THEN 'sv' ELSE 'en' END)) LOOP
      v_cf_token := '{{counterparty.' || (v_cf->>'key') || '}}';
      CONTINUE WHEN position(v_cf_token in v_body) = 0;
      v_cf_value := NULLIF(btrim(v_cfacts->>(v_cf->>'key')), '');
      v_body := replace(v_body, v_cf_token, COALESCE(v_cf_value,
        CASE WHEN (v_cf->>'required')::boolean THEN '[' || (v_cf->>'label') || ']' ELSE '–' END));
    END LOOP;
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
    -- The customer's own field: {{counterparty.<key>}} for a key customer_field_defs carries.
    AND NOT (t[1] ~ '^counterparty\.[a-z][a-z0-9_]*$'
             AND regexp_replace(t[1], '^counterparty\.', '') = ANY(public._customer_field_keys()))
    AND NOT (t[1] ~ '^(line|service)\.[a-z][a-z0-9_]*$'
             AND regexp_replace(t[1], '^(line|service)\.', '') = ANY(public._delivery_field_keys()));
$$;


-- Proof, on rows of its own, rolled back. The business's own list is replaced
-- inside the block only.
DO $proof$
DECLARE v_co uuid; v_out text;
BEGIN
  BEGIN
    IF public._normalize_customer_fields('[{"label":"Räkenskapsår slut","type":"date","required":true}]')
         <> '{"fields":[{"key":"rakenskapsar_slut","label":"Räkenskapsår slut","type":"date","required":true}]}'::jsonb THEN
      RAISE EXCEPTION 'customer fields proof: the list is not normalized';
    END IF;
    BEGIN
      PERFORM public._normalize_customer_fields('[{"key":"phone","label":"Phone"}]');
      RAISE EXCEPTION 'customer fields proof: a reserved key was taken';
    EXCEPTION WHEN raise_exception THEN
      IF SQLERRM LIKE 'customer fields proof%' THEN RAISE; END IF;
    END;
    DELETE FROM public.site_settings WHERE key = 'customer_fields';
    INSERT INTO public.site_settings (key, value) VALUES ('customer_fields',
      '{"fields":[{"key":"security_contact","required":true},{"label":"VAT period","type":"choice","options":["Monthly","Quarterly"]}]}');
    IF public._customer_fact_checked('{"label":"VAT period","type":"choice","options":["Monthly","Quarterly"]}', 'Quarterly') <> 'Quarterly' THEN
      RAISE EXCEPTION 'customer fields proof: a choice is refused';
    END IF;
    INSERT INTO public.companies (name, customer_facts)
      VALUES ('Customer fields proof', '{"invoice_address":"ap@example.com","vat_period":"Quarterly"}') RETURNING id INTO v_co;
    v_out := public._render_contract_tokens(
      E'{{counterparty.invoice_address}}|{{counterparty.technical_contact}}|{{counterparty.security_contact}}|{{counterparty.vat_period}}',
      jsonb_build_object('company_id', v_co, 'language', 'sv'));
    IF v_out <> 'ap@example.com|–|[Säkerhetskontakt (namn, e-post, telefon)]|Quarterly' THEN
      RAISE EXCEPTION 'customer fields proof: %', v_out;
    END IF;
    IF jsonb_array_length(public._contract_template_unrendered_tokens('{{counterparty.vat_period}} {{counterparty.signatory}}')) <> 0
       OR jsonb_array_length(public._contract_template_unrendered_tokens('{{counterparty.no_such_field}}')) <> 1 THEN
      RAISE EXCEPTION 'customer fields proof: the template check does not know the fields';
    END IF;
    RAISE EXCEPTION 'customer_fields_proof_ok';
  EXCEPTION WHEN raise_exception THEN
    IF SQLERRM <> 'customer_fields_proof_ok' THEN RAISE; END IF;
  END;
END
$proof$;

NOTIFY pgrst, 'reload schema';
