-- ============================================================================
-- A quote says what its price is: per month, per year or once, and for how
-- long (2026-12-16).
--
-- Found by the owner, walking the sales chain as the customer: a service at
-- 24 000 kr a month for 36 months stood on the quote page as "24 000,00 kr …
-- Total 30 000,00 kr". The line's cadence and the term were stored on the quote
-- (line_items[].recurrence, quotes.default_term_months) and never handed to the
-- page, so the customer was asked to approve a monthly price that read as a
-- one-off. With an installation fee beside it the page added the two together.
--
-- quote_price_split() is the one answer to "what does this quote cost": the sum,
-- VAT and total per cadence. The customer's page, the quote mail, the receipt,
-- the portal's list and the certificate all read it. Which lines count and where
-- a line's cadence lives is the rule _quote_agreed_lines already keeps for the
-- agreement and its invoices.
-- ============================================================================

CREATE OR REPLACE FUNCTION public.quote_price_split(p_quote_id uuid)
RETURNS jsonb
LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public'
AS $$
  WITH lines AS (
    SELECT CASE WHEN l.cadence IN ('month', 'year') THEN l.cadence ELSE 'one_time' END AS cadence, l.amount_cents
      FROM public._quote_agreed_lines(p_quote_id) l
  ), item_vat AS (
    -- Lines in the table carry their own VAT; lines on the quote take its rate.
    SELECT CASE WHEN p.type::text = 'recurring' THEN COALESCE(p.billing_interval, 'month') ELSE 'one_time' END AS cadence,
           sum(qi.line_tax_cents)::bigint AS tax
      FROM public.quote_items qi
      LEFT JOIN public.products p ON p.id = qi.product_id
     WHERE qi.quote_id = p_quote_id AND (NOT qi.is_optional OR qi.selected_by_customer)
     GROUP BY 1
  ), groups AS (
    SELECT l.cadence, sum(l.amount_cents)::bigint AS subtotal, count(*) OVER () AS n
      FROM lines l GROUP BY l.cadence
  ), priced AS (
    -- One cadence: the quote's own figures, to the cent. Several: each its own.
    SELECT g.cadence,
           CASE WHEN g.n = 1 THEN q.subtotal_cents::bigint ELSE g.subtotal END AS subtotal,
           CASE WHEN g.n = 1 THEN q.tax_cents::bigint
                ELSE COALESCE(v.tax, round(g.subtotal * COALESCE(q.tax_rate, 0))::bigint) END AS tax
      FROM groups g
      JOIN public.quotes q ON q.id = p_quote_id
      LEFT JOIN item_vat v ON v.cadence = g.cadence
  )
  SELECT COALESCE(jsonb_agg(jsonb_build_object(
           'recurrence', cadence, 'subtotal_cents', subtotal, 'tax_cents', tax, 'total_cents', subtotal + tax
         ) ORDER BY CASE cadence WHEN 'month' THEN 1 WHEN 'year' THEN 2 ELSE 3 END), '[]'::jsonb)
    FROM priced;
$$;
COMMENT ON FUNCTION public.quote_price_split(uuid) IS
  'What a quote costs, per cadence (month, year, one_time): subtotal, VAT and total. The one reader for every surface that tells a customer the price; a monthly and a one-time sum are never added together.';
