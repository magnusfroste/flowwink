-- Uppgifter på ett befintligt utkast (2026-12-26).
--
-- What the order knows per line (`contracts.line_facts`, 20261225120000) was
-- taken only when the draft was made: the text is written then and kept, so a
-- hand-over point decided a day later reached neither the Order nor the
-- service. `set_contract_line_facts(contract, {"<line>": {key: value}})` now
-- changes them on a DRAFT — merged, checked by the one value rule, an empty
-- value clears — and writes the texts again: the agreement's and each attached
-- document's, from the template text as it stood when the draft was made
-- (contract_template_versions), so a template edited since changes nothing.
-- A text a person has edited since is never written over: it is rendered with
-- the facts it had, and only a text that comes out exactly as it stands is
-- rewritten. The answer names what was rewritten and what was left as written,
-- with the values a person writes into it. Idempotent.
-- ============================================================================

-- ── 1. The renderer may be told which day it writes ────────────────────────
-- {{today}} is the draft's day when the draft is written again: the writer
-- states it for the length of its transaction (app.contract_today), as a deal
-- mover states its reason. The body of 20261225120000 otherwise.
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

  v_body := p_body;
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

-- ── 2. What a contract's texts are rendered with ───────────────────────────
-- The agreement's own facts, as the appendices read them, on the day it was
-- drafted, with the given line facts.
CREATE OR REPLACE FUNCTION public._contract_render_ctx(p_contract_id uuid, p_line_facts jsonb)
RETURNS jsonb
LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public'
AS $$
  SELECT jsonb_build_object(
           'counterparty_name', c.counterparty_name, 'counterparty_email', c.counterparty_email,
           'start_date', c.start_date, 'end_date', c.end_date, 'value_cents', c.value_cents,
           'currency', c.currency, 'title', c.title, 'contract_number', c.contract_number,
           'quote_id', c.quote_id, 'lines', c.line_items,
           'line_facts', COALESCE(p_line_facts, '{}'::jsonb),
           'org_number', co.org_number,
           'counterparty_address', NULLIF(trim(co.address), ''),
           'company_id', c.company_id, 'deal_id', c.deal_id, 'drafted_by', c.created_by,
           'billing_interval', CASE WHEN c.billing_amount_cents IS NOT NULL THEN c.billing_interval END,
           'billing_interval_count', CASE WHEN c.billing_amount_cents IS NOT NULL THEN c.billing_interval_count END,
           'language', (SELECT ct.language FROM public.contract_templates ct WHERE ct.id = c.template_id))
    FROM public.contracts c
    LEFT JOIN public.companies co ON co.id = c.company_id
   WHERE c.id = p_contract_id;
$$;
REVOKE ALL ON FUNCTION public._contract_render_ctx(uuid, jsonb) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public._contract_render_ctx(uuid, jsonb) TO service_role;

-- A template's text as it stood at a moment: its last version saved by then,
-- else its text now (a template from before versions were kept).
CREATE OR REPLACE FUNCTION public._template_text_at(p_template_id uuid, p_at timestamptz)
RETURNS text
LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public'
AS $$
  SELECT COALESCE(
    (SELECT v.body_markdown FROM public.contract_template_versions v
      WHERE v.template_id = p_template_id AND v.created_at <= p_at
      ORDER BY v.version_no DESC LIMIT 1),
    (SELECT t.body_markdown FROM public.contract_templates t WHERE t.id = p_template_id));
$$;
REVOKE ALL ON FUNCTION public._template_text_at(uuid, timestamptz) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public._template_text_at(uuid, timestamptz) TO service_role;

-- Who drafted it is kept on the row. create_contract_from_template rendered
-- the seller from the drafter (auth.uid()) but stored nobody, so the
-- appendices — and a draft written again — asked for a seller with no
-- drafter. The row fills an empty created_by from the session, whoever
-- inserts; a service-role insert leaves it empty, as before.
CREATE OR REPLACE FUNCTION public.contract_keeps_its_drafter()
RETURNS trigger
LANGUAGE plpgsql SET search_path TO 'public'
AS $$
BEGIN
  NEW.created_by := COALESCE(NEW.created_by, auth.uid());
  RETURN NEW;
