-- Den levererade tjänsten faktureras, en rad per tjänst (2026-12-15).
--
-- Avtalet kunde fakturera, men ingenting startade det: någon fick slå på
-- fakturering och skriva ett datum på avtalet, och leveransen visste inget om
-- det. Fakturan hade EN rad med avtalets titel, saknade kundens bolag (och
-- därmed organisationsnumret i fakturaunderlaget), engångsavgifterna i offerten
-- fakturerades aldrig, och fakturan märktes "skickad" utan att mejlas.
--
-- Nu: leveransen startar faktureringen. En rad per levererad tjänst, från dess
-- leveransdag. Engångsavgifterna på första fakturan. contract.invoiced på bussen,
-- så att kunden får mejlet vem som än skapar fakturan.
--
-- Det avtalet kostar är avtalets belopp, inte tjänsternas. Avtal utan tjänster
-- faktureras som förut, och det som redan faktureras fortsätter. Idempotent.

-- ── 1. Vad raden vet ────────────────────────────────────────────────────────
ALTER TABLE public.subscriptions
  -- The day the customer got the service. Null: not delivered, or delivered before this was kept.
  ADD COLUMN IF NOT EXISTS delivered_on date,
  -- The agreement's invoices cover the service up to (not including) this day.
  ADD COLUMN IF NOT EXISTS billed_through date;
ALTER TABLE public.invoices
  -- When the customer was e-mailed the invoice. Claimed before the send, given back when nothing went out.
  ADD COLUMN IF NOT EXISTS emailed_at timestamptz;

-- What an agreement already bills goes on as it was, delivered or not.
UPDATE public.subscriptions s SET billed_through = c.billing_next_date
  FROM public.contracts c
 WHERE c.id = s.contract_id AND s.provider = 'contract' AND s.billed_through IS NULL
   AND c.billing_last_invoice_id IS NOT NULL AND c.billing_next_date IS NOT NULL
   AND s.status::text NOT IN ('canceled', 'incomplete_expired');

UPDATE public.invoices i SET emailed_at = a.at
  FROM (SELECT entity_id::text AS id, max(created_at) AS at FROM public.audit_logs WHERE action = 'invoice.email_sent' GROUP BY 1) a
 WHERE a.id = i.id::text AND i.emailed_at IS NULL;

-- The repair door on an agreement that already bills: its service joins what is running.
CREATE OR REPLACE FUNCTION public.service_joins_a_billing_agreement()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $$
BEGIN
  SELECT c.billing_next_date INTO NEW.billed_through FROM public.contracts c
   WHERE c.id = NEW.contract_id AND c.billing_last_invoice_id IS NOT NULL;
  RETURN NEW;
END;
$$;
REVOKE ALL ON FUNCTION public.service_joins_a_billing_agreement() FROM PUBLIC, anon, authenticated;
DROP TRIGGER IF EXISTS service_joins_a_billing_agreement_trg ON public.subscriptions;
CREATE TRIGGER service_joins_a_billing_agreement_trg
  BEFORE INSERT ON public.subscriptions
  FOR EACH ROW WHEN (NEW.provider = 'contract' AND NEW.contract_id IS NOT NULL AND NEW.billed_through IS NULL)
  EXECUTE FUNCTION public.service_joins_a_billing_agreement();

-- ── 2. Offertens rader, en gång ─────────────────────────────────────────────
-- Every agreed line with its cadence. Which lines count and where a line's
-- cadence lives is the same as in _quote_recurring_fee.
-- A product or variant that has been deleted since reads as none.
CREATE OR REPLACE FUNCTION public._quote_agreed_lines(p_quote_id uuid)
RETURNS TABLE (n bigint, name text, quantity numeric, amount_cents bigint, cadence text, product_id uuid, variant_id uuid)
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
  SELECT l.n,
         NULLIF(left(btrim(split_part(btrim(COALESCE(l.description, ''), E' \t\r\n'), E'\n', 1), E' \t\r'), 200), ''),
         l.quantity, l.cents::bigint, COALESCE(l.cadence, 'one_time'), l.product_id, l.variant_id
    FROM lines l;