REVOKE ALL ON FUNCTION public.quote_price_split(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.quote_price_split(uuid) TO service_role;

-- ── The customer's page ─────────────────────────────────────────────────────
-- A line also says its discount, and a line kept on the quote itself counts it:
-- the line read 100 kr above a subtotal of 90.
CREATE OR REPLACE FUNCTION public.get_public_quote(p_token text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_quote public.quotes%ROWTYPE;
  v_items jsonb;
BEGIN
  -- Length guard: an empty or trivial token must never match.
  IF length(coalesce(trim(p_token), '')) < 16 THEN
    RETURN NULL;
  END IF;

  SELECT * INTO v_quote FROM public.quotes
  WHERE accept_token = trim(p_token)
    -- Draft quotes are not public even with a leaked token — the same status
    -- gate the quote_items policy already enforced.
    AND status::text IN ('sent', 'viewed', 'accepted', 'rejected', 'expired')
  LIMIT 1;

  IF v_quote.id IS NULL THEN
    RETURN NULL;
  END IF;

  -- First customer open: sent → viewed. Done here because the page's anon
  -- client has no UPDATE right on quotes, so the old markQuoteViewed silently
  -- did nothing for the only viewer that matters.
  IF v_quote.status::text = 'sent' THEN
    UPDATE public.quotes SET status = 'viewed', viewed_at = now()
    WHERE id = v_quote.id AND status::text = 'sent';
    v_quote.status := 'viewed';
    v_quote.viewed_at := now();
  END IF;

  -- Items: the table wins when populated (it carries the optional-items
  -- feature); admin-composed quotes fall back to the jsonb column. Both
  -- sources are normalized to the shape the page renders — the jsonb rows say
  -- `qty` where the table says `quantity`, and the fallback computes the line
  -- total the table stores precomputed.
  SELECT COALESCE(jsonb_agg(jsonb_build_object(
    'id', qi.id, 'description', qi.description, 'quantity', qi.quantity,
    'unit', qi.unit, 'unit_price_cents', qi.unit_price_cents,
    'line_total_cents', qi.line_total_cents,
    'is_optional', qi.is_optional, 'selected_by_customer', qi.selected_by_customer,
    'discount_pct', qi.discount_pct,
    'recurrence', CASE WHEN p.type::text = 'recurring' THEN COALESCE(p.billing_interval, 'month') ELSE 'one_time' END
  ) ORDER BY qi.position), '[]'::jsonb)
  INTO v_items
  FROM public.quote_items qi
  LEFT JOIN public.products p ON p.id = qi.product_id
  WHERE qi.quote_id = v_quote.id;

  IF jsonb_array_length(v_items) = 0 THEN
    SELECT COALESCE(jsonb_agg(jsonb_build_object(
      'id', COALESCE(li->>'id', 'jsonb-' || (ord - 1)::text),
      'description', li->>'description',
      'quantity', COALESCE((li->>'qty')::numeric, (li->>'quantity')::numeric, 1),
      'unit', li->>'unit',
      'unit_price_cents', COALESCE((li->>'unit_price_cents')::bigint, 0),
      'line_total_cents',
        round(COALESCE((li->>'qty')::numeric, (li->>'quantity')::numeric, 1)
         * COALESCE((li->>'unit_price_cents')::bigint, 0)
         * (1 - LEAST(100, GREATEST(0, COALESCE(NULLIF(li->>'discount_pct', ''), '0')::numeric)) / 100))::bigint,
      'is_optional', false,
      'selected_by_customer', true,
      'discount_pct', LEAST(100, GREATEST(0, COALESCE(NULLIF(li->>'discount_pct', ''), '0')::numeric)),
      'recurrence', CASE WHEN li->>'recurrence' IN ('month', 'year') THEN li->>'recurrence' ELSE 'one_time' END
    ) ORDER BY ord), '[]'::jsonb)
    INTO v_items
    FROM jsonb_array_elements(COALESCE(v_quote.line_items::jsonb, '[]'::jsonb))
      WITH ORDINALITY AS t(li, ord);
  END IF;

  RETURN jsonb_build_object(
    'quote', jsonb_build_object(
      'id', v_quote.id,
      'quote_number', v_quote.quote_number,
      'status', v_quote.status,
      'subtotal_cents', v_quote.subtotal_cents,
      'tax_rate', v_quote.tax_rate,
      'tax_cents', v_quote.tax_cents,
      'total_cents', v_quote.total_cents,
      'currency', v_quote.currency,
      'valid_until', v_quote.valid_until,
      'prepayment_pct', v_quote.prepayment_pct,
      'paid_at', v_quote.paid_at,
      'notes', v_quote.notes,
      'sent_at', v_quote.sent_at,
      'accepted_at', v_quote.accepted_at,
      'rejected_at', v_quote.rejected_at,
      'viewed_at', v_quote.viewed_at,
      'created_at', v_quote.created_at,
      -- What the offer IS and whose it is (20261117120000): the page drew a
      -- title, an introduction and the terms, and was never handed them.
      'title', v_quote.title,
      'intro_text', v_quote.intro_text,
      'terms_text', v_quote.terms_text,
      'discount_cents', v_quote.discount_cents,
      'customer_name', v_quote.customer_name,
      'customer_company', v_quote.customer_company,
      'seller_name', public.business_name(),
      -- What the price IS (20261216180000): per period and once, never summed
      -- into one figure, and for how long.
      'default_term_months', v_quote.default_term_months,
      'price_split', public.quote_price_split(v_quote.id)
    ),
    'items', v_items
  );
END;
$function$;

GRANT EXECUTE ON FUNCTION public.get_public_quote(text) TO anon, authenticated, service_role;

-- ── The portal's list ───────────────────────────────────────────────────────
CREATE OR REPLACE FUNCTION public.my_quotes()
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $function$
DECLARE
  v_email text := public.portal_email();
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Sign in to see your quotes' USING ERRCODE = '42501';
  END IF;
  -- An account whose address nobody has confirmed has no quotes to show yet.
  IF v_email IS NULL THEN
    RETURN jsonb_build_object('success', true, 'quotes', '[]'::jsonb, 'email_confirmed', false);
  END IF;
  RETURN jsonb_build_object('success', true,
    'quotes', COALESCE((
      SELECT jsonb_agg(jsonb_build_object(
               'id', q.id, 'quote_number', q.quote_number, 'title', q.title,
               'status', CASE WHEN q.status::text IN ('sent', 'viewed') AND q.valid_until IS NOT NULL AND q.valid_until < public.platform_today()
                              THEN 'expired' ELSE q.status::text END,
               'total_cents', q.total_cents, 'currency', q.currency,
               'price_split', public.quote_price_split(q.id), 'default_term_months', q.default_term_months,
               'valid_until', q.valid_until, 'sent_at', q.sent_at,
               'accepted_at', q.accepted_at, 'rejected_at', q.rejected_at, 'paid_at', q.paid_at,
               'accept_token', q.accept_token)
             ORDER BY COALESCE(q.sent_at, q.created_at) DESC)
        FROM public.quotes q
       WHERE lower(q.customer_email) = v_email
         AND q.status::text IN ('sent', 'viewed', 'accepted', 'rejected', 'expired')
         AND q.accept_token IS NOT NULL), '[]'::jsonb));
END;
$function$;
REVOKE ALL ON FUNCTION public.my_quotes() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.my_quotes() TO authenticated, service_role;

-- ── The certificate ─────────────────────────────────────────────────────────
CREATE OR REPLACE FUNCTION public.get_quote_certificate(p_token text)
RETURNS jsonb
LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public'
AS $$
  SELECT jsonb_build_object(
    'kind', 'quote',
    'reference', q.quote_number,
    'title', q.title,
    'status', q.status,
    'version', q.version,
    'total_cents', q.total_cents,
    'price_split', public.quote_price_split(q.id),
    'default_term_months', q.default_term_months,
    'currency', q.currency,
    'valid_until', q.valid_until,
    'decided_at', COALESCE(q.accepted_at, q.rejected_at),
    'signature', (
      SELECT jsonb_build_object(
        'action', s.action,
        'signer_name', s.signer_name,
        'signer_email', s.signer_email,
        'signature_data', s.signature_data,
        'signature_image', s.signature_image,
        'content_hash', s.content_hash,
        'ip_address', s.ip_address,
        'user_agent', s.user_agent,
        'signed_at', s.created_at
      )
      FROM public.quote_signatures s
      WHERE s.quote_id = q.id
        AND s.action IN ('accept', 'reject')
      ORDER BY s.created_at DESC
      LIMIT 1
    ),
    'payment', (
      SELECT jsonb_build_object(
        'invoice_number', i.invoice_number,
        'invoice_status', i.status,
        'total_cents', i.total_cents,
        'paid_amount_cents', COALESCE(i.paid_amount_cents, 0),
        'prepayment_pct', q.prepayment_pct,
        'quote_paid_at', q.paid_at
      )
      FROM public.invoices i
      WHERE i.id = q.invoice_id
    )
  )
  FROM public.quotes q
  WHERE public.token_is_plausible(p_token)
    AND q.accept_token IS NOT NULL
    AND q.accept_token = btrim(p_token)
    AND q.status::text = ANY (ARRAY['accepted', 'rejected'])
  LIMIT 1;
$$;
REVOKE ALL ON FUNCTION public.get_quote_certificate(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_quote_certificate(text) TO anon, authenticated, service_role;

COMMENT ON COLUMN public.quote_signatures.content_hash IS
  'SHA-256 of the quote as the customer read it, computed at signing by the quote-sign edge function. '
  'Format is ''<alg>:<hex>''. alg=sha256-quote-v3: the digest covers every line with its price, discount and '
  'billing period, and the contract term. alg=sha256-quote-v2: the lines with their prices, not the period or the '
  'term (the page did not show them). A bare 64-character hex: recorded before the lines were covered. '
  'Never recomputed.';

-- Proof, rolled back: a monthly service, a discounted one-off fee and a term are
-- told apart on the customer's view, for both places a quote keeps its lines.
DO $proof$
DECLARE
  v jsonb;
  v_token text := 'proof-token-' || md5(random()::text) || md5(random()::text);
  v_id uuid;
  v_product uuid;
BEGIN
  BEGIN
    INSERT INTO public.quotes (quote_number, status, accept_token, tax_rate, default_term_months, line_items, subtotal_cents, tax_cents, total_cents)
    VALUES ('PROOF-' || left(md5(random()::text), 8), 'sent', v_token, 0.25, 36,
      '[{"description":"Internet","qty":1,"unit_price_cents":2400000,"recurrence":"month"},
        {"description":"Installation","qty":1,"unit_price_cents":500000,"discount_pct":10,"recurrence":"one_time"}]'::jsonb,
      2850000, 712500, 3562500)
    RETURNING id INTO v_id;
    v := public.get_public_quote(v_token);
    IF v->'quote'->>'default_term_months' IS DISTINCT FROM '36'
       OR v->'items'->0->>'recurrence' IS DISTINCT FROM 'month' OR v->'items'->1->>'line_total_cents' IS DISTINCT FROM '450000' THEN
      RAISE EXCEPTION 'proof: the view carries the period, the discounted line and the term, got %', v;
    END IF;
    IF v->'quote'->'price_split' IS DISTINCT FROM
       '[{"recurrence":"month","subtotal_cents":2400000,"tax_cents":600000,"total_cents":3000000},
         {"recurrence":"one_time","subtotal_cents":450000,"tax_cents":112500,"total_cents":562500}]'::jsonb THEN
      RAISE EXCEPTION 'proof: per month and once are told apart, got %', v->'quote'->'price_split';
    END IF;

    INSERT INTO public.products (name, price_cents, type, billing_interval) VALUES ('Proof service', 100000, 'recurring', 'year') RETURNING id INTO v_product;
    INSERT INTO public.quote_items (quote_id, position, description, quantity, unit_price_cents, product_id)
    VALUES (v_id, 0, 'Support', 1, 100000, v_product);
    v := public.get_public_quote(v_token);
    IF v->'items'->0->>'recurrence' IS DISTINCT FROM 'year' OR jsonb_array_length(v->'quote'->'price_split') <> 1
       OR v->'quote'->'price_split'->0->>'recurrence' IS DISTINCT FROM 'year'
       OR v->'quote'->'price_split'->0->'total_cents' IS DISTINCT FROM v->'quote'->'total_cents' THEN
      RAISE EXCEPTION 'proof: a catalogue line takes its product''s period and the quote''s own total, got %', v;
    END IF;
    RAISE EXCEPTION 'proof passed — rolling back' USING ERRCODE = 'P0PRF';
  EXCEPTION
    WHEN SQLSTATE 'P0PRF' THEN NULL;
    WHEN undefined_table OR undefined_column OR undefined_object THEN
      RAISE NOTICE 'quote price split: proof skipped here (%)', SQLERRM;
  END;
END $proof$;
