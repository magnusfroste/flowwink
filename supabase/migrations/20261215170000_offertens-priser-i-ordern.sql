-- Offertens priser i ordern, på orderns språk (2026-12-15).
--
-- {{quote.lines}} fanns, men sade mindre än offerten och på fel språk:
--   1. Rubriker och text var alltid svenska, också i en engelsk order.
--   2. Om priset är per månad eller år (line_items.recurrence, eller produktens
--      takt) skrevs inte ut: 10 000 per månad stod som 10 000.
--   3. En rabatt i line_items syntes inte, och radsumman var utan den.
--   4. "Summa" på raden var inklusive moms medan summan under var exklusive.
--   5. En rad ett tal utan decimaler skrevs "1," (to_char lämnar skiljetecknet).
--   6. "Enligt accepterad offert" stod också när offerten inte var accepterad.
--
-- _contract_quote_lines(quote, language) är blocket som en egen funktion. Den
-- återger rader; den gissar inga. Blandas engångsavgifter och löpande avgifter
-- finns ingen gemensam summa att skriva — varje takt får sin egen.
--
-- {{counterparty.contact}} är kundens kontaktperson: motparten är företaget
-- sedan #1181, och personen hade ingen plats i texten.
--
-- _render_contract_tokens skrivs om i sin helhet. Kroppen är den ur
-- 20261023100000 plus de tre omskrivningar som gjorts på plats sedan dess:
-- format_business_amount (20261025040000), platform_today (20261026020000) och
-- terms_page_url (20261026070000).
--
-- Idempotent: CREATE OR REPLACE.

-- ── 1. Ett antal utan decimaler slutar inte med ett skiljetecken ────────────
CREATE OR REPLACE FUNCTION public._fmt_qty_sv(p_qty numeric)
RETURNS text
LANGUAGE sql
STABLE
SET search_path TO 'public'
AS $fn$
  SELECT translate(rtrim(to_char(p_qty, 'FM999,999,990.99'), '.'), ',.',
    COALESCE((SELECT d.group_sep || d.decimal_sep FROM public.business_country_defaults(public.business_country()) d), U&'\00A0' || ','));
$fn$;

-- ── 2. Offertens rader, på avtalets språk ───────────────────────────────────
CREATE OR REPLACE FUNCTION public._contract_quote_lines(p_quote_id uuid, p_language text)
RETURNS text
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO 'public'
AS $$
DECLARE
  v_sv boolean := lower(split_part(COALESCE(NULLIF(trim(p_language), ''), 'sv'), '-', 1)) = 'sv';
  v_q record;
  v_lines jsonb;
  v_rows text;
  v_cadences text[];
  v_sub bigint;
  v_tax bigint;
  v_total bigint;
  v_per text;
  v_cur text;
  v_out text;
