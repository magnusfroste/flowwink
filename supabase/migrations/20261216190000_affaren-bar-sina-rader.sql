-- ============================================================================
-- A deal carries its lines and its term (2026-12-16).
--
-- Found by the owner, walking the sales chain as the seller: a new deal asked
-- for "Value". For a service at 24 000 kr a month the seller typed 24 000, the
-- board then showed twelve times that, and the number of months was first asked
-- for on the quote. A deal held one product and one figure with no unit: no
-- quantity, no second service, no installation fee beside the subscription.
--
-- A deal now keeps what is being sold: lines in the shape a quote keeps them
-- (description, qty, unit_price_cents, discount_pct, recurrence, product_id)
-- and the contract term in months. The rule is the row's:
--
--   * a deal born with a product and no lines gets its one line from the
--     product, so every writer (the admin, an agent, the content API, a
--     template) is covered without knowing;
--   * while a deal has lines, value_cents is DERIVED: the order value, the
--     one-time lines once and the recurring ones for every month of the term
--     (twelve months where no term is stated). That is what contracts.value_cents
--     already holds. A deal without lines keeps the estimate somebody typed;
--   * what was sent to the customer is the deal: when a quote of the deal is
--     sent or accepted, the deal takes the quote's lines and term and says so
--     (value_source 'quoted'); when that quote is rejected, expires or goes back
--     to draft, the deal is an estimate again and keeps its lines.
--
-- Existing deals: one with a product gets its one line (its value_cents was the
-- price per period for a recurring product, which is what the board assumed),
-- and one with a sent or accepted quote takes that quote's lines. updated_at is
-- left alone: this is not something a person did to the deal.
--
-- Idempotent.
-- ============================================================================

ALTER TABLE public.deals
  ADD COLUMN IF NOT EXISTS line_items jsonb NOT NULL DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS term_months integer,
  ADD COLUMN IF NOT EXISTS value_source text NOT NULL DEFAULT 'estimate',
  ADD COLUMN IF NOT EXISTS value_quote_id uuid;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'deals_term_months_chk') THEN
    ALTER TABLE public.deals ADD CONSTRAINT deals_term_months_chk CHECK (term_months IS NULL OR term_months > 0);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'deals_value_source_chk') THEN
    ALTER TABLE public.deals ADD CONSTRAINT deals_value_source_chk CHECK (value_source IN ('estimate', 'quoted', 'signed'));
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'deals_line_items_is_array_chk') THEN
    ALTER TABLE public.deals ADD CONSTRAINT deals_line_items_is_array_chk CHECK (jsonb_typeof(line_items) = 'array');
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'deals_value_quote_id_fkey') THEN
    ALTER TABLE public.deals ADD CONSTRAINT deals_value_quote_id_fkey
      FOREIGN KEY (value_quote_id) REFERENCES public.quotes(id) ON DELETE SET NULL;
  END IF;
END $$;

COMMENT ON COLUMN public.deals.line_items IS
  'What is being sold, in the shape quotes.line_items keeps: [{description, qty, unit_price_cents, discount_pct?, '
  'recurrence one_time|month|year, product_id?}]. Empty for a deal that is only an estimate.';
COMMENT ON COLUMN public.deals.term_months IS 'The contract term the recurring lines are sold for. NULL when nothing recurs or it is not known yet.';
COMMENT ON COLUMN public.deals.value_cents IS
  'The order value excl. VAT. Derived while the deal has lines: one-time lines once, recurring lines for every month of '
  'term_months (twelve where no term is stated). The typed estimate for a deal without lines.';
COMMENT ON COLUMN public.deals.value_source IS
  'Where the lines and the value come from: estimate (the seller''s own), quoted (a sent or accepted quote, value_quote_id), signed (reserved).';

