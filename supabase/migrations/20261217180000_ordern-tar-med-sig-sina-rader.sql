-- ============================================================================
-- The order takes what the sale already knows (2026-12-17).
--
-- Found by the owner, drafting the first real order from an accepted quote: the
-- parties were filled in and everything else was a [bracket] for the seller to
-- type again — the service, the fees, the term, how often it is invoiced, who to
-- call. All of it was on the deal and the quote. {{quote.lines}} writes ONE table
-- of its own; an order lists the same services in several (what, when, the fee,
-- the service level), each with columns of the business's own.
--
--   * A text line that carries {{line.*}} is written once per agreed line, one
--     that carries {{service.*}} once per recurring line (every line when nothing
--     recurs). The template keeps its own tables and its own columns, and what a
--     person must decide stays a [bracket] on every row.
--   * {{term}}, {{billing_interval}}, {{counterparty.phone}}, {{supplier.contact}}
--     and {{supplier.contact_email}} (the seller who holds the deal).
--   * An agreement drafted from a quote without an end date runs the quote's term.
--   * An appendix speaks its agreement's language again (lost 2026-12-17).
--
-- Unknown stays a visible [bracket], which stops the send. Idempotent.
-- ============================================================================

-- ── 1. A token the renderer fills must be authorable ────────────────────────
CREATE OR REPLACE FUNCTION public._contract_template_unrendered_tokens(p_body text)
RETURNS jsonb
LANGUAGE sql STABLE
AS $$
  SELECT COALESCE(jsonb_agg(DISTINCT t[1]), '[]'::jsonb)
  FROM regexp_matches(p_body, '\{\{([^}]+)\}\}', 'g') AS t
  WHERE t[1] NOT IN ('counterparty.name','counterparty.email','today',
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

-- ── 2. What the sale knows ──────────────────────────────────────────────────
-- The customer's number: the person the agreement goes to, the quote's contact,
-- else the company's own.
CREATE OR REPLACE FUNCTION public._contract_contact_phone(p_email text, p_quote_id uuid, p_company_id uuid)
RETURNS text
LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public'
AS $$
  SELECT c.phone FROM (
    SELECT 1 AS pri, trim(l.phone) AS phone, l.updated_at AS at FROM public.leads l
     WHERE NULLIF(trim(p_email), '') IS NOT NULL AND lower(l.email) = lower(trim(p_email))
    UNION ALL
    SELECT 2, trim(l.phone), l.updated_at FROM public.quotes q
      LEFT JOIN public.deals d ON d.id = q.deal_id
      JOIN public.leads l ON l.id = COALESCE(q.lead_id, d.lead_id)
     WHERE q.id = p_quote_id
    UNION ALL
    SELECT 3, trim(co.phone), co.updated_at FROM public.companies co WHERE co.id = p_company_id
  ) c
  WHERE NULLIF(c.phone, '') IS NOT NULL
  ORDER BY c.pri, c.at DESC
  LIMIT 1;
$$;
REVOKE ALL ON FUNCTION public._contract_contact_phone(text, uuid, uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public._contract_contact_phone(text, uuid, uuid) TO service_role;

-- The seller: who holds the deal, else the quote, else who drafts the agreement.
CREATE OR REPLACE FUNCTION public._contract_seller(p_quote_id uuid, p_deal_id uuid, p_drafted_by uuid)
RETURNS TABLE (name text, email text)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public'
AS $$
  SELECT trim(p.full_name), NULLIF(trim(p.email), '')
    FROM (
      SELECT 1 AS pri, d.owner_id AS who FROM public.deals d
       WHERE d.id = COALESCE(p_deal_id, (SELECT q.deal_id FROM public.quotes q WHERE q.id = p_quote_id))
      UNION ALL SELECT 2, q.owner_id FROM public.quotes q WHERE q.id = p_quote_id
      UNION ALL SELECT 3, q.created_by FROM public.quotes q WHERE q.id = p_quote_id
      UNION ALL SELECT 4, p_drafted_by
    ) s
    JOIN public.profiles p ON p.id = s.who
   WHERE NULLIF(trim(p.full_name), '') IS NOT NULL
   ORDER BY s.pri
   LIMIT 1;
$$;
REVOKE ALL ON FUNCTION public._contract_seller(uuid, uuid, uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public._contract_seller(uuid, uuid, uuid) TO service_role;

-- "36 månader" when the dates are whole months apart, counted either way (to the
-- same day, or to the day before); else the last day. No end: not known.
CREATE OR REPLACE FUNCTION public._contract_term_text(p_start date, p_end date, p_sv boolean)
RETURNS text
LANGUAGE plpgsql STABLE SET search_path TO 'public'
AS $$
DECLARE
  v_months integer;
BEGIN
  IF p_start IS NULL OR p_end IS NULL OR p_end <= p_start THEN RETURN NULL; END IF;
  SELECT g INTO v_months
    FROM generate_series(1, 12 * (EXTRACT(year FROM p_end) - EXTRACT(year FROM p_start) + 1)::integer) g
   WHERE (p_start + make_interval(months => g))::date IN (p_end, p_end + 1)
   ORDER BY ((p_start + make_interval(months => g))::date = p_end) DESC
   LIMIT 1;
  IF v_months IS NULL THEN
    RETURN CASE WHEN p_sv THEN 'till och med ' ELSE 'until ' END || to_char(p_end, 'YYYY-MM-DD');
  END IF;
  RETURN v_months || CASE WHEN p_sv THEN CASE WHEN v_months = 1 THEN ' månad' ELSE ' månader' END
                          ELSE CASE WHEN v_months = 1 THEN ' month' ELSE ' months' END END;
END;
$$;
REVOKE ALL ON FUNCTION public._contract_term_text(date, date, boolean) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public._contract_term_text(date, date, boolean) TO service_role;

CREATE OR REPLACE FUNCTION public._contract_interval_text(p_interval text, p_count integer, p_sv boolean)
RETURNS text
LANGUAGE sql IMMUTABLE SET search_path TO 'public'
AS $$
  SELECT CASE
    WHEN p_interval IS NULL THEN NULL
    WHEN p_interval = 'once' THEN CASE WHEN p_sv THEN 'En gång' ELSE 'Once' END
    WHEN (p_interval = 'month' AND COALESCE(p_count, 1) = 3) OR (p_interval = 'quarter' AND COALESCE(p_count, 1) = 1)
      THEN CASE WHEN p_sv THEN 'Kvartalsvis' ELSE 'Quarterly' END
    WHEN (p_interval = 'month' AND COALESCE(p_count, 1) = 12) OR (p_interval = 'year' AND COALESCE(p_count, 1) = 1)
      THEN CASE WHEN p_sv THEN 'Årsvis' ELSE 'Yearly' END
    WHEN COALESCE(p_count, 1) = 1 AND p_interval = 'month' THEN CASE WHEN p_sv THEN 'Månadsvis' ELSE 'Monthly' END
    WHEN COALESCE(p_count, 1) = 1 AND p_interval = 'week' THEN CASE WHEN p_sv THEN 'Veckovis' ELSE 'Weekly' END
    WHEN p_interval = 'week' THEN CASE WHEN p_sv THEN 'Var ' || p_count || ':e vecka' ELSE 'Every ' || p_count || ' weeks' END
    WHEN p_interval = 'month' THEN CASE WHEN p_sv THEN 'Var ' || p_count || ':e månad' ELSE 'Every ' || p_count || ' months' END
    WHEN p_interval = 'quarter' THEN CASE WHEN p_sv THEN 'Var ' || p_count || ':e kvartal' ELSE 'Every ' || p_count || ' quarters' END
    WHEN p_interval = 'year' THEN CASE WHEN p_sv THEN 'Var ' || p_count || ':e år' ELSE 'Every ' || p_count || ' years' END
  END;
$$;
REVOKE ALL ON FUNCTION public._contract_interval_text(text, integer, boolean) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public._contract_interval_text(text, integer, boolean) TO service_role;

-- ── 3. One row per agreed line, in the template's own tables ────────────────
-- p_lines is [{name, q, cents, c}] in the agreed order. A line keeps its number in
-- every table, so "1" is the same service in all of them. Amounts are the line's,
-- before VAT and after its discount, and a recurring one says its period.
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
  v_any_recurring boolean := EXISTS (
    SELECT 1 FROM jsonb_array_elements(COALESCE(p_lines, '[]'::jsonb)) e WHERE e->>'c' IN ('month', 'year'));
  v_amount text := CASE WHEN p_sv THEN '[BELOPP]' ELSE '[AMOUNT]' END;
BEGIN
  IF p_body IS NULL THEN RETURN NULL; END IF;
  FOREACH v_row IN ARRAY string_to_array(p_body, E'\n') LOOP
    IF v_row NOT LIKE '%{{line.%' AND v_row NOT LIKE '%{{service.%' THEN
      v_out := v_out || v_row;
      CONTINUE;
    END IF;
    v_services := v_row LIKE '%{{service.%' AND v_any_recurring;
    FOR v_l IN
      SELECT e.n, e.li->>'name' AS name, (e.li->>'q')::numeric AS q, (e.li->>'cents')::bigint AS cents, e.li->>'c' AS c
        FROM jsonb_array_elements(COALESCE(p_lines, '[]'::jsonb)) WITH ORDINALITY AS e(li, n)
       WHERE NOT v_services OR e.li->>'c' IN ('month', 'year')
      UNION ALL
      -- Nothing agreed: the row stands once, and says what is missing.
      SELECT 1, NULL, NULL, NULL, NULL WHERE COALESCE(jsonb_array_length(p_lines), 0) = 0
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

-- ── 4. The renderer ─────────────────────────────────────────────────────────
-- The body of 20261217130000 with the facts above.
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

  IF v_body LIKE '%{{billing_interval}}%' OR v_body LIKE '%{{line.%' OR v_body LIKE '%{{service.%' THEN
    -- What was agreed: the quote's lines, else the agreement's own.
    SELECT jsonb_agg(jsonb_build_object('name', l.name, 'q', l.quantity, 'cents', l.amount_cents, 'c', l.cadence) ORDER BY l.n)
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

CREATE OR REPLACE FUNCTION public._render_appendix_body(p_body text, p_contract_id uuid)
RETURNS text
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO 'public'
AS $$
DECLARE
  v_ctx jsonb;
  v_number text;
BEGIN
  IF p_body IS NULL THEN RETURN NULL; END IF;
  SELECT jsonb_build_object(
           'counterparty_name', c.counterparty_name, 'counterparty_email', c.counterparty_email,
           'start_date', c.start_date, 'end_date', c.end_date, 'value_cents', c.value_cents,
           'currency', c.currency, 'title', c.title, 'contract_number', c.contract_number,
           'quote_id', c.quote_id, 'lines', c.line_items, 'org_number', co.org_number,
           'counterparty_address', NULLIF(trim(co.address), ''),
           'company_id', c.company_id, 'deal_id', c.deal_id, 'drafted_by', c.created_by,
           'billing_interval', CASE WHEN c.billing_amount_cents IS NOT NULL THEN c.billing_interval END,
           'billing_interval_count', CASE WHEN c.billing_amount_cents IS NOT NULL THEN c.billing_interval_count END,
           -- An appendix speaks its agreement's language. Written 2026-10-26, lost
           -- when this function was rewritten 2026-12-17: an English order carried
           -- Swedish words in its appendices.
           'language', (SELECT ct.language FROM public.contract_templates ct WHERE ct.id = c.template_id)),
         c.contract_number
    INTO v_ctx, v_number
    FROM public.contracts c
    LEFT JOIN public.companies co ON co.id = c.company_id
   WHERE c.id = p_contract_id;
  IF v_ctx IS NULL THEN
    RAISE EXCEPTION 'Contract not found: %', p_contract_id;
  END IF;
  -- An appendix names its parent; the parent's number is known by now.
  RETURN replace(public._render_contract_tokens(p_body, v_ctx),
                 '[HUVUDAVTALETS NUMMER]', COALESCE(v_number, '[HUVUDAVTALETS NUMMER]'));
END;
$$;
REVOKE ALL ON FUNCTION public._render_appendix_body(text, uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public._render_appendix_body(text, uuid) TO service_role;

-- ── 5. The draft ────────────────────────────────────────────────────────────
CREATE OR REPLACE FUNCTION public.create_contract_from_template(p_template_id uuid, p_counterparty_name text, p_counterparty_email text DEFAULT NULL::text, p_overrides jsonb DEFAULT '{}'::jsonb)
 RETURNS TABLE(contract_id uuid, title text, status contract_status)
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_tpl public.contract_templates%ROWTYPE;
  v_body text;
  v_new_id uuid;
  v_start date;
  v_end date;
  v_value bigint;
  v_currency text;
  v_title text;
  v_company_id uuid;
  v_quote_id uuid;
  v_deal_id uuid;
  v_deal_found boolean;
  v_deal_lines jsonb;
  v_deal_currency text;
  v_deal_value bigint;
  v_deal_term integer;
  v_deal_company uuid;
  v_lines jsonb;
  v_number text;
  v_org text;
  v_cp_addr text;
  v_given_org text := NULLIF(trim(p_overrides->>'org_number'), '');
  v_given_addr text := NULLIF(trim(p_overrides->>'counterparty_address'), '');
BEGIN
  IF NOT (auth.role() = 'service_role' OR public.can_access_module(auth.uid(), 'contracts')) THEN
    RAISE EXCEPTION 'create_contract_from_template: not allowed for this caller' USING ERRCODE = 'insufficient_privilege';
  END IF;
  SELECT * INTO v_tpl FROM public.contract_templates WHERE id = p_template_id;
  IF v_tpl.id IS NULL THEN
    RAISE EXCEPTION 'Template not found: %', p_template_id;
  END IF;

  v_start := COALESCE((p_overrides->>'start_date')::date, public.platform_today());
  v_end := NULLIF(p_overrides->>'end_date', '')::date;
  v_value := COALESCE((p_overrides->>'value_cents')::bigint, v_tpl.default_value_cents);
  v_currency := COALESCE(p_overrides->>'currency', v_tpl.default_currency);
  v_title := COALESCE(p_overrides->>'title', v_tpl.name || ' — ' || p_counterparty_name);

  v_quote_id := CASE WHEN (p_overrides->>'quote_id') ~* '^[0-9a-f-]{36}$'
                     THEN (p_overrides->>'quote_id')::uuid END;

  -- The deal: given, or the quote's. With no quote the agreement is drafted
  -- straight from the deal — its lines, currency, value and term, unless the
  -- caller said otherwise.
  v_deal_id := CASE WHEN (p_overrides->>'deal_id') ~* '^[0-9a-f-]{36}$'
                    THEN (p_overrides->>'deal_id')::uuid END;
  IF v_deal_id IS NULL AND v_quote_id IS NOT NULL THEN
    v_deal_id := (SELECT q.deal_id FROM public.quotes q WHERE q.id = v_quote_id);
  END IF;
  IF v_deal_id IS NOT NULL THEN
    SELECT true, d.line_items, NULLIF(upper(btrim(d.currency)), ''), d.value_cents, d.term_months, l.company_id
      INTO v_deal_found, v_deal_lines, v_deal_currency, v_deal_value, v_deal_term, v_deal_company
      FROM public.deals d LEFT JOIN public.leads l ON l.id = d.lead_id
     WHERE d.id = v_deal_id;
    IF v_deal_found IS NOT TRUE THEN
      RAISE EXCEPTION 'Deal not found: %', v_deal_id;
    END IF;
    IF v_quote_id IS NULL THEN
      v_lines := CASE WHEN jsonb_typeof(v_deal_lines) = 'array' AND jsonb_array_length(v_deal_lines) > 0 THEN v_deal_lines END;
      v_currency := COALESCE(p_overrides->>'currency', v_deal_currency, v_currency);
      v_value := COALESCE((p_overrides->>'value_cents')::bigint, NULLIF(v_deal_value, 0), v_value);
      v_end := COALESCE(v_end, CASE WHEN v_deal_term > 0 THEN (v_start + make_interval(months => v_deal_term))::date END);
    END IF;
  END IF;
  -- The quote says for how long: an agreement that is not told runs that term.
  IF v_end IS NULL AND v_quote_id IS NOT NULL THEN
    SELECT (v_start + make_interval(months => q.default_term_months))::date INTO v_end
      FROM public.quotes q WHERE q.id = v_quote_id AND q.default_term_months > 0;
  END IF;

  -- AGR-2026-00005 rendered "[KUNDENS ORGNR]" with the org number sitting in
  -- companies, because the only path to it was matching 'liteit' against
  -- 'Liteit AB' by name. The ladder is _contract_company_for's.
  v_company_id := public._contract_company_for(
    COALESCE(CASE WHEN (p_overrides->>'company_id') ~* '^[0-9a-f-]{36}$' THEN (p_overrides->>'company_id')::uuid END,
             v_deal_company),
    v_quote_id, p_counterparty_name);

  -- What the seller was asked for stays with the customer: the appendices read
  -- the company, and so does the next agreement. Only an empty field is filled.
  IF v_company_id IS NOT NULL AND (v_given_org IS NOT NULL OR v_given_addr IS NOT NULL) THEN
    UPDATE public.companies
       SET org_number = COALESCE(NULLIF(trim(org_number), ''), v_given_org),
           address = COALESCE(NULLIF(trim(address), ''), v_given_addr),
           updated_at = now()
     WHERE id = v_company_id
       AND ((v_given_org IS NOT NULL AND NULLIF(trim(org_number), '') IS NULL)
         OR (v_given_addr IS NOT NULL AND NULLIF(trim(address), '') IS NULL));
  END IF;

  v_org := COALESCE(v_given_org, (SELECT NULLIF(trim(org_number), '') FROM public.companies WHERE id = v_company_id));
  v_cp_addr := COALESCE(v_given_addr, (SELECT NULLIF(trim(address), '') FROM public.companies WHERE id = v_company_id));

  -- Allocated here rather than left to the trigger: the number has to appear
  -- inside the body, and the body is built before the row exists. The trigger
  -- only fills a NULL, so this wins and nothing is double-counted.
  v_number := public.next_document_number('contract', 'AGR');

  -- One renderer for every body of the agreement: this one and each appendix
  -- (_render_contract_tokens). The values are exactly the ones computed above.
  v_body := public._render_contract_tokens(v_tpl.body_markdown, jsonb_build_object(
    'language', v_tpl.language,
    'counterparty_name', p_counterparty_name, 'counterparty_email', p_counterparty_email,
    'start_date', v_start, 'end_date', v_end, 'value_cents', v_value, 'currency', v_currency,
    'title', v_title, 'contract_number', v_number, 'org_number', v_org,
    'counterparty_address', v_cp_addr, 'quote_id', v_quote_id, 'lines', v_lines,
    'company_id', v_company_id, 'deal_id', v_deal_id, 'drafted_by', auth.uid(),
    'billing_interval', p_overrides->>'billing_interval', 'billing_interval_count', p_overrides->>'billing_interval_count'));

  INSERT INTO public.contracts
    (title, counterparty_name, counterparty_email, contract_type, status,
     company_id, quote_id, deal_id, line_items, contract_number, start_date, end_date, value_cents, currency,
     renewal_type, renewal_notice_days,
     body_markdown, body_updated_at, template_id, version)
  VALUES
    (v_title, p_counterparty_name, p_counterparty_email, v_tpl.contract_type, 'draft',
     v_company_id, v_quote_id, v_deal_id, v_lines, v_number, v_start, v_end, v_value, v_currency,
     v_tpl.default_renewal_type, v_tpl.default_renewal_notice_days,
     v_body, now(), p_template_id, 1)
  RETURNING id INTO v_new_id;

  RETURN QUERY SELECT c.id, c.title, c.status FROM public.contracts c WHERE c.id = v_new_id;
END;
$function$;
REVOKE ALL ON FUNCTION public.create_contract_from_template(uuid, text, text, jsonb) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.create_contract_from_template(uuid, text, text, jsonb) TO authenticated, service_role;

NOTIFY pgrst, 'reload schema';
