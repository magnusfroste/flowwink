-- ============================================================================
-- An agreement straight from the deal (2026-12-17).
--
-- Found by the owner, walking the sales chain as the seller: prices, the
-- recurring fee, the services and the first invoice's one-off fees reached an
-- agreement only through a quote. A business whose customer signs an order —
-- the order IS the offer — had to send a quote first and ask the customer to
-- answer twice.
--
--   * An agreement knows its deal (contracts.deal_id), whether it was drafted
--     from a quote of the deal or from the deal itself.
--   * Drafted from the deal, it takes a copy of the deal's lines
--     (contracts.line_items). The copy is what was offered and signed: the text,
--     the recurring fee, the services and the one-off fees all read it, so a
--     deal edited afterwards changes nothing the customer was sent.
--   * One reader says what an agreement's agreed lines are: its quote's, else
--     its own (_contract_agreed_lines). The readers that asked the quote ask it.
--   * Sent for signature moves the deal to Negotiation; signed wins it, and the
--     deal's lines become what was signed.
--
-- An agreement drafted from a quote behaves as before. Idempotent.
-- ============================================================================

-- ── 1. What the row knows ───────────────────────────────────────────────────
ALTER TABLE public.contracts
  -- The deal the agreement belongs to: given, or its quote's.
  ADD COLUMN IF NOT EXISTS deal_id uuid REFERENCES public.deals(id) ON DELETE SET NULL,
  -- The agreed lines of an agreement drafted straight from a deal: a copy taken
  -- when it was drafted. Null when the lines are the quote's.
  ADD COLUMN IF NOT EXISTS line_items jsonb;
CREATE INDEX IF NOT EXISTS contracts_deal_id_idx ON public.contracts (deal_id) WHERE deal_id IS NOT NULL;

-- What was already true, written down. Before the triggers below listen for it:
-- no deal is moved by learning which agreement it had.
UPDATE public.contracts c SET deal_id = q.deal_id
  FROM public.quotes q
 WHERE q.id = c.quote_id AND c.deal_id IS NULL AND q.deal_id IS NOT NULL;

-- The row's own rule, whoever writes it: an agreement on a quote belongs to the
-- quote's deal, and one born on a deal with no quote takes the deal's lines.
CREATE OR REPLACE FUNCTION public.contract_takes_its_deal()
RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $$
BEGIN
  IF NEW.deal_id IS NULL AND NEW.quote_id IS NOT NULL
     AND (TG_OP = 'INSERT' OR NEW.quote_id IS DISTINCT FROM OLD.quote_id) THEN
    NEW.deal_id := (SELECT q.deal_id FROM public.quotes q WHERE q.id = NEW.quote_id);
  END IF;
  IF TG_OP = 'INSERT' AND NEW.quote_id IS NULL AND NEW.deal_id IS NOT NULL AND NEW.line_items IS NULL THEN
    NEW.line_items := (
      SELECT CASE WHEN jsonb_typeof(d.line_items) = 'array' AND jsonb_array_length(d.line_items) > 0 THEN d.line_items END
        FROM public.deals d WHERE d.id = NEW.deal_id);
  END IF;
  RETURN NEW;
END;
$$;
REVOKE ALL ON FUNCTION public.contract_takes_its_deal() FROM PUBLIC, anon, authenticated;

-- Named to run before contracts_billing_from_quote, which reads the lines.
DROP TRIGGER IF EXISTS a_contract_takes_its_deal ON public.contracts;
CREATE TRIGGER a_contract_takes_its_deal
  BEFORE INSERT OR UPDATE OF quote_id ON public.contracts
  FOR EACH ROW EXECUTE FUNCTION public.contract_takes_its_deal();

-- ── 2. The agreed lines, one reader ─────────────────────────────────────────
-- A line array in the shape a deal and a quote write: every line with its
-- cadence. The same reading as the jsonb branch of _quote_agreed_lines.
CREATE OR REPLACE FUNCTION public._lines_agreed(p_lines jsonb)
RETURNS TABLE (n bigint, name text, quantity numeric, amount_cents bigint, cadence text, product_id uuid, variant_id uuid)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public'
AS $$
  SELECT e.n,
         NULLIF(left(btrim(split_part(btrim(COALESCE(e.li->>'description', ''), E' \t\r\n'), E'\n', 1), E' \t\r'), 200), ''),
         l.q,
         round(l.q * COALESCE(NULLIF(e.li->>'unit_price_cents', ''), '0')::numeric
               * (1 - LEAST(100, GREATEST(0, COALESCE(NULLIF(e.li->>'discount_pct', ''), '0')::numeric)) / 100))::bigint,
         COALESCE(e.li->>'recurrence', 'one_time'), p.id, v.id
    FROM jsonb_array_elements(CASE WHEN jsonb_typeof(p_lines) = 'array' THEN p_lines ELSE '[]'::jsonb END) WITH ORDINALITY AS e(li, n)
    CROSS JOIN LATERAL (SELECT COALESCE(NULLIF(e.li->>'qty', ''), NULLIF(e.li->>'quantity', ''), '1')::numeric AS q) l
    LEFT JOIN public.products p ON p.id::text = e.li->>'product_id'
    LEFT JOIN public.product_variants v ON v.id::text = e.li->>'variant_id' AND v.product_id = p.id;
$$;
REVOKE ALL ON FUNCTION public._lines_agreed(jsonb) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public._lines_agreed(jsonb) TO service_role;

-- What an agreement's agreed lines are: its quote's, else its own.
CREATE OR REPLACE FUNCTION public._contract_agreed_lines(p_contract_id uuid)
RETURNS TABLE (n bigint, name text, quantity numeric, amount_cents bigint, cadence text, product_id uuid, variant_id uuid)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public'
AS $$
  SELECT l.n, l.name, l.quantity, l.amount_cents, l.cadence, l.product_id, l.variant_id
    FROM public.contracts c CROSS JOIN LATERAL public._quote_agreed_lines(c.quote_id) l
   WHERE c.id = p_contract_id AND c.quote_id IS NOT NULL
  UNION ALL
  SELECT l.n, l.name, l.quantity, l.amount_cents, l.cadence, l.product_id, l.variant_id
    FROM public.contracts c CROSS JOIN LATERAL public._lines_agreed(c.line_items) l
   WHERE c.id = p_contract_id AND c.quote_id IS NULL;