$$;
REVOKE ALL ON FUNCTION public._quote_agreed_lines(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public._quote_agreed_lines(uuid) TO service_role;

-- The recurring ones: the services.
CREATE OR REPLACE FUNCTION public._quote_service_lines(p_quote_id uuid)
RETURNS TABLE (line integer, name text, quantity numeric, amount_cents bigint, billing_interval text, product_id uuid, variant_id uuid)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public'
AS $$
  SELECT row_number() OVER (ORDER BY l.n)::integer, l.name, l.quantity, l.amount_cents, l.cadence, l.product_id, l.variant_id
    FROM public._quote_agreed_lines(p_quote_id) l WHERE l.cadence IN ('month', 'year');
$$;
REVOKE ALL ON FUNCTION public._quote_service_lines(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public._quote_service_lines(uuid) TO service_role;

-- ── 3. Vad nästa faktura innehåller ─────────────────────────────────────────
CREATE OR REPLACE FUNCTION public._billing_months(p_interval text, p_count integer)
RETURNS numeric LANGUAGE sql IMMUTABLE SET search_path TO 'public'
AS $$
  SELECT GREATEST(COALESCE(p_count, 1), 1)
         * CASE lower(COALESCE(p_interval, 'month')) WHEN 'week' THEN 12 / 52.0 WHEN 'quarter' THEN 3 WHEN 'year' THEN 12 ELSE 1 END;
$$;

-- The lines of the invoice an agreement is due for on p_today; none when nothing is due.
-- One reader for the invoice, the preview and the sweeps.
--
-- · A service awaiting delivery is not invoiced. One delivered is invoiced from
--   its delivery day: part of a period by the day, on the next invoice — or on
--   one of its own when the next is more than a month away.
-- · Each service has its own price while those prices add up to the agreement's
--   amount (ended services counted or not). Where somebody has agreed on another
--   amount, that amount is shared out in proportion.
-- · The quote's one-off fees are on the agreement's first invoice, unless the
--   quote was invoiced by itself or has no recurring line to tell them from.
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

  IF v_first AND v_due AND c.quote_id IS NOT NULL THEN
    RETURN QUERY
      SELECT NULL::uuid, COALESCE(l.name, c.title) || CASE WHEN l.quantity > 1 THEN ' × ' || trim_scale(l.quantity)::text ELSE '' END,
             l.amount_cents, NULL::date
        FROM public.quotes q CROSS JOIN LATERAL public._quote_agreed_lines(q.id) l
       WHERE q.id = c.quote_id AND q.converted_to_invoice_id IS NULL AND q.invoice_id IS NULL
         AND upper(COALESCE(q.currency, c.currency)) = upper(c.currency)
         AND l.cadence NOT IN ('month', 'year') AND l.amount_cents <> 0
         -- A quote that names no recurring line has its fee written as a one-off: the agreement already bills it.
         AND EXISTS (SELECT 1 FROM public._quote_service_lines(q.id))
       ORDER BY l.n;
  END IF;
END;
$$;
REVOKE ALL ON FUNCTION public._contract_invoice_lines(uuid, date) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public._contract_invoice_lines(uuid, date) TO service_role;

-- ── 4. Fakturan ─────────────────────────────────────────────────────────────
CREATE OR REPLACE FUNCTION public.generate_contract_invoice(_contract_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $fn$
DECLARE
  _c public.contracts%ROWTYPE;
  _invoice_id uuid;
  _invoice_number text;
  _subtotal bigint;
  _tax bigint;
  _total bigint;
  _today date := public.platform_today();
  _next date;
  _lines jsonb;
  _services jsonb;
BEGIN
  IF NOT (auth.role() = 'service_role' OR can_access_module(auth.uid(),'invoicing')) THEN
    RAISE EXCEPTION 'Requires the invoicing module — an admin can grant it under Users → Role Permissions';
  END IF;

  SELECT * INTO _c FROM public.contracts WHERE id = _contract_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Contract % not found', _contract_id; END IF;
  IF _c.status <> 'active' THEN RAISE EXCEPTION 'Contract % is not active (status=%)', _contract_id, _c.status; END IF;
  IF NOT _c.billing_enabled THEN
    RAISE EXCEPTION 'Contract % does not have billing enabled. It starts when its first service is marked as delivered.', _contract_id;
  END IF;
  IF _c.billing_amount_cents IS NULL OR _c.billing_amount_cents <= 0 THEN
    RAISE EXCEPTION 'Contract % has no billing_amount_cents set', _contract_id;
  END IF;
  IF _c.billing_interval IS NULL THEN
    RAISE EXCEPTION 'Contract % has no billing_interval set', _contract_id;
  END IF;
  IF _c.billing_next_date IS NULL THEN
    RAISE EXCEPTION 'Contract % has no billing_next_date set', _contract_id;
  END IF;

  SELECT jsonb_agg(jsonb_build_object('description', l.description, 'quantity', 1, 'unit_price_cents', l.amount_cents, 'total_cents', l.amount_cents)),
         sum(l.amount_cents),
         jsonb_object_agg(l.subscription_id, l.covers_to) FILTER (WHERE l.subscription_id IS NOT NULL)
    INTO _lines, _subtotal, _services
    FROM public._contract_invoice_lines(_contract_id, _today) l;

  IF _lines IS NULL AND _c.billing_next_date > _today THEN
    RAISE EXCEPTION 'Contract % not due until %', _contract_id, _c.billing_next_date;
  ELSIF _lines IS NULL THEN
    RAISE EXCEPTION 'Contract % has no delivered service to invoice. Mark the service as delivered under Subscriptions.', _contract_id;
  END IF;

  _tax   := round(_subtotal * _c.billing_tax_rate)::bigint;
  _total := _subtotal + _tax;
  _next  := CASE WHEN _c.billing_next_date <= _today
                 THEN public.advance_contract_billing_date(_c.billing_next_date, _c.billing_interval, _c.billing_interval_count)
                 ELSE _c.billing_next_date END;
  _invoice_number := public.next_invoice_series_number('CTR');

  INSERT INTO public.invoices (
    invoice_number, customer_email, customer_name, status, line_items,
    subtotal_cents, tax_rate, tax_cents, total_cents, currency,
    due_date, issue_date, payment_terms, notes, sent_at, contract_id, company_id
  ) VALUES (
    _invoice_number, _c.counterparty_email, _c.counterparty_name, 'sent',
    _lines, _subtotal, _c.billing_tax_rate, _tax, _total, upper(_c.currency),
    _today + COALESCE(_c.billing_due_in_days, 30), _today, 'Net ' || COALESCE(_c.billing_due_in_days,30) || ' days',
    'Generated from contract ' || _c.id::text, now(), _c.id, _c.company_id
  ) RETURNING id INTO _invoice_id;

  UPDATE public.contracts SET
    billing_next_date = _next,
    billing_last_invoice_id = _invoice_id,
    updated_at = now()
  WHERE id = _contract_id;

  -- The paid period, which the customer's portal and the admin's list show.
  UPDATE public.subscriptions s
     SET current_period_start = COALESCE(s.billed_through, s.delivered_on, s.current_period_start::date),
         current_period_end = (_services->>(s.id::text))::date,
         billed_through = (_services->>(s.id::text))::date
   WHERE s.contract_id = _contract_id AND _services ? (s.id::text);

  -- The customer's mail hangs on this one, whoever made the invoice.
  PERFORM public.emit_platform_event('contract.invoiced', jsonb_build_object(
    'id', _invoice_id, 'invoice_id', _invoice_id, 'invoice_number', _invoice_number, 'contract_id', _c.id), 'contracts');

  RETURN jsonb_build_object(
    'ok', true,
    'invoice_id', _invoice_id,
    'invoice_number', _invoice_number,
    'lines', jsonb_array_length(_lines),
    'total_cents', _total,
    'currency', upper(_c.currency),
    'next_invoice_date', _next
  );
END $fn$;

-- ── 5. Leveransen startar faktureringen ─────────────────────────────────────
DROP FUNCTION IF EXISTS public.mark_service_delivered(uuid);
CREATE OR REPLACE FUNCTION public.mark_service_delivered(
  p_subscription_id uuid, p_delivered_on date DEFAULT NULL, p_start_billing boolean DEFAULT true)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $$
DECLARE
  s public.subscriptions%ROWTYPE;
  c public.contracts%ROWTYPE;
  v_contract uuid;
  v_day date := COALESCE(p_delivered_on, public.platform_today());
  v_running boolean;
  v_modules jsonb;
  v_billing text;
BEGIN
  IF NOT (auth.role() = 'service_role' OR is_staff(auth.uid())) THEN
    RAISE EXCEPTION 'Only staff can mark a service delivered';
  END IF;
  IF v_day > public.platform_today() THEN
    RAISE EXCEPTION 'The delivery date % has not been yet. Mark the service as delivered when it is.', v_day;
  END IF;

  -- The agreement first: the invoice takes its locks in the same order.
  SELECT contract_id INTO v_contract FROM public.subscriptions WHERE id = p_subscription_id;
  IF NOT FOUND THEN RAISE EXCEPTION 'Service % not found', p_subscription_id; END IF;
  SELECT * INTO c FROM public.contracts WHERE id = v_contract FOR UPDATE;

  UPDATE public.subscriptions
  SET status = 'active', delivered_on = v_day, current_period_start = coalesce(current_period_start, v_day)
  WHERE id = p_subscription_id AND status = 'provisioning'
  RETURNING * INTO s;
  IF NOT FOUND THEN
    SELECT * INTO s FROM public.subscriptions WHERE id = p_subscription_id;
    RETURN jsonb_build_object('subscription_id', s.id, 'delivered', false, 'status', s.status, 'delivered_on', s.delivered_on,
      'note', 'The service was not awaiting delivery. Nothing was changed.');
  END IF;

  SELECT value INTO v_modules FROM public.site_settings WHERE key = 'modules';
  -- Another service of the agreement is already being invoiced: this one joins the next invoice.
  v_running := c.billing_enabled AND EXISTS (
    SELECT 1 FROM public.subscriptions o WHERE o.contract_id = c.id AND o.id <> s.id
       AND (o.status::text IN ('active', 'trialing', 'past_due', 'unpaid') OR (o.status::text = 'provisioning' AND o.billed_through IS NOT NULL)));

  v_billing := CASE
    WHEN c.id IS NULL THEN 'no_agreement'
    WHEN c.status::text <> 'active' THEN 'agreement_not_active'
    WHEN COALESCE((v_modules->'invoicing'->>'enabled')::boolean, true) IS FALSE THEN 'invoicing_off'
    WHEN COALESCE(c.billing_amount_cents, 0) <= 0 OR c.billing_interval IS NULL THEN 'no_recurring_fee'
    WHEN v_running THEN 'joins'
    WHEN NOT c.billing_enabled AND (NOT p_start_billing OR c.billing_last_invoice_id IS NOT NULL) THEN 'off'
    ELSE 'started' END;

  IF v_billing = 'started' THEN
    -- A later date somebody has set on the agreement is a promise to the customer, and is kept.
    UPDATE public.contracts
       SET billing_enabled = true, billing_next_date = GREATEST(v_day, COALESCE(billing_next_date, v_day)), updated_at = now()
     WHERE id = c.id
    RETURNING * INTO c;
  END IF;

  RETURN jsonb_build_object('subscription_id', s.id, 'delivered', true, 'status', s.status, 'delivered_on', s.delivered_on,
    'contract_id', c.id, 'billing', v_billing,
    'next_invoice_date', CASE WHEN v_billing = 'started' THEN c.billing_next_date
      -- The same month's grace as _contract_invoice_lines: a far-off next invoice is not waited for.
      WHEN v_billing = 'joins' AND c.billing_next_date > public.platform_today() + 31 THEN public.platform_today()
      WHEN v_billing = 'joins' THEN c.billing_next_date END);
END;
$$;
REVOKE ALL ON FUNCTION public.mark_service_delivered(uuid, date, boolean) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.mark_service_delivered(uuid, date, boolean) TO authenticated, service_role;

-- What the agreement's next invoice will say, before it is made.
CREATE OR REPLACE FUNCTION public.preview_contract_invoice(p_contract_id uuid)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO 'public'
AS $$
DECLARE
  c public.contracts%ROWTYPE;
  v_today date := public.platform_today();
  v_lines jsonb;
BEGIN
  IF NOT (auth.role() = 'service_role' OR can_access_module(auth.uid(), 'contracts') OR can_access_module(auth.uid(), 'invoicing')) THEN
    RAISE EXCEPTION 'Requires the contracts module — an admin can grant it under Users → Role Permissions' USING ERRCODE = '42501';
  END IF;
  SELECT * INTO c FROM public.contracts WHERE id = p_contract_id;
  IF NOT FOUND THEN RAISE EXCEPTION 'Contract % not found', p_contract_id; END IF;
  IF c.status::text = 'active' AND c.billing_enabled THEN
    SELECT jsonb_agg(jsonb_build_object('description', l.description, 'amount_cents', l.amount_cents)) INTO v_lines
      FROM public._contract_invoice_lines(c.id, v_today) l;
    IF v_lines IS NULL THEN
      SELECT jsonb_agg(jsonb_build_object('description', l.description, 'amount_cents', l.amount_cents)) INTO v_lines
        FROM public._contract_invoice_lines(c.id, GREATEST(v_today, c.billing_next_date)) l;
    ELSE
      c.billing_next_date := LEAST(c.billing_next_date, v_today);
    END IF;
  END IF;
  RETURN jsonb_build_object(
    'contract_id', c.id, 'currency', upper(c.currency), 'billing_enabled', c.billing_enabled,
    'invoice_date', CASE WHEN v_lines IS NOT NULL THEN c.billing_next_date END,
    'lines', COALESCE(v_lines, '[]'::jsonb),
    'subtotal_cents', (SELECT COALESCE(sum((e->>'amount_cents')::bigint), 0) FROM jsonb_array_elements(COALESCE(v_lines, '[]'::jsonb)) e),
    -- What the customer reads under "how to pay" (invoice_seller_facts prints the same row).
    'bank_details', EXISTS (SELECT 1 FROM public.site_settings e WHERE e.key = 'einvoice'
       AND COALESCE(NULLIF(btrim(e.value->>'bankgiro'), ''), NULLIF(btrim(e.value->>'iban'), '')) IS NOT NULL),
    'awaiting_delivery', (SELECT COALESCE(jsonb_agg(COALESCE(s.product_name, c.title) ORDER BY s.contract_line), '[]'::jsonb)
       FROM public.subscriptions s WHERE s.contract_id = c.id AND s.status::text = 'provisioning' AND s.billed_through IS NULL));
END;
$$;
REVOKE ALL ON FUNCTION public.preview_contract_invoice(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.preview_contract_invoice(uuid) TO authenticated, service_role;

-- ── 6. Svepen hämtar det som går att fakturera ──────────────────────────────
-- An agreement whose services all await delivery is not work, and one delivered
-- long before the next yearly invoice is.
CREATE OR REPLACE FUNCTION public.enqueue_contract_billing_tasks(p_horizon_days int DEFAULT 3)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $function$
DECLARE
  _c record;
  _res jsonb;
  _today date := public.platform_today();
  _scanned int := 0;
  _created int := 0;
  _existing int := 0;
BEGIN
  IF NOT (auth.role() = 'service_role' OR has_role(auth.uid(), 'admin'::app_role) OR auth.uid() IS NULL) THEN
    RAISE EXCEPTION 'Only admins or system can enqueue contract billing';
  END IF;

  FOR _c IN
    SELECT c.id, c.title, CASE WHEN c.billing_next_date <= _today + p_horizon_days THEN c.billing_next_date ELSE _today END AS due_on
      FROM public.contracts c
     WHERE c.status = 'active'
       AND c.billing_enabled IS TRUE
       AND c.billing_next_date IS NOT NULL
       AND EXISTS (SELECT 1 FROM public._contract_invoice_lines(c.id,
             CASE WHEN c.billing_next_date <= _today + p_horizon_days THEN GREATEST(_today, c.billing_next_date) ELSE _today END))
     ORDER BY c.billing_next_date
     LIMIT 500
  LOOP
    _scanned := _scanned + 1;

    _res := public.enqueue_task(
      p_skill_name      => 'generate_contract_invoice',
      p_reason          => format('Contract billing for %s is due %s.', COALESCE(NULLIF(_c.title, ''), 'contract'), _c.due_on),
      p_skill_arguments => jsonb_build_object('contract_id', _c.id),
      p_subject_type    => 'contract',
      p_subject_id      => _c.id,
      p_due_at          => GREATEST(_c.due_on::timestamptz, now()),
      p_priority        => 10,
      p_created_by      => 'platform'
    );

    IF (_res ->> 'created')::boolean THEN _created := _created + 1; ELSE _existing := _existing + 1; END IF;
  END LOOP;

  RETURN jsonb_build_object('ok', true, 'scanned', _scanned, 'enqueued', _created, 'already_open', _existing);
END;
$function$;
REVOKE EXECUTE ON FUNCTION public.enqueue_contract_billing_tasks(int) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.enqueue_contract_billing_tasks(int) TO authenticated, service_role;

CREATE OR REPLACE FUNCTION public.run_contract_billing()
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
  _c record;
  _res jsonb;
  _results jsonb := '[]'::jsonb;
  _ok integer := 0;
  _failed integer := 0;
  _candidates integer := 0;
BEGIN
  IF NOT (auth.role() = 'service_role' OR has_role(auth.uid(), 'admin'::app_role) OR auth.uid() IS NULL) THEN
    RAISE EXCEPTION 'Only admins or system can run contract billing';
  END IF;

  FOR _c IN
    SELECT id, title
      FROM public.contracts
     WHERE status = 'active'
       AND billing_enabled IS TRUE
       AND billing_next_date IS NOT NULL
       AND EXISTS (SELECT 1 FROM public._contract_invoice_lines(contracts.id, public.platform_today()))
     ORDER BY billing_next_date
     LIMIT 500
  LOOP
    _candidates := _candidates + 1;
    BEGIN
      _res := public.generate_contract_invoice(_c.id);
      _ok := _ok + 1;
      _results := _results || jsonb_build_object(
        'contract_id', _c.id,
        'title', _c.title,
        'ok', true,
        'invoice_id', _res->>'invoice_id',
        'invoice_number', _res->>'invoice_number'
      );
    EXCEPTION WHEN OTHERS THEN
      _failed := _failed + 1;
      _results := _results || jsonb_build_object(
        'contract_id', _c.id,
        'title', _c.title,
        'ok', false,
        'error', SQLERRM
      );
    END;
  END LOOP;

  RETURN jsonb_build_object(
    'ok', true,
    'run_at', now(),
    'candidates', _candidates,
    'succeeded', _ok,
    'failed', _failed,
    'results', _results,
    'note', 'Each invoice is e-mailed by the automation on contract.invoiced. Payment reminders run from the contract-billing-cron edge function.'
  );
END $function$;
GRANT EXECUTE ON FUNCTION public.run_contract_billing() TO authenticated, service_role;

-- ── 7. Momsen kommer från offerten, som avgiften ────────────────────────────
CREATE OR REPLACE FUNCTION public.contract_bills_what_the_quote_says()
RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $$
DECLARE
  v_fee record;
  v_rate numeric;
BEGIN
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
REVOKE ALL ON FUNCTION public.contract_bills_what_the_quote_says() FROM PUBLIC, anon, authenticated;

NOTIFY pgrst, 'reload schema';
