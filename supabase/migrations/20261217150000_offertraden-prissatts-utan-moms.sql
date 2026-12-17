-- ============================================================================
-- A quote line is priced without tax, whoever wrote the quote (2026-12-17).
--
-- A quote keeps its lines in one of two places: the quote_items table (an
-- agent, a quote made from a deal or a template) or quotes.line_items (written
-- by hand in the admin). The customer's page showed a line as
-- "1 × 16 500 kr / month" with the line's amount to the right — and for a
-- table line that amount was line_total_cents, WITH tax: 20 625 kr beside a
-- unit price of 16 500 kr, with nothing saying why. A hand-written quote showed
-- 16 500 kr. Same quote, two answers, depending on who wrote it.
--
-- The line's amount is now the line before tax (line_subtotal_cents) for both.
-- Subtotal, tax and total under the lines are unchanged: tax is told once.
-- The quote mail and the signature read the same rule (_shared/quote-lines.ts);
-- a signature taken from now on is stamped sha256-quote-v4, so a v3 digest —
-- taken over the amount with tax for a table quote — is never read as one.
--
-- Idempotent.
-- ============================================================================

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
  -- amount (after discount, before tax) the table stores precomputed.
  SELECT COALESCE(jsonb_agg(jsonb_build_object(
    'id', qi.id, 'description', qi.description, 'quantity', qi.quantity,
    'unit', qi.unit, 'unit_price_cents', qi.unit_price_cents,
    -- The line before tax, as the admin-composed branch below computes it:
    -- tax is told once, in the sums under the lines.
    'line_total_cents', qi.line_subtotal_cents,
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

COMMENT ON COLUMN public.quote_signatures.content_hash IS
  'SHA-256 of the quote as the customer read it, computed at signing by the quote-sign edge function. '
  'Format is ''<alg>:<hex>''. alg=sha256-quote-v4: the digest covers every line with its price, discount and '
  'billing period, and the contract term; a line''s amount is before tax. alg=sha256-quote-v3: the same '
  'coverage, but for a quote whose lines were in quote_items the line''s amount was the one with tax (the page '
  'showed that). alg=sha256-quote-v2: the lines with their prices, not the period or the term (the page did not '
  'show them). A bare 64-character hex: recorded before the lines were covered. Never recomputed.';

-- Proof, rolled back: a table line with a discount and 25 % tax is shown before
-- tax, and the lines add up to the subtotal the page prints under them.
DO $proof$
DECLARE
  v jsonb;
  v_token text := 'proof-token-' || md5(random()::text) || md5(random()::text);
  v_id uuid;
BEGIN
  BEGIN
    INSERT INTO public.quotes (quote_number, status, accept_token, tax_rate)
    VALUES ('PROOF-' || left(md5(random()::text), 8), 'sent', v_token, 0.25)
    RETURNING id INTO v_id;
    INSERT INTO public.quote_items (quote_id, position, description, quantity, unit_price_cents, discount_pct, tax_rate_pct)
    VALUES (v_id, 0, 'Proof line', 2, 100000, 10, 25);
    v := public.get_public_quote(v_token);
    IF v->'items'->0->>'line_total_cents' IS DISTINCT FROM '180000' THEN
      RAISE EXCEPTION 'proof: a table line is shown before tax (2 x 1 000,00 less 10 %% = 180000), got %', v->'items'->0
        USING ERRCODE = 'P0BAD';
    END IF;
    IF (v->'quote'->>'subtotal_cents')::bigint IS DISTINCT FROM 180000 OR (v->'quote'->>'total_cents')::bigint IS DISTINCT FROM 225000 THEN
      RAISE EXCEPTION 'proof: the sums under the lines keep the tax (180000 + 45000 = 225000), got %', v->'quote'
        USING ERRCODE = 'P0BAD';
    END IF;
    RAISE EXCEPTION 'proof passed — rolling back' USING ERRCODE = 'P0PRF';
  EXCEPTION
    WHEN SQLSTATE 'P0PRF' THEN NULL;
    WHEN undefined_table OR undefined_column OR undefined_object THEN
      RAISE NOTICE 'quote line before tax: proof skipped here (%)', SQLERRM;
  END;
END $proof$;

NOTIFY pgrst, 'reload schema';