BEGIN
  SELECT q.quote_number, q.subtotal_cents, q.tax_cents, q.total_cents, q.currency, q.line_items,
         (q.accepted_at IS NOT NULL OR q.status = 'accepted') AS accepted
    INTO v_q FROM public.quotes q WHERE q.id = p_quote_id;
  IF NOT FOUND THEN RETURN NULL; END IF;
  v_cur := COALESCE(' ' || NULLIF(trim(v_q.currency), ''), '');

  -- quote_items is canonical; the line_items jsonb is what the admin writes
  -- (both shapes are live). An optional line the customer did not select is not
  -- part of what was agreed. A quote_items row has no cadence of its own: its
  -- product says it, as everywhere else (src/lib/price-period.ts).
  SELECT jsonb_agg(jsonb_build_object(
           'd', qi.description, 'q', qi.quantity, 'u', qi.unit, 'p', qi.unit_price_cents,
           'r', qi.discount_pct, 's', qi.line_subtotal_cents,
           'c', CASE WHEN p.type::text = 'recurring' THEN COALESCE(p.billing_interval, 'month') ELSE 'one_time' END)
           ORDER BY qi.position, qi.created_at),
         sum(qi.line_subtotal_cents), sum(qi.line_tax_cents), sum(qi.line_total_cents)
    INTO v_lines, v_sub, v_tax, v_total
    FROM public.quote_items qi
    LEFT JOIN public.products p ON p.id = qi.product_id
   WHERE qi.quote_id = p_quote_id AND (NOT qi.is_optional OR qi.selected_by_customer);

  IF v_lines IS NULL AND jsonb_typeof(v_q.line_items) = 'array' THEN
    SELECT jsonb_agg(jsonb_build_object(
             'd', l.d, 'q', l.q, 'u', l.u, 'p', l.p, 'r', l.r,
             's', round(l.q * l.p * (1 - l.r / 100)), 'c', l.c) ORDER BY l.n)
      INTO v_lines
      FROM (SELECT e.n, e.li->>'description' AS d, e.li->>'unit' AS u,
                   COALESCE(NULLIF(e.li->>'qty', ''), NULLIF(e.li->>'quantity', ''), '1')::numeric AS q,
                   COALESCE(NULLIF(e.li->>'unit_price_cents', ''), '0')::numeric AS p,
                   LEAST(100, GREATEST(0, COALESCE(NULLIF(e.li->>'discount_pct', ''), '0')::numeric)) AS r,
                   CASE WHEN e.li->>'recurrence' IN ('month', 'year') THEN e.li->>'recurrence' ELSE 'one_time' END AS c
              FROM jsonb_array_elements(v_q.line_items) WITH ORDINALITY AS e(li, n)) l;
    v_sub := v_q.subtotal_cents; v_tax := v_q.tax_cents; v_total := v_q.total_cents;
  END IF;
  IF v_lines IS NULL THEN RETURN NULL; END IF;

  SELECT string_agg(
           '| ' || replace(regexp_replace(trim(COALESCE(x.l->>'d', '')), '\s*[\r\n]+\s*', ' ', 'g'), '|', '\|')
           || ' | ' || public._fmt_qty_sv((x.l->>'q')::numeric) || COALESCE(' ' || NULLIF(trim(x.l->>'u'), ''), '')
           || ' | ' || public._fmt_amount_sv(round((x.l->>'p')::numeric)::bigint) || x.per
           || CASE WHEN (x.l->>'r')::numeric > 0
                   THEN ', ' || public._fmt_qty_sv((x.l->>'r')::numeric) || CASE WHEN v_sv THEN ' % rabatt' ELSE '% discount' END
                   ELSE '' END
           || ' | ' || public._fmt_amount_sv((x.l->>'s')::bigint) || x.per || ' |',
           E'\n' ORDER BY x.n),
         array_agg(DISTINCT x.l->>'c')
    INTO v_rows, v_cadences
    FROM (SELECT e.l, e.n,
                 CASE e.l->>'c' WHEN 'month' THEN CASE WHEN v_sv THEN ' per månad' ELSE ' per month' END
                                WHEN 'year' THEN CASE WHEN v_sv THEN ' per år' ELSE ' per year' END
                                ELSE '' END AS per
            FROM jsonb_array_elements(v_lines) WITH ORDINALITY AS e(l, n)) x;

  v_out := CASE WHEN v_sv THEN 'Enligt ' || CASE WHEN v_q.accepted THEN 'accepterad ' ELSE '' END || 'offert **'
                ELSE 'As set out in ' || CASE WHEN v_q.accepted THEN 'accepted ' ELSE '' END || 'quote **' END
    || COALESCE(v_q.quote_number, '') || E'**:\n\n'
    || CASE WHEN v_sv THEN '| Post | Antal | À-pris | Summa exkl. moms |'
            ELSE '| Item | Quantity | Unit price | Amount excl. VAT |' END
    || E'\n|---|---|---|---|\n' || v_rows || E'\n\n';

  IF cardinality(v_cadences) = 1 THEN
    -- One cadence: the quote's own totals, per that period.
    v_per := CASE v_cadences[1] WHEN 'month' THEN CASE WHEN v_sv THEN ' per månad' ELSE ' per month' END
                                WHEN 'year' THEN CASE WHEN v_sv THEN ' per år' ELSE ' per year' END
                                ELSE '' END;
    RETURN v_out
      || CASE WHEN v_sv THEN '**Summa exkl. moms:** ' ELSE '**Total excl. VAT:** ' END
      || COALESCE(public._fmt_amount_sv(v_sub), '—') || v_cur || v_per
      || CASE WHEN v_sv THEN E'  \n**Moms:** ' ELSE E'  \n**VAT:** ' END
      || COALESCE(public._fmt_amount_sv(v_tax), '—') || v_cur || v_per
      || CASE WHEN v_sv THEN E'  \n**Totalt inkl. moms:** ' ELSE E'  \n**Total incl. VAT:** ' END
      || COALESCE(public._fmt_amount_sv(v_total), '—') || v_cur || v_per;
  END IF;

  -- One-off and recurring fees in one quote have no common sum.
  SELECT v_out || string_agg(
           CASE t.c WHEN 'month' THEN CASE WHEN v_sv THEN '**Per månad exkl. moms:** ' ELSE '**Per month excl. VAT:** ' END
                    WHEN 'year' THEN CASE WHEN v_sv THEN '**Per år exkl. moms:** ' ELSE '**Per year excl. VAT:** ' END
                    ELSE CASE WHEN v_sv THEN '**Engångsavgifter exkl. moms:** ' ELSE '**One-off fees excl. VAT:** ' END END
           || public._fmt_amount_sv(t.s) || v_cur,
           E'  \n' ORDER BY array_position(ARRAY['one_time', 'month', 'year'], t.c))
         || CASE WHEN COALESCE(v_tax, 0) = 0 THEN '' WHEN v_sv THEN E'  \nMoms tillkommer.' ELSE E'  \nVAT is added.' END
    INTO v_out
    FROM (SELECT e->>'c' AS c, sum((e->>'s')::bigint)::bigint AS s FROM jsonb_array_elements(v_lines) e GROUP BY 1) t;
  RETURN v_out;