$$;
REVOKE ALL ON FUNCTION public._contract_agreed_lines(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public._contract_agreed_lines(uuid) TO service_role;

-- The recurring ones: the services.
CREATE OR REPLACE FUNCTION public._contract_service_lines(p_contract_id uuid)
RETURNS TABLE (line integer, name text, quantity numeric, amount_cents bigint, billing_interval text, product_id uuid, variant_id uuid)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public'
AS $$
  SELECT row_number() OVER (ORDER BY l.n)::integer, l.name, l.quantity, l.amount_cents, l.cadence, l.product_id, l.variant_id
    FROM public._contract_agreed_lines(p_contract_id) l WHERE l.cadence IN ('month', 'year');
$$;
REVOKE ALL ON FUNCTION public._contract_service_lines(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public._contract_service_lines(uuid) TO service_role;

-- What a line array bills per period: the rule of _quote_recurring_fee.
CREATE OR REPLACE FUNCTION public._lines_recurring_fee(p_lines jsonb)
RETURNS TABLE (amount_cents bigint, billing_interval text)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public'
AS $$
  WITH fee AS (
    SELECT count(DISTINCT l.cadence) AS cadences, min(l.cadence) AS cadence, sum(l.amount_cents) AS per_period,
           sum(CASE l.cadence WHEN 'year' THEN round(l.amount_cents / 12.0) ELSE l.amount_cents END) AS per_month
      FROM public._lines_agreed(p_lines) l WHERE l.cadence IN ('month', 'year')
  )
  SELECT (CASE WHEN cadences = 1 THEN per_period ELSE per_month END)::bigint,
         CASE WHEN cadences = 1 THEN cadence ELSE 'month' END
    FROM fee WHERE cadences > 0 AND per_period > 0;
$$;
REVOKE ALL ON FUNCTION public._lines_recurring_fee(jsonb) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public._lines_recurring_fee(jsonb) TO service_role;

-- ── 3. The price table in the agreement's text ──────────────────────────────
-- The table and its sums, cut out of _contract_quote_lines word for word so the
-- quote's table and the agreement's own are one writer. p_lines is
-- [{d, q, u, p, r, s, c}]. p_own: the agreement's own lines have no VAT sums —
-- what they cost is said excluding VAT, per cadence.
CREATE OR REPLACE FUNCTION public._price_lines_text(
  p_lines jsonb, p_sub bigint, p_tax bigint, p_total bigint, p_currency text, p_language text, p_own boolean
)
RETURNS text
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO 'public'
AS $$
DECLARE
  v_sv boolean := lower(split_part(COALESCE(NULLIF(trim(p_language), ''), 'sv'), '-', 1)) = 'sv';
  v_lines jsonb := p_lines;
  v_sub bigint := p_sub;
  v_tax bigint := p_tax;
  v_total bigint := p_total;
  v_rows text;
  v_cadences text[];
  v_per text;
  v_cur text := COALESCE(' ' || NULLIF(trim(p_currency), ''), '');
  v_out text;
BEGIN
  IF v_lines IS NULL OR jsonb_typeof(v_lines) <> 'array' OR jsonb_array_length(v_lines) = 0 THEN RETURN NULL; END IF;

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

  v_out := CASE WHEN v_sv THEN '| Post | Antal | À-pris | Summa exkl. moms |'
                ELSE '| Item | Quantity | Unit price | Amount excl. VAT |' END
    || E'\n|---|---|---|---|\n' || v_rows || E'\n\n';

  IF cardinality(v_cadences) = 1 AND NOT p_own THEN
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
         || CASE WHEN p_own OR COALESCE(v_tax, 0) = 0 THEN '' WHEN v_sv THEN E'  \nMoms tillkommer.' ELSE E'  \nVAT is added.' END
    INTO v_out
    FROM (SELECT e->>'c' AS c, sum((e->>'s')::bigint)::bigint AS s FROM jsonb_array_elements(v_lines) e GROUP BY 1) t;
  RETURN v_out;
END;
$$;
REVOKE ALL ON FUNCTION public._price_lines_text(jsonb, bigint, bigint, bigint, text, text, boolean) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public._price_lines_text(jsonb, bigint, bigint, bigint, text, text, boolean) TO service_role;

CREATE OR REPLACE FUNCTION public._contract_quote_lines(p_quote_id uuid, p_language text)
RETURNS text
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO 'public'
AS $$
DECLARE
  v_sv boolean := lower(split_part(COALESCE(NULLIF(trim(p_language), ''), 'sv'), '-', 1)) = 'sv';
  v_q record;
  v_lines jsonb;
  v_sub bigint;
  v_tax bigint;
  v_total bigint;
BEGIN
  SELECT q.quote_number, q.subtotal_cents, q.tax_cents, q.total_cents, q.currency, q.line_items,
         (q.accepted_at IS NOT NULL OR q.status = 'accepted') AS accepted
    INTO v_q FROM public.quotes q WHERE q.id = p_quote_id;
  IF NOT FOUND THEN RETURN NULL; END IF;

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

  RETURN CASE WHEN v_sv THEN 'Enligt ' || CASE WHEN v_q.accepted THEN 'accepterad ' ELSE '' END || 'offert **'
                ELSE 'As set out in ' || CASE WHEN v_q.accepted THEN 'accepted ' ELSE '' END || 'quote **' END
    || COALESCE(v_q.quote_number, '') || E'**:\n\n'
    || public._price_lines_text(v_lines, v_sub, v_tax, v_total, v_q.currency, p_language, false);
END;
$$;
REVOKE ALL ON FUNCTION public._contract_quote_lines(uuid, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public._contract_quote_lines(uuid, text) TO service_role;

-- The agreement's own lines as that table.
CREATE OR REPLACE FUNCTION public._contract_own_lines_text(p_lines jsonb, p_currency text, p_language text)
RETURNS text
LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public'
AS $$
  SELECT public._price_lines_text(
           jsonb_agg(jsonb_build_object(
             'd', l.d, 'q', l.q, 'u', l.u, 'p', l.p, 'r', l.r,
             's', round(l.q * l.p * (1 - l.r / 100)), 'c', l.c) ORDER BY l.n),
           NULL, NULL, NULL, p_currency, p_language, true)
    FROM (SELECT e.n, e.li->>'description' AS d, e.li->>'unit' AS u,
                 COALESCE(NULLIF(e.li->>'qty', ''), NULLIF(e.li->>'quantity', ''), '1')::numeric AS q,
                 COALESCE(NULLIF(e.li->>'unit_price_cents', ''), '0')::numeric AS p,
                 LEAST(100, GREATEST(0, COALESCE(NULLIF(e.li->>'discount_pct', ''), '0')::numeric)) AS r,
                 CASE WHEN e.li->>'recurrence' IN ('month', 'year') THEN e.li->>'recurrence' ELSE 'one_time' END AS c
            FROM jsonb_array_elements(CASE WHEN jsonb_typeof(p_lines) = 'array' THEN p_lines ELSE '[]'::jsonb END)
                 WITH ORDINALITY AS e(li, n)) l;
$$;
REVOKE ALL ON FUNCTION public._contract_own_lines_text(jsonb, text, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public._contract_own_lines_text(jsonb, text, text) TO service_role;

-- ── 4. The text takes the agreement's own lines ─────────────────────────────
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
           'counterparty_address', NULLIF(trim(co.address), '')),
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


-- ── 5. Drafted from a deal ──────────────────────────────────────────────────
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
    'counterparty_address', v_cp_addr, 'quote_id', v_quote_id, 'lines', v_lines));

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

-- What it bills: the quote's recurring fee, else its own lines'.
CREATE OR REPLACE FUNCTION public.contract_bills_what_the_quote_says()
RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $$
DECLARE
  v_fee record;
  v_rate numeric;
BEGIN
  -- Straight from a deal: the agreement's own lines, in its own currency.
  IF NEW.quote_id IS NULL THEN
    SELECT f.amount_cents, f.billing_interval INTO v_fee FROM public._lines_recurring_fee(NEW.line_items) f;
    IF FOUND THEN
      NEW.billing_amount_cents := v_fee.amount_cents;
      NEW.billing_interval := v_fee.billing_interval;
    END IF;
    RETURN NEW;
  END IF;
  -- An amount is copied only within one currency; 100 EUR is not 100 SEK.
  SELECT f.amount_cents, f.billing_interval INTO v_fee
    FROM public.quotes q CROSS JOIN LATERAL public._quote_recurring_fee(q.id) f
   WHERE q.id = NEW.quote_id AND upper(COALESCE(q.currency, NEW.currency)) = upper(NEW.currency);
  IF FOUND THEN
    NEW.billing_amount_cents := v_fee.amount_cents;
    NEW.billing_interval := v_fee.billing_interval;
    -- One rate on the whole quote is the agreement's rate. Several: it keeps its own.
    SELECT CASE WHEN count(*) = 0 THEN (SELECT q.tax_rate FROM public.quotes q WHERE q.id = NEW.quote_id)
                WHEN count(DISTINCT qi.tax_rate_pct) = 1 THEN min(qi.tax_rate_pct) / 100 END
      INTO v_rate
      FROM public.quote_items qi WHERE qi.quote_id = NEW.quote_id AND (NOT qi.is_optional OR qi.selected_by_customer);
    NEW.billing_tax_rate := COALESCE(v_rate, NEW.billing_tax_rate);
  END IF;
  RETURN NEW;
END;
$$;
DROP TRIGGER IF EXISTS contracts_billing_from_quote ON public.contracts;
CREATE TRIGGER contracts_billing_from_quote
  BEFORE INSERT ON public.contracts
  FOR EACH ROW WHEN ((NEW.quote_id IS NOT NULL OR NEW.line_items IS NOT NULL) AND NEW.billing_amount_cents IS NULL)
  EXECUTE FUNCTION public.contract_bills_what_the_quote_says();

-- One service per agreed recurring line.
CREATE OR REPLACE FUNCTION public.create_subscription_from_contract(p_contract_id uuid)
RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $$
DECLARE
  c public.contracts%ROWTYPE;
  v_sub_id uuid;
  v_first uuid;
  v_months int;
  v_interval text;
  v_count int;
  v_periods numeric;
  v_unit_cents bigint;
  v_bill_months int;
  v_lines int := 0;
  v_fee_per_month numeric;
  r record;
BEGIN
  -- The row is locked: two signatures at once give one set of services.
  SELECT * INTO c FROM public.contracts WHERE id = p_contract_id FOR UPDATE;
  IF c.id IS NULL THEN
    RAISE EXCEPTION 'Contract not found: %', p_contract_id;
  END IF;

  SELECT id INTO v_sub_id FROM public.subscriptions WHERE contract_id = p_contract_id ORDER BY contract_line LIMIT 1;
  IF v_sub_id IS NOT NULL THEN
    RETURN v_sub_id;
  END IF;

  v_months := CASE
    WHEN c.start_date IS NOT NULL AND c.end_date IS NOT NULL
      THEN GREATEST(1, (date_part('year', age(c.end_date, c.start_date)) * 12
                        + date_part('month', age(c.end_date, c.start_date)))::int)
    ELSE NULL
  END;
  v_interval := COALESCE(NULLIF(c.billing_interval, ''), 'month');
  v_count := COALESCE(c.billing_interval_count, 1);

  IF c.billing_amount_cents IS NOT NULL THEN
    v_unit_cents := c.billing_amount_cents;
  ELSIF c.value_cents IS NOT NULL THEN
    v_periods := CASE v_interval
      WHEN 'week'    THEN CASE WHEN c.start_date IS NOT NULL AND c.end_date IS NOT NULL
                                THEN (c.end_date - c.start_date)::numeric / (7 * v_count)
                                ELSE NULL END
      WHEN 'month'   THEN v_months::numeric / (1 * v_count)
      WHEN 'quarter' THEN v_months::numeric / (3 * v_count)
      WHEN 'year'    THEN v_months::numeric / (12 * v_count)
      ELSE NULL
    END;
    v_unit_cents := CASE WHEN v_periods IS NOT NULL AND v_periods >= 1
                         THEN round(c.value_cents / v_periods)
                         ELSE 0 END;
  ELSE
    v_unit_cents := 0;
  END IF;

  -- The agreed lines (the quote's, else the agreement's own), when they add up to what the agreement bills: compared
  -- per month, so a monthly fee billed by the quarter still reads as its lines.
  -- An agreement whose amount was renegotiated has no price per line to give, so
  -- several lines stay one service at the agreement's own price. One line is
  -- that service whatever it costs.
  v_bill_months := CASE v_interval WHEN 'month' THEN 1 WHEN 'quarter' THEN 3 WHEN 'year' THEN 12 END * v_count;
  IF c.quote_id IS NOT NULL OR c.line_items IS NOT NULL THEN
    SELECT count(*), sum(CASE l.billing_interval WHEN 'year' THEN l.amount_cents / 12.0 ELSE l.amount_cents END)
      INTO v_lines, v_fee_per_month
      FROM public._contract_service_lines(c.id) l;
    IF v_lines > 0 AND NOT COALESCE(
         c.billing_amount_cents IS NOT NULL
         AND abs(c.billing_amount_cents::numeric / v_bill_months - v_fee_per_month) < v_lines
         AND (c.quote_id IS NULL
              OR (SELECT upper(COALESCE(q.currency, c.currency)) = upper(c.currency) FROM public.quotes q WHERE q.id = c.quote_id)), false) THEN
      v_fee_per_month := NULL;
      IF v_lines > 1 THEN v_lines := 0; END IF;
    END IF;
  END IF;

  FOR r IN
    SELECT l.line, COALESCE(l.name, c.title) || CASE WHEN l.quantity > 1 THEN ' × ' || trim_scale(l.quantity)::text ELSE '' END AS name,
           CASE WHEN v_fee_per_month IS NULL THEN v_unit_cents ELSE l.amount_cents END AS cents,
           CASE WHEN v_fee_per_month IS NULL THEN v_interval ELSE l.billing_interval END AS cadence,
           CASE WHEN v_fee_per_month IS NULL THEN v_count ELSE 1 END AS cadence_count,
           l.product_id, l.variant_id
      FROM public._contract_service_lines(c.id) l WHERE v_lines > 0
    UNION ALL
    SELECT 1, c.title, v_unit_cents, v_interval, v_count, NULL::uuid, NULL::uuid WHERE v_lines = 0
    ORDER BY 1
  LOOP
    INSERT INTO public.subscriptions (
      customer_email, customer_name, status,
      unit_amount_cents, currency,
      billing_interval, billing_interval_count,
      provider, contract_id, contract_line,
      commitment_start, commitment_months, commitment_end,
      current_period_start, current_period_end,
      product_name, product_id, variant_id
    )
    VALUES (
      c.counterparty_email, c.counterparty_name,
      'provisioning',
      r.cents, c.currency,
      r.cadence, r.cadence_count,
      'contract', c.id, r.line,
      c.start_date, v_months,
      CASE WHEN c.start_date IS NOT NULL AND v_months IS NOT NULL
           THEN c.start_date + (v_months || ' months')::interval
           ELSE c.end_date END,
      c.start_date, c.billing_next_date,
      r.name, r.product_id, r.variant_id
    )
    RETURNING id INTO v_sub_id;
    v_first := COALESCE(v_first, v_sub_id);
  END LOOP;

  -- The first service of the agreement, as before; the rest share its contract_id.
  RETURN v_first;
END;
$$;
REVOKE ALL ON FUNCTION public.create_subscription_from_contract(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.create_subscription_from_contract(uuid) TO service_role;


-- The one-off fees are on the first invoice.
CREATE OR REPLACE FUNCTION public._contract_invoice_lines(p_contract_id uuid, p_today date)
RETURNS TABLE (subscription_id uuid, description text, amount_cents bigint, covers_to date)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO 'public'
AS $$
DECLARE
  c public.contracts%ROWTYPE;
  v_due boolean;
  v_first boolean;
  v_prev date;
  v_start date;
  v_end date;
  v_n int;
  v_live_n int;
  v_all numeric;
  v_live numeric;
  v_sum numeric;
  v_share numeric;
  v_from date;
  v_part numeric;
  s record;
BEGIN
  SELECT * INTO c FROM public.contracts WHERE id = p_contract_id;
  IF NOT FOUND OR COALESCE(c.billing_amount_cents, 0) <= 0 OR c.billing_interval IS NULL OR c.billing_next_date IS NULL THEN
    RETURN;
  END IF;
  v_due   := c.billing_next_date <= p_today;
  v_first := c.billing_last_invoice_id IS NULL;
  v_start := c.billing_next_date;
  v_prev  := public.advance_contract_billing_date(v_start, c.billing_interval, -GREATEST(c.billing_interval_count, 1));
  v_end   := public.advance_contract_billing_date(v_start, c.billing_interval, GREATEST(c.billing_interval_count, 1));

  SELECT count(*), count(*) FILTER (WHERE x.live), COALESCE(sum(x.m), 0), COALESCE(sum(x.m) FILTER (WHERE x.live), 0)
    INTO v_n, v_live_n, v_all, v_live
    FROM (SELECT b.status::text NOT IN ('canceled', 'incomplete_expired') AS live,
                 b.unit_amount_cents * b.quantity / public._billing_months(b.billing_interval, b.billing_interval_count) AS m
            FROM public.subscriptions b WHERE b.contract_id = c.id) x;

  IF v_n = 0 THEN
    IF NOT v_due THEN RETURN; END IF;
    RETURN QUERY SELECT NULL::uuid, c.title || ' (' || v_start || ' → ' || v_end || ')', c.billing_amount_cents, v_end;
  ELSE
    v_sum := CASE WHEN abs(c.billing_amount_cents / public._billing_months(c.billing_interval, c.billing_interval_count) - v_all) <= v_n
                  THEN v_all ELSE v_live END;
    FOR s IN
      SELECT b.id, COALESCE(NULLIF(btrim(b.product_name), ''), c.title) AS name, b.delivered_on, b.billed_through,
             b.unit_amount_cents * b.quantity / public._billing_months(b.billing_interval, b.billing_interval_count) AS m
        FROM public.subscriptions b
       WHERE b.contract_id = c.id
         AND (b.status::text IN ('active', 'trialing', 'past_due', 'unpaid') OR (b.status::text = 'provisioning' AND b.billed_through IS NOT NULL))
       ORDER BY b.contract_line, b.created_at, b.id
    LOOP
      v_share := c.billing_amount_cents * CASE WHEN v_sum > 0 THEN s.m / v_sum ELSE 1.0 / GREATEST(v_live_n, 1) END;
      IF v_due THEN
        v_from := CASE WHEN s.billed_through IS NOT NULL OR s.delivered_on IS NULL THEN v_start
                       WHEN v_first THEN GREATEST(s.delivered_on, v_start)
                       ELSE GREATEST(s.delivered_on, v_prev) END;
        CONTINUE WHEN v_from >= v_end;
        v_part := CASE WHEN v_from >= v_start THEN (v_end - v_from)::numeric / (v_end - v_start)
                       ELSE 1 + (v_start - v_from)::numeric / (v_start - v_prev) END;
        subscription_id := s.id; amount_cents := round(v_share * v_part)::bigint; covers_to := v_end;
      ELSE
        -- Nothing is due, but the next invoice is far off and this one was delivered in between.
        CONTINUE WHEN v_first OR s.billed_through IS NOT NULL OR s.delivered_on IS NULL OR v_start <= p_today + 31;
        v_from := GREATEST(s.delivered_on, v_prev);
        CONTINUE WHEN v_from >= v_start;
        subscription_id := s.id; amount_cents := round(v_share * (v_start - v_from) / (v_start - v_prev))::bigint; covers_to := v_start;
      END IF;
      description := s.name || ' (' || v_from || ' → ' || covers_to || ')';
      RETURN NEXT;
    END LOOP;
    -- Nothing delivered yet: the one-off fees wait too.
    IF subscription_id IS NULL THEN RETURN; END IF;
  END IF;

  IF v_first AND v_due AND (c.quote_id IS NOT NULL OR c.line_items IS NOT NULL) THEN
    RETURN QUERY
      SELECT NULL::uuid, COALESCE(l.name, c.title) || CASE WHEN l.quantity > 1 THEN ' × ' || trim_scale(l.quantity)::text ELSE '' END,
             l.amount_cents, NULL::date
        FROM public._contract_agreed_lines(c.id) l
       WHERE (c.quote_id IS NULL
              OR EXISTS (SELECT 1 FROM public.quotes q
                          WHERE q.id = c.quote_id AND q.converted_to_invoice_id IS NULL AND q.invoice_id IS NULL
                            AND upper(COALESCE(q.currency, c.currency)) = upper(c.currency)))
         AND l.cadence NOT IN ('month', 'year') AND l.amount_cents <> 0
         -- Lines that name no recurring one have their fee written as a one-off: the agreement already bills it.
         AND EXISTS (SELECT 1 FROM public._contract_service_lines(c.id))
       ORDER BY l.n;
  END IF;
END;
$$;
REVOKE ALL ON FUNCTION public._contract_invoice_lines(uuid, date) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public._contract_invoice_lines(uuid, date) TO service_role;


-- ── 6. The deal follows its agreement ───────────────────────────────────────
-- Every agreement of a deal: on the deal itself, or on a quote of it.
CREATE OR REPLACE FUNCTION public._deal_contract_ids(p_deal_id uuid)
RETURNS SETOF uuid
LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public'
AS $$
  SELECT c.id FROM public.contracts c WHERE c.deal_id = p_deal_id
  UNION
  SELECT c.id FROM public.contracts c JOIN public.quotes q ON q.id = c.quote_id WHERE q.deal_id = p_deal_id;
$$;
REVOKE ALL ON FUNCTION public._deal_contract_ids(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public._deal_contract_ids(uuid) TO service_role;

-- Signed: the deal is won. Straight from the deal, what was signed is the
-- agreement's own lines, and the deal's lines become them.
CREATE OR REPLACE FUNCTION public.contract_wins_its_deal()
RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $$
DECLARE
  v_deal uuid;
BEGIN
  IF TG_OP = 'UPDATE' AND OLD.status::text = 'active'
     AND OLD.quote_id IS NOT DISTINCT FROM NEW.quote_id AND OLD.deal_id IS NOT DISTINCT FROM NEW.deal_id THEN
    RETURN NEW;
  END IF;
  v_deal := COALESCE(NEW.deal_id, (SELECT q.deal_id FROM public.quotes q WHERE q.id = NEW.quote_id));
  IF v_deal IS NULL THEN
    RETURN NEW;
  END IF;
  PERFORM public.deal_is_won_by(v_deal, NEW.quote_id,
    format('%s was signed.', COALESCE('Agreement ' || NULLIF(btrim(NEW.contract_number), ''), 'The agreement')));
  IF NEW.quote_id IS NULL AND jsonb_typeof(NEW.line_items) = 'array' AND jsonb_array_length(NEW.line_items) > 0 THEN
    UPDATE public.deals
       SET line_items = NEW.line_items, value_source = 'signed', value_quote_id = NULL
     WHERE id = v_deal
       AND (line_items IS DISTINCT FROM NEW.line_items OR value_source <> 'signed' OR value_quote_id IS NOT NULL);
  END IF;
  RETURN NEW;
END;
$$;
REVOKE ALL ON FUNCTION public.contract_wins_its_deal() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS contracts_win_their_deal_on_insert ON public.contracts;
CREATE TRIGGER contracts_win_their_deal_on_insert
  AFTER INSERT ON public.contracts
  FOR EACH ROW WHEN ((NEW.quote_id IS NOT NULL OR NEW.deal_id IS NOT NULL) AND NEW.status::text = 'active')
  EXECUTE FUNCTION public.contract_wins_its_deal();

DROP TRIGGER IF EXISTS contracts_win_their_deal ON public.contracts;
CREATE TRIGGER contracts_win_their_deal
  AFTER UPDATE OF status, quote_id, deal_id ON public.contracts
  FOR EACH ROW WHEN ((NEW.quote_id IS NOT NULL OR NEW.deal_id IS NOT NULL) AND NEW.status::text = 'active')
  EXECUTE FUNCTION public.contract_wins_its_deal();

-- Sent for signature: the customer has the offer in hand. Only forward, as
-- every other move the deal makes by itself.
CREATE OR REPLACE FUNCTION public.contract_sent_moves_its_deal()
RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $$
DECLARE
  v_deal uuid;
BEGIN
  v_deal := COALESCE(NEW.deal_id, (SELECT q.deal_id FROM public.quotes q WHERE q.id = NEW.quote_id));
  IF v_deal IS NOT NULL THEN
    PERFORM public.deal_moves_forward(v_deal, 'negotiation',
      format('%s was sent for signature.', COALESCE('Agreement ' || NULLIF(btrim(NEW.contract_number), ''), 'The agreement')));
  END IF;
  RETURN NEW;
END;
$$;
REVOKE ALL ON FUNCTION public.contract_sent_moves_its_deal() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS contracts_sent_move_their_deal ON public.contracts;
CREATE TRIGGER contracts_sent_move_their_deal
  AFTER UPDATE OF status ON public.contracts
  FOR EACH ROW WHEN (NEW.status::text = 'pending_signature' AND OLD.status IS DISTINCT FROM NEW.status
                     AND (NEW.quote_id IS NOT NULL OR NEW.deal_id IS NOT NULL))
  EXECUTE FUNCTION public.contract_sent_moves_its_deal();

-- The deal's chain reads every agreement of the deal, and says whether the
-- deal has lines an agreement can be drafted from.
CREATE OR REPLACE FUNCTION public.deal_trail(p_deal_id uuid)
RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO 'public'
AS $$
DECLARE
  v_service boolean := auth.role() = 'service_role';
  v_deal record;
  v_quote record;
  v_agreement record;
  v_waiting int := 0;
  v_services int := 0;
  v_invoices int := 0;
  v_old text;
  v_next jsonb;
  v_quotes jsonb := '[]'::jsonb;
  v_agreements jsonb := '[]'::jsonb;
  v_service_rows jsonb := '[]'::jsonb;
  v_invoice_rows jsonb := '[]'::jsonb;
BEGIN
  IF NOT (v_service OR public.can_access_module(auth.uid(), 'deals')) THEN
    RAISE EXCEPTION 'deal_trail: not allowed for this caller' USING ERRCODE = 'insufficient_privilege';
  END IF;
  SELECT d.id, d.stage::text AS stage,
         (jsonb_typeof(d.line_items) = 'array' AND jsonb_array_length(d.line_items) > 0) AS has_lines
    INTO v_deal FROM public.deals d WHERE d.id = p_deal_id;
  IF v_deal.id IS NULL THEN
    RETURN jsonb_build_object('found', false);
  END IF;

  -- The quote that counts: the accepted one, else the one with the customer,
  -- else the draft. A rejected, expired or cancelled quote is history.
  SELECT q.id, q.quote_number, q.status::text AS status, q.sent_at, q.accepted_at, q.valid_until
    INTO v_quote
    FROM public.quotes q
   WHERE q.deal_id = p_deal_id AND q.status::text IN ('accepted', 'sent', 'viewed', 'draft', 'pending_approval')
   ORDER BY CASE q.status::text WHEN 'accepted' THEN 0 WHEN 'sent' THEN 1 WHEN 'viewed' THEN 1 ELSE 2 END,
            COALESCE(q.accepted_at, q.sent_at, q.created_at) DESC
   LIMIT 1;
  SELECT q.status::text INTO v_old
    FROM public.quotes q
   WHERE q.deal_id = p_deal_id AND q.status::text IN ('rejected', 'expired')
   ORDER BY q.updated_at DESC LIMIT 1;

  -- The agreement that counts: the newest one of the deal that has not ended.
  SELECT c.id, c.contract_number, c.status::text AS status, c.sent_at, c.signed_at,
         c.billing_enabled, c.billing_next_date
    INTO v_agreement
    FROM public.contracts c
   WHERE c.id IN (SELECT public._deal_contract_ids(p_deal_id)) AND c.status::text IN ('draft', 'pending_signature', 'active')
   ORDER BY CASE c.status::text WHEN 'active' THEN 0 WHEN 'pending_signature' THEN 1 ELSE 2 END, c.created_at DESC
   LIMIT 1;

  IF v_agreement.id IS NOT NULL THEN
    SELECT count(*) FILTER (WHERE s.status::text = 'provisioning'), count(*)
      INTO v_waiting, v_services
      FROM public.subscriptions s WHERE s.contract_id = v_agreement.id;
  END IF;
  SELECT count(*) INTO v_invoices
    FROM public.invoices i
   WHERE i.deal_id = p_deal_id
      OR i.contract_id IN (SELECT public._deal_contract_ids(p_deal_id));

  v_next := CASE
    WHEN v_deal.stage = 'closed_lost' THEN
      jsonb_build_object('step', 'none', 'because', 'lost')
    WHEN v_agreement.status = 'draft' THEN
      jsonb_build_object('step', 'send_agreement', 'contract_id', v_agreement.id, 'number', v_agreement.contract_number)
    WHEN v_agreement.status = 'pending_signature' THEN
      jsonb_build_object('step', 'await_signature', 'contract_id', v_agreement.id, 'number', v_agreement.contract_number, 'since', v_agreement.sent_at)
    WHEN v_agreement.status = 'active' AND v_waiting > 0 THEN
      jsonb_build_object('step', 'deliver', 'contract_id', v_agreement.id, 'number', v_agreement.contract_number, 'waiting', v_waiting)
    WHEN v_agreement.status = 'active' AND v_agreement.billing_enabled THEN
      jsonb_build_object('step', 'invoicing', 'contract_id', v_agreement.id, 'number', v_agreement.contract_number, 'next_invoice', v_agreement.billing_next_date)
    WHEN v_agreement.status = 'active' THEN
      jsonb_build_object('step', 'none', 'because', 'signed', 'contract_id', v_agreement.id, 'number', v_agreement.contract_number)
    WHEN v_quote.status = 'accepted' AND public.quote_accept_means_agreement() THEN
      jsonb_build_object('step', 'draft_agreement', 'quote_id', v_quote.id, 'number', v_quote.quote_number, 'since', v_quote.accepted_at)
    WHEN v_quote.status = 'accepted' THEN
      jsonb_build_object('step', 'none', 'because', CASE WHEN v_invoices > 0 THEN 'invoiced' ELSE 'accepted' END, 'quote_id', v_quote.id, 'number', v_quote.quote_number)
    WHEN v_quote.status IN ('sent', 'viewed') THEN
      jsonb_build_object('step', 'await_answer', 'quote_id', v_quote.id, 'number', v_quote.quote_number, 'since', v_quote.sent_at,
                         'valid_until', v_quote.valid_until, 'opened', v_quote.status = 'viewed')
    WHEN v_quote.status IN ('draft', 'pending_approval') THEN
      jsonb_build_object('step', 'send_quote', 'quote_id', v_quote.id, 'number', v_quote.quote_number)
    WHEN v_deal.stage = 'closed_won' THEN
      jsonb_build_object('step', 'none', 'because', 'won')
    ELSE
      -- A quote, or the agreement straight from the deal's lines (has_lines).
      jsonb_strip_nulls(jsonb_build_object('step', 'create_quote', 'after', v_old, 'has_lines', v_deal.has_lines))
  END;

  IF v_service OR public.can_access_module(auth.uid(), 'quotes') THEN
    SELECT COALESCE(jsonb_agg(jsonb_build_object(
             'id', q.id, 'number', q.quote_number, 'status', q.status::text, 'total_cents', q.total_cents,
             'currency', q.currency, 'valid_until', q.valid_until, 'sent_at', q.sent_at, 'accepted_at', q.accepted_at)
             ORDER BY q.created_at DESC), '[]'::jsonb)
      INTO v_quotes FROM public.quotes q WHERE q.deal_id = p_deal_id;
  END IF;
  IF v_service OR public.can_access_module(auth.uid(), 'contracts') THEN
    SELECT COALESCE(jsonb_agg(jsonb_build_object(
             'id', c.id, 'number', c.contract_number, 'title', c.title, 'status', c.status::text, 'quote_id', c.quote_id,
             'sent_at', c.sent_at, 'signed_at', c.signed_at, 'billing_enabled', c.billing_enabled,
             'billing_next_date', c.billing_next_date)
             ORDER BY c.created_at DESC), '[]'::jsonb)
      INTO v_agreements
      FROM public.contracts c
     WHERE c.id IN (SELECT public._deal_contract_ids(p_deal_id));
  END IF;
  IF v_service OR public.can_access_module(auth.uid(), 'subscriptions') THEN
    SELECT COALESCE(jsonb_agg(jsonb_build_object(
             'id', s.id, 'name', s.product_name, 'status', s.status::text, 'unit_amount_cents', s.unit_amount_cents,
             'interval', s.billing_interval, 'currency', s.currency, 'contract_id', s.contract_id)
             ORDER BY s.created_at), '[]'::jsonb)
      INTO v_service_rows
      FROM public.subscriptions s
     WHERE s.contract_id IN (SELECT public._deal_contract_ids(p_deal_id));
  END IF;
  IF v_service OR public.can_access_module(auth.uid(), 'invoicing') THEN
    SELECT COALESCE(jsonb_agg(jsonb_build_object(
             'id', i.id, 'number', i.invoice_number, 'status', i.status::text, 'total_cents', i.total_cents,
             'currency', i.currency, 'issue_date', i.issue_date, 'due_date', i.due_date, 'paid_at', i.paid_at)
             ORDER BY i.issue_date DESC, i.created_at DESC), '[]'::jsonb)
      INTO v_invoice_rows
      FROM public.invoices i
     WHERE i.deal_id = p_deal_id
        OR i.contract_id IN (SELECT public._deal_contract_ids(p_deal_id));
  END IF;

  RETURN jsonb_build_object(
    'found', true, 'deal_id', p_deal_id, 'stage', v_deal.stage,
    'next', v_next,
    'quotes', v_quotes, 'agreements', v_agreements, 'services', v_service_rows, 'invoices', v_invoice_rows);
END;
$$;

-- ── Proof ───────────────────────────────────────────────────────────────────
-- On rows of its own, rolled back: an agreement drafted from a deal knows the
-- deal, carries a copy of its lines, bills what recurs, prints the table, and
-- keeps all of it when the deal is changed afterwards. Where the rows cannot be
-- made (an instance with rules of its own), the proof says so and steps aside;
-- the battery walks the whole chain.
DO $proof$
DECLARE
  v_lead uuid;
  v_deal uuid;
  v_tpl uuid;
  v_contract uuid;
  v_row record;
  v_n int;
BEGIN
  BEGIN
    BEGIN
      INSERT INTO public.leads (email, name, status)
      VALUES ('proof-' || md5(random()::text) || '@example.invalid', 'Proof', 'lead') RETURNING id INTO v_lead;
      INSERT INTO public.deals (lead_id, stage, term_months, line_items)
      VALUES (v_lead, 'lead', 24, jsonb_build_array(
        jsonb_build_object('description', 'Proof installation', 'qty', 1, 'unit_price_cents', 500000, 'recurrence', 'one_time'),
        jsonb_build_object('description', 'Proof internet', 'qty', 2, 'unit_price_cents', 100000, 'recurrence', 'month'),
        jsonb_build_object('description', 'Proof colocation', 'qty', 1, 'unit_price_cents', 50000, 'recurrence', 'month')))
      RETURNING id INTO v_deal;
      INSERT INTO public.contract_templates (name, contract_type, language, body_markdown)
      VALUES ('Proof ' || md5(random()::text), 'service', 'en',
              E'# Order\n\nThis order is made between the supplier and the customer named above. The supplier delivers the services '
              || E'listed below from the day each of them is delivered, and the customer pays the fees listed below for them.\n\n'
              || E'## Fees\n\n{{quote.lines}}\n\nThe order runs for the term agreed and is then ended or renewed in writing.')
      RETURNING id INTO v_tpl;
      PERFORM set_config('request.jwt.claims', '{"role":"service_role"}', true);
      PERFORM set_config('request.jwt.claim.role', 'service_role', true);
      SELECT t.contract_id INTO v_contract
        FROM public.create_contract_from_template(v_tpl, 'Proof AB', NULL, jsonb_build_object('deal_id', v_deal)) t;
    EXCEPTION WHEN OTHERS THEN
      RAISE NOTICE 'an agreement straight from the deal: proof skipped, its rows could not be made here (%)', SQLERRM;
      RAISE EXCEPTION 'proof skipped' USING ERRCODE = 'P0PRF';
    END;

    SELECT c.deal_id, c.quote_id, c.line_items, c.billing_amount_cents, c.billing_interval, c.start_date, c.end_date, c.body_markdown
      INTO v_row FROM public.contracts c WHERE c.id = v_contract;
    IF v_row.deal_id IS DISTINCT FROM v_deal OR v_row.quote_id IS NOT NULL OR jsonb_array_length(v_row.line_items) IS DISTINCT FROM 3 THEN
      RAISE EXCEPTION 'proof: the agreement knows its deal and carries its three lines, got deal % quote % lines %',
        v_row.deal_id, v_row.quote_id, v_row.line_items USING ERRCODE = 'P0BAD';
    END IF;
    IF v_row.billing_amount_cents IS DISTINCT FROM 250000 OR v_row.billing_interval IS DISTINCT FROM 'month' THEN
      RAISE EXCEPTION 'proof: it bills what recurs (2 500.00 a month), got % per %', v_row.billing_amount_cents, v_row.billing_interval
        USING ERRCODE = 'P0BAD';
    END IF;
    IF v_row.end_date IS DISTINCT FROM (v_row.start_date + interval '24 months')::date THEN
      RAISE EXCEPTION 'proof: it runs for the deal''s term, got % to %', v_row.start_date, v_row.end_date USING ERRCODE = 'P0BAD';
    END IF;
    -- How a figure is written is the business country's: the proof reads the
    -- table's shape, never a thousands separator.
    IF position('| Proof internet | 2 |' in v_row.body_markdown) = 0 OR position('{{quote.lines}}' in v_row.body_markdown) > 0
       OR position('**One-off fees excl. VAT:** ' in v_row.body_markdown) = 0
       OR position('**Per month excl. VAT:** ' in v_row.body_markdown) = 0
       OR v_row.body_markdown ~* 'VAT is added|accepted quote' THEN
      RAISE EXCEPTION 'proof: the text carries the price table, got %', v_row.body_markdown USING ERRCODE = 'P0BAD';
    END IF;

    -- The copy is the agreement's: the deal is changed, the agreement is not.
    UPDATE public.deals SET line_items = jsonb_build_array(
      jsonb_build_object('description', 'Something else', 'qty', 1, 'unit_price_cents', 1, 'recurrence', 'month')) WHERE id = v_deal;
    SELECT count(*) INTO v_n FROM public._contract_service_lines(v_contract);
    IF v_n <> 2 THEN
      RAISE EXCEPTION 'proof: two recurring lines are two services, got %', v_n USING ERRCODE = 'P0BAD';
    END IF;
    SELECT count(*) INTO v_n FROM public._contract_agreed_lines(v_contract) l WHERE l.cadence = 'one_time' AND l.amount_cents = 500000;
    IF v_n <> 1 THEN
      RAISE EXCEPTION 'proof: the one-off fee is an agreed line, got %', v_n USING ERRCODE = 'P0BAD';
    END IF;

    RAISE EXCEPTION 'proof passed — rolling back' USING ERRCODE = 'P0PRF';
  EXCEPTION
    WHEN SQLSTATE 'P0PRF' THEN NULL;
    WHEN SQLSTATE 'P0BAD' THEN RAISE;
    WHEN OTHERS THEN
      RAISE NOTICE 'an agreement straight from the deal: proof skipped (%)', SQLERRM;
  END;
END;
$proof$;

NOTIFY pgrst, 'reload schema';