-- An order value over a long term does not fit an integer (21 million in the
-- currency's major unit). Widened where nothing stands in the way.
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM information_schema.columns
              WHERE table_schema = 'public' AND table_name = 'deals' AND column_name = 'value_cents' AND data_type = 'integer') THEN
    BEGIN
      ALTER TABLE public.deals ALTER COLUMN value_cents TYPE bigint;
    EXCEPTION WHEN OTHERS THEN
      RAISE NOTICE 'deals.value_cents stays integer here (%)', SQLERRM;
    END;
  END IF;
END $$;

-- ── The arithmetic ──────────────────────────────────────────────────────────
-- computeRecurringRollup's (src/lib/recurring-value.ts), kept beside the row: a
-- line is qty × unit price × (1 − discount); a yearly line counts a twelfth of
-- itself per month; a recurring line runs for its own term, else the deal's,
-- else twelve months.
CREATE OR REPLACE FUNCTION public.deal_lines_value(p_lines jsonb, p_term integer)
RETURNS jsonb
LANGUAGE sql IMMUTABLE SET search_path TO 'public'
AS $$
  WITH l AS (
    SELECT round(n.qty * n.unit * (1 - n.disc / 100)) AS eff,
           CASE WHEN li->>'recurrence' IN ('month', 'year') THEN li->>'recurrence' ELSE 'one_time' END AS cadence,
           NULLIF(li->>'term_months', '')::numeric AS line_term
      FROM jsonb_array_elements(CASE WHEN jsonb_typeof(p_lines) = 'array' THEN p_lines ELSE '[]'::jsonb END) li
      CROSS JOIN LATERAL (
        SELECT COALESCE(NULLIF(li->>'qty', ''), NULLIF(li->>'quantity', ''), '1')::numeric AS qty,
               COALESCE(NULLIF(li->>'unit_price_cents', ''), '0')::numeric AS unit,
               LEAST(100, GREATEST(0, COALESCE(NULLIF(li->>'discount_pct', ''), '0')::numeric)) AS disc) n
  ), m AS (
    SELECT cadence, eff, line_term,
           CASE cadence WHEN 'month' THEN eff WHEN 'year' THEN round(eff / 12) ELSE 0 END AS monthly
      FROM l
  )
  SELECT jsonb_build_object(
           'lines', count(*),
           'one_time_cents', COALESCE(sum(eff) FILTER (WHERE cadence = 'one_time'), 0)::bigint,
           'monthly_cents', COALESCE(sum(monthly), 0)::bigint,
           'term_months', CASE WHEN bool_or(cadence <> 'one_time') THEN p_term END,
           'order_value_cents', (COALESCE(sum(eff) FILTER (WHERE cadence = 'one_time'), 0)
             + COALESCE(sum(monthly * COALESCE(line_term, p_term, 12)) FILTER (WHERE cadence <> 'one_time'), 0))::bigint)
    FROM m;
$$;
REVOKE ALL ON FUNCTION public.deal_lines_value(jsonb, integer) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.deal_lines_value(jsonb, integer) TO authenticated, service_role;

-- ── The row's rule ──────────────────────────────────────────────────────────
CREATE OR REPLACE FUNCTION public.deal_value_follows_its_lines()
RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $$
DECLARE
  v_product record;
  v_given boolean;
  v_bad jsonb;
  v_value jsonb;
