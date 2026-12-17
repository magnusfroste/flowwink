-- En tjänst per orderrad, med produkt och variant (2026-12-15).
--
-- Ett avtal födde EN tjänst: avtalets titel som namn, alla månadsavgifter i en
-- klump, ingen produkt. Såldes internet och colocation i samma order kunde
-- kunden inte anmäla ett ärende på den ena, och tjänsterna kunde inte levereras
-- var för sig. Varianten fanns på produkten men inte på offertraden.
--
-- Avtalet fakturerar som förut (generate_contract_invoice): tjänsterna är vad
-- kunden har, avtalets belopp är vad som faktureras, och de två ska stämma.
-- Befintliga tjänster rörs inte. Idempotent.

-- ── 1. Varianten på raden ───────────────────────────────────────────────────
ALTER TABLE public.quote_items
  ADD COLUMN IF NOT EXISTS variant_id uuid REFERENCES public.product_variants(id) ON DELETE SET NULL;

ALTER TABLE public.subscriptions
  ADD COLUMN IF NOT EXISTS variant_id uuid REFERENCES public.product_variants(id) ON DELETE SET NULL,
  -- Which of the agreement's services this is, 1 upwards. A service born before
  -- this, or from an agreement that is one service, is number 1.
  ADD COLUMN IF NOT EXISTS contract_line integer NOT NULL DEFAULT 1;

-- One service per agreement becomes one per line of it.
CREATE UNIQUE INDEX IF NOT EXISTS subscriptions_contract_line_uniq
  ON public.subscriptions(contract_id, contract_line) WHERE contract_id IS NOT NULL;
DROP INDEX IF EXISTS public.subscriptions_contract_id_uniq;

-- ── 2. Offertens tjänster ───────────────────────────────────────────────────
-- The recurring lines of what was agreed, one row each. Which lines count and
-- where a line's cadence lives is the same as in _quote_recurring_fee.
-- A product or variant that has been deleted since reads as none.
CREATE OR REPLACE FUNCTION public._quote_service_lines(p_quote_id uuid)
RETURNS TABLE (line integer, name text, quantity numeric, amount_cents bigint, billing_interval text, product_id uuid, variant_id uuid)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public'
AS $$
  WITH items AS (
    SELECT row_number() OVER (ORDER BY qi.position, qi.created_at, qi.id) AS n, qi.description, qi.quantity,
           qi.line_subtotal_cents::numeric AS cents, qi.product_id, qi.variant_id,
           CASE WHEN p.type::text = 'recurring' THEN COALESCE(p.billing_interval, 'month') ELSE 'one_time' END AS cadence
      FROM public.quote_items qi
      LEFT JOIN public.products p ON p.id = qi.product_id
     WHERE qi.quote_id = p_quote_id AND (NOT qi.is_optional OR qi.selected_by_customer)
  ), lines AS (
    SELECT n, description, quantity, cents, cadence, product_id, variant_id FROM items
    UNION ALL
    SELECT e.n, e.li->>'description', l.q,
           round(l.q * COALESCE(NULLIF(e.li->>'unit_price_cents', ''), '0')::numeric
                 * (1 - LEAST(100, GREATEST(0, COALESCE(NULLIF(e.li->>'discount_pct', ''), '0')::numeric)) / 100)),
           e.li->>'recurrence', p.id, v.id
      FROM public.quotes q
      CROSS JOIN LATERAL jsonb_array_elements(
        CASE WHEN jsonb_typeof(q.line_items) = 'array' THEN q.line_items ELSE '[]'::jsonb END) WITH ORDINALITY AS e(li, n)
      CROSS JOIN LATERAL (SELECT COALESCE(NULLIF(e.li->>'qty', ''), NULLIF(e.li->>'quantity', ''), '1')::numeric AS q) l
      LEFT JOIN public.products p ON p.id::text = e.li->>'product_id'
      LEFT JOIN public.product_variants v ON v.id::text = e.li->>'variant_id' AND v.product_id = p.id
     WHERE q.id = p_quote_id AND NOT EXISTS (SELECT 1 FROM items)
  )
  SELECT row_number() OVER (ORDER BY l.n)::integer,
         NULLIF(left(btrim(split_part(btrim(COALESCE(l.description, ''), E' \t\r\n'), E'\n', 1), E' \t\r'), 200), ''),
         l.quantity, l.cents::bigint, l.cadence, l.product_id, l.variant_id
    FROM lines l WHERE l.cadence IN ('month', 'year');