END;
$$;
DROP TRIGGER IF EXISTS a_contract_keeps_its_drafter ON public.contracts;
CREATE TRIGGER a_contract_keeps_its_drafter
  BEFORE INSERT ON public.contracts
  FOR EACH ROW EXECUTE FUNCTION public.contract_keeps_its_drafter();

-- ── 3. The order's facts change on a draft ──────────────────────────────────
CREATE OR REPLACE FUNCTION public.set_contract_line_facts(p_contract_id uuid, p_line_facts jsonb)
RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $$
DECLARE
  c public.contracts%ROWTYPE;
  v_old jsonb;
  v_new jsonb;
  v_line_key text;
  v_given jsonb;
  v_facts jsonb;
  v_fields jsonb;
  v_product text;
  f jsonb;
  k text;
  v jsonb;
  v_text text;
  v_ctx_old jsonb;
  v_ctx_new jsonb;
  v_text_was text;
  v_rendered_old text;
  v_rendered_new text;
  v_rewritten jsonb := '[]'::jsonb;
  v_left jsonb := '[]'::jsonb;
  d record;
BEGIN
  IF NOT (auth.role() = 'service_role' OR public.can_access_module(auth.uid(), 'contracts')) THEN
    RAISE EXCEPTION 'Requires the contracts module — an admin can grant it under Users → Role Permissions' USING ERRCODE = '42501';
  END IF;
  IF p_line_facts IS NULL OR jsonb_typeof(p_line_facts) <> 'object' THEN
    RAISE EXCEPTION 'p_line_facts is {"<line number>": {field key: value}}, e.g. {"1": {"handover_point": "ODF 3"}}';
  END IF;
  SELECT * INTO c FROM public.contracts WHERE id = p_contract_id FOR UPDATE;
  IF c.id IS NULL THEN
    RETURN jsonb_build_object('found', false, 'error', format('No agreement with id %s', p_contract_id));
  END IF;
  IF c.status::text <> 'draft' THEN
    RAISE EXCEPTION 'Only a draft agreement changes: this one is %. What the customer was sent stays as it was sent; give the service its details with set_service_delivery_facts.', c.status;
  END IF;

  v_old := COALESCE(c.line_facts, '{}'::jsonb);
  v_new := v_old;
  FOR v_line_key, v_given IN SELECT * FROM jsonb_each(p_line_facts) LOOP
    SELECT p.name,
           COALESCE((SELECT jsonb_agg(e) FROM jsonb_array_elements(COALESCE(p.delivery_fields, '[]'::jsonb)) e
                      WHERE e->>'known_at' = 'order'), '[]'::jsonb)
      INTO v_product, v_fields
      FROM public._contract_agreed_lines(c.id) l
      LEFT JOIN public.products p ON p.id = l.product_id
     WHERE v_line_key ~ '^[0-9]+$' AND l.n = v_line_key::bigint;
    IF NOT FOUND THEN
      RAISE EXCEPTION 'p_line_facts is keyed by the agreed line''s number (1, 2 …); this agreement has no line "%" (contract_order_facts lists them)', v_line_key;
    END IF;
    IF jsonb_typeof(v_given) <> 'object' THEN
      RAISE EXCEPTION 'Line %: the facts are an object of field key → value', v_line_key;
    END IF;
    v_facts := COALESCE(v_new->v_line_key, '{}'::jsonb);
    FOR k, v IN SELECT * FROM jsonb_each(v_given) LOOP
      SELECT e INTO f FROM jsonb_array_elements(v_fields) e WHERE e->>'key' = k;
      IF f IS NULL THEN
        RAISE EXCEPTION 'Line % (%) has no field "%" known at the order. Its fields: %', v_line_key,
          COALESCE(v_product, 'no product'), k,
          COALESCE((SELECT string_agg(e->>'key', ', ') FROM jsonb_array_elements(v_fields) e), 'none');
      END IF;
      v_text := public._delivery_fact_checked(f, v);
      v_facts := CASE WHEN v_text IS NULL THEN v_facts - k ELSE v_facts || jsonb_build_object(k, v_text) END;
    END LOOP;
    v_new := CASE WHEN v_facts = '{}'::jsonb THEN v_new - v_line_key ELSE v_new || jsonb_build_object(v_line_key, v_facts) END;
  END LOOP;

  IF v_new = v_old THEN
    RETURN jsonb_build_object('contract_id', c.id, 'changed', false, 'line_facts', v_new,
      'order_facts', public.contract_order_facts(c.id));
  END IF;

  -- {{today}} is the day the draft was made, not the day it is written again.
  PERFORM set_config('app.contract_today',
    to_char((c.created_at AT TIME ZONE public.platform_timezone())::date, 'YYYY-MM-DD'), true);
  v_ctx_old := public._contract_render_ctx(c.id, v_old);
  v_ctx_new := public._contract_render_ctx(c.id, v_new);

  -- The agreement's own text.
  IF c.template_id IS NOT NULL THEN
    v_text_was := public._template_text_at(c.template_id, c.created_at);
    v_rendered_old := public._render_contract_tokens(v_text_was, v_ctx_old);
    IF v_rendered_old IS NOT DISTINCT FROM c.body_markdown THEN
      v_rendered_new := public._render_contract_tokens(v_text_was, v_ctx_new);
      IF v_rendered_new IS DISTINCT FROM c.body_markdown THEN
        UPDATE public.contracts SET body_markdown = v_rendered_new, body_updated_at = now() WHERE id = c.id;
        v_rewritten := v_rewritten || jsonb_build_array(jsonb_build_object('document', 'agreement', 'label', c.title));
      END IF;
    ELSE
      v_left := v_left || jsonb_build_array(jsonb_build_object('document', 'agreement', 'label', c.title));
    END IF;
  END IF;

  -- Each document that came from a template.
  FOR d IN SELECT cd.id, cd.label, cd.template_id, cd.body_markdown
             FROM public.contract_documents cd
            WHERE cd.contract_id = c.id AND cd.template_id IS NOT NULL AND cd.body_markdown IS NOT NULL
            ORDER BY cd.sort_order LOOP
    v_text_was := public._template_text_at(d.template_id, c.created_at);
    v_rendered_old := replace(public._render_contract_tokens(v_text_was, v_ctx_old),
                              '[HUVUDAVTALETS NUMMER]', COALESCE(c.contract_number, '[HUVUDAVTALETS NUMMER]'));
    IF v_rendered_old IS NOT DISTINCT FROM d.body_markdown THEN
      v_rendered_new := replace(public._render_contract_tokens(v_text_was, v_ctx_new),
                                '[HUVUDAVTALETS NUMMER]', COALESCE(c.contract_number, '[HUVUDAVTALETS NUMMER]'));
      IF v_rendered_new IS DISTINCT FROM d.body_markdown THEN
        UPDATE public.contract_documents SET body_markdown = v_rendered_new, version = version + 1 WHERE id = d.id;
        v_rewritten := v_rewritten || jsonb_build_array(jsonb_build_object('document', d.id, 'label', d.label));
      END IF;
    ELSE
      v_left := v_left || jsonb_build_array(jsonb_build_object('document', d.id, 'label', d.label));
    END IF;
  END LOOP;

  UPDATE public.contracts SET line_facts = v_new, updated_at = now() WHERE id = c.id;
  PERFORM set_config('app.contract_today', '', true);

  RETURN jsonb_build_object(
    'contract_id', c.id, 'changed', true, 'line_facts', v_new,
    'rewritten', v_rewritten,
    'left_as_written', v_left,
    'order_facts', public.contract_order_facts(c.id),
    'hint', CASE WHEN jsonb_array_length(v_left) > 0 THEN
      'The facts are kept, and the service will start with them. The texts under left_as_written were edited by a person after the draft was made, so they were not written again: write the values into them where they say [Label] (manage_contract update, body_markdown, or the appendix).' END);
END;
$$;
REVOKE ALL ON FUNCTION public.set_contract_line_facts(uuid, jsonb) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.set_contract_line_facts(uuid, jsonb) TO authenticated, service_role;

NOTIFY pgrst, 'reload schema';