END;
$$;
REVOKE ALL ON FUNCTION public._contract_quote_lines(uuid, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public._contract_quote_lines(uuid, text) TO service_role;

-- ── 3. Kundens kontaktperson ────────────────────────────────────────────────
-- The person behind the address the agreement goes to, else the quote's contact.
-- Nobody known answers NULL: the text keeps its bracket and the send stops. A
-- name that is the company's own is not a person's.
CREATE OR REPLACE FUNCTION public._contract_contact_person(p_email text, p_quote_id uuid, p_party text, p_is_company boolean)
RETURNS text
LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public'
AS $$
  SELECT c.name FROM (
    SELECT 1 AS pri, trim(l.name) AS name, l.updated_at AS at FROM public.leads l
     WHERE NULLIF(trim(p_email), '') IS NOT NULL AND lower(l.email) = lower(trim(p_email))
    UNION ALL
    SELECT 2, trim(l.name), l.updated_at FROM public.quotes q
      LEFT JOIN public.deals d ON d.id = q.deal_id
      JOIN public.leads l ON l.id = COALESCE(q.lead_id, d.lead_id)
     WHERE q.id = p_quote_id
    UNION ALL
    SELECT 3, trim(q.customer_name), q.updated_at FROM public.quotes q
     WHERE q.id = p_quote_id AND NULLIF(trim(q.customer_company), '') IS NOT NULL
       AND lower(trim(q.customer_company)) <> lower(trim(q.customer_name))
  ) c
  WHERE NULLIF(c.name, '') IS NOT NULL
    AND NOT (p_is_company AND lower(c.name) = lower(trim(COALESCE(p_party, ''))))
  ORDER BY c.pri, c.at DESC
  LIMIT 1;
$$;
REVOKE ALL ON FUNCTION public._contract_contact_person(text, uuid, text, boolean) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public._contract_contact_person(text, uuid, text, boolean) TO service_role;

-- A token the renderer fills must be authorable.
CREATE OR REPLACE FUNCTION public._contract_template_unrendered_tokens(p_body text)
RETURNS jsonb
LANGUAGE sql STABLE
AS $$
  SELECT COALESCE(jsonb_agg(DISTINCT t[1]), '[]'::jsonb)
  FROM regexp_matches(p_body, '\{\{([^}]+)\}\}', 'g') AS t
  WHERE t[1] NOT IN ('counterparty.name','counterparty.email','today',
                     'start_date','end_date','value','currency','title',
                     'counterparty.org_number','counterparty.address','counterparty.contact',
                     'supplier.name','supplier.org_number','supplier.address',
                     'supplier.phone','supplier.email','supplier.signatory',
                     'terms_url','site_url','quote.lines',
                     'contract.number');
$$;

-- ── 4. Renderaren ───────────────────────────────────────────────────────────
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
               CASE WHEN v_sv THEN '[PRISER ENLIGT ACCEPTERAD OFFERT]' ELSE '[PRICES FROM THE ACCEPTED QUOTE]' END));
  END IF;

  IF v_site_url IS NOT NULL THEN
    v_body := replace(v_body, '{{terms_url}}', public.terms_page_url(v_site_url, v_terms_slug, p_ctx->>'language'));
    v_body := replace(v_body, '{{site_url}}', rtrim(v_site_url, '/'));
  END IF;
  -- Unset site URL: readable prose, never leftover markup.
  v_body := replace(v_body, '{{terms_url}}', CASE WHEN v_sv THEN 'Leverantörens webbplats' ELSE 'the supplier''s website' END);
  v_body := replace(v_body, '{{site_url}}', CASE WHEN v_sv THEN 'Leverantörens webbplats' ELSE 'the supplier''s website' END);


  RETURN v_body;
END;
$$;

REVOKE ALL ON FUNCTION public._render_contract_tokens(text, jsonb) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public._render_contract_tokens(text, jsonb) TO service_role;