$$;
REVOKE ALL ON FUNCTION public._quote_service_lines(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public._quote_service_lines(uuid) TO service_role;

-- ── 3. Signaturen föder en tjänst per rad ───────────────────────────────────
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

  -- The quote's lines, when they add up to what the agreement bills: compared
  -- per month, so a monthly fee billed by the quarter still reads as its lines.
  -- An agreement whose amount was renegotiated has no price per line to give, so
  -- several lines stay one service at the agreement's own price. One line is
  -- that service whatever it costs.
  v_bill_months := CASE v_interval WHEN 'month' THEN 1 WHEN 'quarter' THEN 3 WHEN 'year' THEN 12 END * v_count;
  IF c.quote_id IS NOT NULL THEN
    SELECT count(*), sum(CASE l.billing_interval WHEN 'year' THEN l.amount_cents / 12.0 ELSE l.amount_cents END)
      INTO v_lines, v_fee_per_month
      FROM public._quote_service_lines(c.quote_id) l;
    IF v_lines > 0 AND NOT COALESCE(
         c.billing_amount_cents IS NOT NULL
         AND abs(c.billing_amount_cents::numeric / v_bill_months - v_fee_per_month) < v_lines
         AND (SELECT upper(COALESCE(q.currency, c.currency)) = upper(c.currency) FROM public.quotes q WHERE q.id = c.quote_id), false) THEN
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
      FROM public._quote_service_lines(c.quote_id) l WHERE v_lines > 0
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
-- Called at the signature (contract-sign) and by the repair door below, never by a session.
REVOKE ALL ON FUNCTION public.create_subscription_from_contract(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.create_subscription_from_contract(uuid) TO service_role;

-- ── 4. Reparationsdörren säger vilka de är ──────────────────────────────────
CREATE OR REPLACE FUNCTION public.create_service_from_signed_contract(p_contract_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $fn$
DECLARE
  v_signed timestamptz; v_status text; v_existed boolean; v_sub uuid;
BEGIN
  IF NOT (auth.role() = 'service_role' OR public.can_access_module(auth.uid(), 'contracts')) THEN
    RAISE EXCEPTION 'Creating a service from a contract requires the contracts module' USING ERRCODE = '42501';
  END IF;
  SELECT c.signed_at, c.status::text INTO v_signed, v_status FROM public.contracts c WHERE c.id = p_contract_id;
  IF NOT FOUND THEN RAISE EXCEPTION 'Contract % not found', p_contract_id; END IF;
  IF v_signed IS NULL OR v_status <> 'active' THEN
    RAISE EXCEPTION 'Contract % is % and % — a service is born from a SIGNED, active contract only',
      p_contract_id, v_status, CASE WHEN v_signed IS NULL THEN 'unsigned' ELSE 'signed' END;
  END IF;
  v_existed := EXISTS (SELECT 1 FROM public.subscriptions WHERE contract_id = p_contract_id);
  v_sub := public.create_subscription_from_contract(p_contract_id);
  RETURN jsonb_build_object('success', true, 'subscription_id', v_sub, 'already_existed', v_existed,
    'services', (SELECT jsonb_agg(jsonb_build_object('subscription_id', s.id, 'name', s.product_name, 'status', s.status,
                          'amount_cents', s.unit_amount_cents, 'billing_interval', s.billing_interval) ORDER BY s.contract_line)
                   FROM public.subscriptions s WHERE s.contract_id = p_contract_id));
END $fn$;

NOTIFY pgrst, 'reload schema';