BEGIN
  IF NEW.line_items IS NULL OR jsonb_typeof(NEW.line_items) <> 'array' THEN
    NEW.line_items := '[]'::jsonb;
  END IF;

  IF jsonb_array_length(NEW.line_items) = 0 THEN
    IF TG_OP = 'UPDATE' AND jsonb_array_length(COALESCE(OLD.line_items, '[]'::jsonb)) > 0 THEN
      -- The lines were taken away: the deal is an estimate again, of no product.
      NEW.product_id := NULL;
      NEW.term_months := NULL;
      RETURN NEW;
    END IF;
    IF NEW.product_id IS NULL THEN
      RETURN NEW;
    END IF;
    -- Born with a product and no lines: its one line is the product's.
    SELECT p.name, p.price_cents, p.type::text AS type, p.billing_interval, p.default_term_months
      INTO v_product FROM public.products p WHERE p.id = NEW.product_id;
    IF NOT FOUND THEN
      RETURN NEW;
    END IF;
    v_given := COALESCE(NEW.value_cents, 0) > 0;
    NEW.line_items := jsonb_build_array(jsonb_strip_nulls(jsonb_build_object(
      'description', v_product.name,
      'qty', 1,
      'unit_price_cents', CASE WHEN v_given THEN NEW.value_cents ELSE COALESCE(v_product.price_cents, 0) END,
      'product_id', NEW.product_id,
      'recurrence', CASE WHEN v_product.type = 'recurring'
                         THEN CASE WHEN v_product.billing_interval = 'year' THEN 'year' ELSE 'month' END
                         ELSE 'one_time' END,
      'unit_price_locked', CASE WHEN v_given THEN true END)));
    IF v_product.type = 'recurring' THEN
      NEW.term_months := COALESCE(NEW.term_months, v_product.default_term_months);
    END IF;
  END IF;

  -- A line that cannot be counted is refused in words, not by a cast.
  SELECT li INTO v_bad
    FROM jsonb_array_elements(NEW.line_items) li
   WHERE jsonb_typeof(li) <> 'object'
      OR COALESCE(NULLIF(li->>'qty', ''), NULLIF(li->>'quantity', ''), '1') !~ '^-?[0-9]+(\.[0-9]+)?$'
      OR COALESCE(NULLIF(li->>'unit_price_cents', ''), '0') !~ '^-?[0-9]+(\.[0-9]+)?$'
      OR COALESCE(NULLIF(li->>'discount_pct', ''), '0') !~ '^[0-9]+(\.[0-9]+)?$'
      OR COALESCE(NULLIF(li->>'term_months', ''), '1') !~ '^[0-9]+$'
      OR COALESCE(NULLIF(li->>'recurrence', ''), 'one_time') NOT IN ('one_time', 'month', 'year')
      OR (NULLIF(li->>'product_id', '') IS NOT NULL
          AND li->>'product_id' !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$')
   LIMIT 1;
  IF v_bad IS NOT NULL THEN
    RAISE EXCEPTION 'A deal line is {description, qty, unit_price_cents, discount_pct?, recurrence one_time|month|year, product_id?}; this one cannot be counted: %', v_bad
      USING ERRCODE = 'P0001';
  END IF;

  v_value := public.deal_lines_value(NEW.line_items, NEW.term_months);
  NEW.value_cents := (v_value->>'order_value_cents')::bigint;
  IF v_value->>'term_months' IS NULL THEN
    NEW.term_months := NULL;  -- nothing recurs: there is no term
  END IF;
  -- The deal's product is the first one its lines name (the board and the lists read it).
  NEW.product_id := (
    SELECT p.id
      FROM jsonb_array_elements(NEW.line_items) WITH ORDINALITY AS e(li, n)
      JOIN public.products p ON p.id::text = lower(e.li->>'product_id')
     ORDER BY e.n LIMIT 1);
  RETURN NEW;
END;
$$;
REVOKE ALL ON FUNCTION public.deal_value_follows_its_lines() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS a_deals_value_follows_lines ON public.deals;
CREATE TRIGGER a_deals_value_follows_lines
  BEFORE INSERT OR UPDATE ON public.deals
  FOR EACH ROW EXECUTE FUNCTION public.deal_value_follows_its_lines();

-- The change history tells the term and where the value comes from as well.
CREATE OR REPLACE FUNCTION public.tg_log_deal_history()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_field text;
  v_old text;
  v_new text;
BEGIN
  FOREACH v_field IN ARRAY ARRAY['stage','stage_id','value_cents','term_months','value_source','currency','lead_id','product_id','team_id','owner_id','expected_close','notes','lost_reason']
  LOOP
    EXECUTE format('SELECT ($1).%I::text, ($2).%I::text', v_field, v_field)
      INTO v_old, v_new USING OLD, NEW;
    IF v_old IS DISTINCT FROM v_new THEN
      INSERT INTO public.deal_history(deal_id, field, old_value, new_value, changed_by)
      VALUES (NEW.id, v_field, v_old, v_new, v_uid);
    END IF;
  END LOOP;
  RETURN NEW;
END;
$$;

-- ── What was sent to the customer is the deal ───────────────────────────────
-- A quote's lines as a deal keeps them. Which lines count is the rule
-- _quote_agreed_lines keeps for the agreement: the catalogue rows win, an
-- option the customer did not take is left out, a catalogue row's period is its
-- product's.
CREATE OR REPLACE FUNCTION public._quote_lines_for_deal(p_quote_id uuid)
RETURNS jsonb
LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public'
AS $$
  WITH items AS (
    SELECT row_number() OVER (ORDER BY qi.position, qi.created_at, qi.id) AS n,
           jsonb_strip_nulls(jsonb_build_object(
             'description', NULLIF(left(btrim(split_part(btrim(COALESCE(qi.description, ''), E' \t\r\n'), E'\n', 1), E' \t\r'), 200), ''),
             'qty', trim_scale(qi.quantity),
             'unit_price_cents', qi.unit_price_cents,
             'discount_pct', NULLIF(trim_scale(qi.discount_pct), 0),
             'product_id', qi.product_id,
             'recurrence', CASE WHEN p.type::text = 'recurring'
                                THEN CASE WHEN p.billing_interval = 'year' THEN 'year' ELSE 'month' END
                                ELSE 'one_time' END,
             'unit_price_locked', true)) AS li
      FROM public.quote_items qi
      LEFT JOIN public.products p ON p.id = qi.product_id
     WHERE qi.quote_id = p_quote_id AND (NOT qi.is_optional OR qi.selected_by_customer)
  ), kept AS (
    SELECT e.n,
           jsonb_strip_nulls(jsonb_build_object(
             'description', NULLIF(left(btrim(split_part(btrim(COALESCE(e.li->>'description', ''), E' \t\r\n'), E'\n', 1), E' \t\r'), 200), ''),
             'qty', COALESCE(NULLIF(e.li->>'qty', ''), NULLIF(e.li->>'quantity', ''), '1')::numeric,
             'unit_price_cents', COALESCE(NULLIF(e.li->>'unit_price_cents', ''), '0')::numeric,
             'discount_pct', NULLIF(LEAST(100, GREATEST(0, COALESCE(NULLIF(e.li->>'discount_pct', ''), '0')::numeric)), 0),
             'product_id', p.id,
             'recurrence', CASE WHEN e.li->>'recurrence' IN ('month', 'year') THEN e.li->>'recurrence' ELSE 'one_time' END,
             'unit_price_locked', true)) AS li
      FROM public.quotes q
      CROSS JOIN LATERAL jsonb_array_elements(
        CASE WHEN jsonb_typeof(q.line_items) = 'array' THEN q.line_items ELSE '[]'::jsonb END) WITH ORDINALITY AS e(li, n)
      LEFT JOIN public.products p ON p.id::text = e.li->>'product_id'
     WHERE q.id = p_quote_id AND NOT EXISTS (SELECT 1 FROM items)
  )
  SELECT COALESCE(jsonb_agg(u.li ORDER BY u.n), '[]'::jsonb)
    FROM (SELECT n, li FROM items UNION ALL SELECT n, li FROM kept) u;
$$;
REVOKE ALL ON FUNCTION public._quote_lines_for_deal(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public._quote_lines_for_deal(uuid) TO service_role;

-- One answer to "which quote is this deal": the latest accepted one, else the
-- latest one out with the customer. With none, the deal is the seller's own
-- estimate and keeps the lines it has. A signed deal is left alone.
CREATE OR REPLACE FUNCTION public.deal_follows_its_quote(p_deal_id uuid)
RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $$
DECLARE
  v_quote record;
  v_lines jsonb;
  v_term integer;
BEGIN
  IF p_deal_id IS NULL THEN
    RETURN;
  END IF;
  SELECT q.id, q.default_term_months, q.currency, q.line_items INTO v_quote
    FROM public.quotes q
   WHERE q.deal_id = p_deal_id AND q.status::text IN ('sent', 'viewed', 'accepted')
   ORDER BY (q.status::text = 'accepted') DESC, COALESCE(q.accepted_at, q.sent_at, q.updated_at) DESC, q.created_at DESC
   LIMIT 1;

  IF NOT FOUND THEN
    UPDATE public.deals SET value_source = 'estimate', value_quote_id = NULL
     WHERE id = p_deal_id AND value_source = 'quoted';
    RETURN;
  END IF;

  v_lines := public._quote_lines_for_deal(v_quote.id);
  IF jsonb_array_length(v_lines) = 0 THEN
    RETURN;  -- a quote without lines says nothing about the deal
  END IF;
  -- The quote's term; a quote that states it only on a line is read there.
  v_term := COALESCE(v_quote.default_term_months, (
    SELECT max(NULLIF(li->>'term_months', '')::integer)
      FROM jsonb_array_elements(CASE WHEN jsonb_typeof(v_quote.line_items) = 'array' THEN v_quote.line_items ELSE '[]'::jsonb END) li
     WHERE COALESCE(NULLIF(li->>'term_months', ''), '0') ~ '^[0-9]+$' AND li->>'recurrence' IN ('month', 'year')));
  IF v_term IS NOT NULL AND v_term <= 0 THEN
    v_term := NULL;
  END IF;

  UPDATE public.deals d
     SET line_items = v_lines,
         term_months = v_term,
         value_source = 'quoted',
         value_quote_id = v_quote.id,
         currency = COALESCE(NULLIF(upper(btrim(v_quote.currency)), ''), d.currency)
   WHERE d.id = p_deal_id
     AND d.value_source <> 'signed'
     AND (d.line_items IS DISTINCT FROM v_lines OR d.term_months IS DISTINCT FROM v_term
          OR d.value_source <> 'quoted' OR d.value_quote_id IS DISTINCT FROM v_quote.id);
END;
$$;
REVOKE ALL ON FUNCTION public.deal_follows_its_quote(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.deal_follows_its_quote(uuid) TO service_role;

CREATE OR REPLACE FUNCTION public.quote_tells_its_deal()
RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $$
BEGIN
  IF TG_OP = 'UPDATE' AND OLD.deal_id IS NOT NULL AND OLD.deal_id IS DISTINCT FROM NEW.deal_id THEN
    PERFORM public.deal_follows_its_quote(OLD.deal_id);
  END IF;
  PERFORM public.deal_follows_its_quote(NEW.deal_id);
  RETURN NEW;
END;
$$;
REVOKE ALL ON FUNCTION public.quote_tells_its_deal() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS quotes_tell_their_deal_on_insert ON public.quotes;
CREATE TRIGGER quotes_tell_their_deal_on_insert
  AFTER INSERT ON public.quotes
  FOR EACH ROW WHEN (NEW.deal_id IS NOT NULL AND NEW.status::text IN ('sent', 'viewed', 'accepted'))
  EXECUTE FUNCTION public.quote_tells_its_deal();

DROP TRIGGER IF EXISTS quotes_tell_their_deal ON public.quotes;
CREATE TRIGGER quotes_tell_their_deal
  AFTER UPDATE OF status, deal_id, line_items, default_term_months ON public.quotes
  FOR EACH ROW WHEN (NEW.deal_id IS NOT NULL OR OLD.deal_id IS NOT NULL)
  EXECUTE FUNCTION public.quote_tells_its_deal();

-- ── Existing deals ──────────────────────────────────────────────────────────
-- Not something a person did to the deal: updated_at stays (the stale-deal list
-- reads it). The change history records the new value.
DO $backfill$
DECLARE
  v_quiet boolean := EXISTS (
    SELECT 1 FROM pg_trigger WHERE tgrelid = 'public.deals'::regclass AND tgname = 'update_deals_updated_at' AND NOT tgisinternal);
  v_deal uuid;
BEGIN
  IF v_quiet THEN
    ALTER TABLE public.deals DISABLE TRIGGER update_deals_updated_at;
  END IF;

  -- A deal with a product and no lines: the row's own rule writes its line.
  UPDATE public.deals SET line_items = '[]'::jsonb
   WHERE product_id IS NOT NULL AND jsonb_array_length(line_items) = 0;

  -- A deal with a quote out, or accepted: what the customer was sent.
  FOR v_deal IN
    SELECT DISTINCT q.deal_id FROM public.quotes q
     WHERE q.deal_id IS NOT NULL AND q.status::text IN ('sent', 'viewed', 'accepted')
  LOOP
    PERFORM public.deal_follows_its_quote(v_deal);
  END LOOP;

  IF v_quiet THEN
    ALTER TABLE public.deals ENABLE TRIGGER update_deals_updated_at;
  END IF;
END $backfill$;

-- ── Proof, rolled back ──────────────────────────────────────────────────────
-- Asserts only on rows it makes itself.
DO $proof$
DECLARE
  v_lead uuid;
  v_product uuid;
  v_deal uuid;
  v_quote uuid;
  d record;
BEGIN
  BEGIN
    INSERT INTO public.leads (email, name) VALUES ('proof-' || md5(random()::text) || '@example.invalid', 'Proof') RETURNING id INTO v_lead;
    INSERT INTO public.products (name, price_cents, type, billing_interval, default_term_months)
    VALUES ('Proof service ' || left(md5(random()::text), 6), 1000000, 'recurring', 'month', 36) RETURNING id INTO v_product;

    -- Born with a product and a price per month: one line, the product's term, the order value.
    INSERT INTO public.deals (lead_id, product_id, value_cents) VALUES (v_lead, v_product, 2400000) RETURNING id INTO v_deal;
    SELECT * INTO d FROM public.deals WHERE id = v_deal;
    IF jsonb_array_length(d.line_items) <> 1 OR d.line_items->0->>'recurrence' <> 'month'
       OR d.line_items->0->>'unit_price_cents' <> '2400000' OR d.term_months IS DISTINCT FROM 36
       OR d.value_cents <> 86400000 OR d.value_source <> 'estimate' THEN
      RAISE EXCEPTION 'proof: a deal is born with its product''s line and term, got % / % / %', d.line_items, d.term_months, d.value_cents;
    END IF;

    -- Two lines and a term: one-time once, monthly for the term, yearly a twelfth a month.
    UPDATE public.deals SET term_months = 24, line_items = jsonb_build_array(
        jsonb_build_object('description', 'Service', 'qty', 2, 'unit_price_cents', 500000, 'recurrence', 'month', 'product_id', v_product),
        jsonb_build_object('description', 'Installation', 'qty', 1, 'unit_price_cents', 1000000, 'discount_pct', 10),
        jsonb_build_object('description', 'Support', 'qty', 1, 'unit_price_cents', 1200000, 'recurrence', 'year'))
     WHERE id = v_deal;
    SELECT * INTO d FROM public.deals WHERE id = v_deal;
    IF d.value_cents <> 900000 + (1000000 + 100000) * 24 OR d.product_id IS DISTINCT FROM v_product THEN
      RAISE EXCEPTION 'proof: the order value is one-time + monthly × term, got % (product %)', d.value_cents, d.product_id;
    END IF;

    -- No term: twelve months. Only one-off lines: no term at all.
    UPDATE public.deals SET term_months = NULL WHERE id = v_deal;
    IF (SELECT value_cents FROM public.deals WHERE id = v_deal) <> 900000 + 1100000 * 12 THEN
      RAISE EXCEPTION 'proof: without a term a recurring line counts twelve months';
    END IF;
    UPDATE public.deals SET term_months = 36, line_items = '[{"description":"Fee","qty":3,"unit_price_cents":10000}]'::jsonb WHERE id = v_deal;
    SELECT * INTO d FROM public.deals WHERE id = v_deal;
    IF d.value_cents <> 30000 OR d.term_months IS NOT NULL OR d.product_id IS NOT NULL THEN
      RAISE EXCEPTION 'proof: one-off lines have no term and no product, got % / % / %', d.value_cents, d.term_months, d.product_id;
    END IF;

    -- Lines taken away: the typed estimate stands.
    UPDATE public.deals SET line_items = '[]'::jsonb, value_cents = 5000000 WHERE id = v_deal;
    SELECT * INTO d FROM public.deals WHERE id = v_deal;
    IF d.value_cents <> 5000000 OR jsonb_array_length(d.line_items) <> 0 THEN
      RAISE EXCEPTION 'proof: a deal without lines keeps its estimate, got % / %', d.value_cents, d.line_items;
    END IF;

    -- A line that cannot be counted is refused.
    BEGIN
      UPDATE public.deals SET line_items = '[{"description":"x","qty":"many","unit_price_cents":1}]'::jsonb WHERE id = v_deal;
      RAISE EXCEPTION 'proof: a line with a quantity that is no number was accepted';
    EXCEPTION WHEN SQLSTATE 'P0001' THEN
      IF SQLERRM LIKE 'proof:%' THEN RAISE; END IF;
    END;

    -- A quote of the deal, sent: the deal is what the customer was sent.
    INSERT INTO public.quotes (quote_number, lead_id, deal_id, status, default_term_months, line_items, subtotal_cents, tax_cents, total_cents)
    VALUES ('PROOF-' || left(md5(random()::text), 8), v_lead, v_deal, 'draft', 36,
      '[{"description":"Internet","qty":1,"unit_price_cents":2400000,"recurrence":"month"},
        {"description":"Installation","qty":1,"unit_price_cents":500000,"recurrence":"one_time"}]'::jsonb, 2900000, 725000, 3625000)
    RETURNING id INTO v_quote;
    IF (SELECT value_source FROM public.deals WHERE id = v_deal) <> 'estimate' THEN
      RAISE EXCEPTION 'proof: a draft quote does not speak for the deal';
    END IF;
    UPDATE public.quotes SET status = 'sent', sent_at = now() WHERE id = v_quote;
    SELECT * INTO d FROM public.deals WHERE id = v_deal;
    IF d.value_source <> 'quoted' OR d.value_quote_id IS DISTINCT FROM v_quote OR d.term_months IS DISTINCT FROM 36
       OR jsonb_array_length(d.line_items) <> 2 OR d.value_cents <> 500000 + 2400000 * 36 THEN
      RAISE EXCEPTION 'proof: a sent quote is the deal, got % / % / % / %', d.value_source, d.term_months, d.value_cents, d.line_items;
    END IF;

    -- Rejected: an estimate again, with the lines it had.
    UPDATE public.quotes SET status = 'rejected' WHERE id = v_quote;
    SELECT * INTO d FROM public.deals WHERE id = v_deal;
    IF d.value_source <> 'estimate' OR d.value_quote_id IS NOT NULL OR d.value_cents <> 500000 + 2400000 * 36 THEN
      RAISE EXCEPTION 'proof: a rejected quote leaves an estimate with its lines, got % / %', d.value_source, d.value_cents;
    END IF;

    RAISE EXCEPTION 'proof passed — rolling back' USING ERRCODE = 'P0PRF';
  EXCEPTION
    WHEN SQLSTATE 'P0PRF' THEN NULL;
    WHEN undefined_table OR undefined_column OR undefined_object THEN
      RAISE NOTICE 'deal lines: proof skipped here (%)', SQLERRM;
  END;
END $proof$;

NOTIFY pgrst, 'reload schema';
