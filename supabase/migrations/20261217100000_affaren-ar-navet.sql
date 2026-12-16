-- ============================================================================
-- The deal is the hub (2026-12-17).
--
-- Found by the owner, walking the sales chain as the seller: the deal page
-- listed its quotes and nothing after them. The agreement was under Contracts,
-- the service under Subscriptions, the invoice under Invoices, and what to do
-- next was the seller's to remember. "Create Quote" on a deal opened a dialog
-- that asked for one thing, a date nobody filled in, so a quote went out with
-- no last day.
--
--   * deal_trail(deal) is the deal's chain in one read — its quotes, the
--     agreements built on them, the services those started, the invoices — and
--     the next step, named by the same facts that move the deal.
--   * A quote is born with a last day: 30 days from its date
--     (site_settings.quotes.valid_days), whoever writes it. A written date is
--     never touched.
--
-- Idempotent.
-- ============================================================================

-- ── A quote is born with a last day ─────────────────────────────────────────
CREATE OR REPLACE FUNCTION public.quote_valid_days()
RETURNS integer
LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public'
AS $$
  SELECT COALESCE(
    (SELECT CASE WHEN (s.value ->> 'valid_days') ~ '^[0-9]{1,3}$' AND (s.value ->> 'valid_days')::int > 0
                 THEN (s.value ->> 'valid_days')::int END
       FROM public.site_settings s WHERE s.key = 'quotes'),
    30);
$$;
REVOKE ALL ON FUNCTION public.quote_valid_days() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.quote_valid_days() TO service_role;

CREATE OR REPLACE FUNCTION public.quote_is_born_with_a_last_day()
RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $$
BEGIN
  IF NEW.valid_until IS NULL THEN
    NEW.valid_until := public.platform_today() + public.quote_valid_days();
  END IF;
  RETURN NEW;
END;
$$;
REVOKE ALL ON FUNCTION public.quote_is_born_with_a_last_day() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS a_quotes_born_with_a_last_day ON public.quotes;
CREATE TRIGGER a_quotes_born_with_a_last_day
  BEFORE INSERT ON public.quotes
  FOR EACH ROW EXECUTE FUNCTION public.quote_is_born_with_a_last_day();

-- ── The deal's chain, and the next step ─────────────────────────────────────
-- One read for the deal page and for an agent. Each part is shown to a person
-- whose role has that module (the same gate its own page has); the next step
-- is named from all of it, so a seller is told "waiting for the signature"
-- whether or not Contracts is theirs to open.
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
  SELECT d.id, d.stage::text AS stage INTO v_deal FROM public.deals d WHERE d.id = p_deal_id;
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

  -- The agreement that counts: the newest one built on a quote of the deal
  -- that has not ended.
  SELECT c.id, c.contract_number, c.status::text AS status, c.sent_at, c.signed_at,
         c.billing_enabled, c.billing_next_date
    INTO v_agreement
    FROM public.contracts c
    JOIN public.quotes q ON q.id = c.quote_id
   WHERE q.deal_id = p_deal_id AND c.status::text IN ('draft', 'pending_signature', 'active')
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
      OR i.contract_id IN (SELECT c.id FROM public.contracts c JOIN public.quotes q ON q.id = c.quote_id WHERE q.deal_id = p_deal_id);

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
      jsonb_strip_nulls(jsonb_build_object('step', 'create_quote', 'after', v_old))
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
      FROM public.contracts c JOIN public.quotes q ON q.id = c.quote_id
     WHERE q.deal_id = p_deal_id;
  END IF;
  IF v_service OR public.can_access_module(auth.uid(), 'subscriptions') THEN
    SELECT COALESCE(jsonb_agg(jsonb_build_object(
             'id', s.id, 'name', s.product_name, 'status', s.status::text, 'unit_amount_cents', s.unit_amount_cents,
             'interval', s.billing_interval, 'currency', s.currency, 'contract_id', s.contract_id)
             ORDER BY s.created_at), '[]'::jsonb)
      INTO v_service_rows
      FROM public.subscriptions s
     WHERE s.contract_id IN (SELECT c.id FROM public.contracts c JOIN public.quotes q ON q.id = c.quote_id WHERE q.deal_id = p_deal_id);
  END IF;
  IF v_service OR public.can_access_module(auth.uid(), 'invoicing') THEN
    SELECT COALESCE(jsonb_agg(jsonb_build_object(
             'id', i.id, 'number', i.invoice_number, 'status', i.status::text, 'total_cents', i.total_cents,
             'currency', i.currency, 'issue_date', i.issue_date, 'due_date', i.due_date, 'paid_at', i.paid_at)
             ORDER BY i.issue_date DESC, i.created_at DESC), '[]'::jsonb)
      INTO v_invoice_rows
      FROM public.invoices i
     WHERE i.deal_id = p_deal_id
        OR i.contract_id IN (SELECT c.id FROM public.contracts c JOIN public.quotes q ON q.id = c.quote_id WHERE q.deal_id = p_deal_id);
  END IF;

  RETURN jsonb_build_object(
    'found', true, 'deal_id', p_deal_id, 'stage', v_deal.stage,
    'next', v_next,
    'quotes', v_quotes, 'agreements', v_agreements, 'services', v_service_rows, 'invoices', v_invoice_rows);
END;
$$;
REVOKE ALL ON FUNCTION public.deal_trail(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.deal_trail(uuid) TO authenticated, service_role;

-- ── Proof ───────────────────────────────────────────────────────────────────
-- On rows of its own, rolled back: a quote with no last day gets one, a written
-- one is kept, and the deal says the step its facts name.
DO $proof$
DECLARE
  v_lead uuid;
  v_deal uuid;
  v_quote uuid;
  v_until date;
  v_trail jsonb;
BEGIN
  BEGIN
    BEGIN
      INSERT INTO public.leads (email, name, status) VALUES ('proof-' || md5(random()::text) || '@example.invalid', 'Proof', 'lead') RETURNING id INTO v_lead;
      INSERT INTO public.deals (lead_id, value_cents, stage) VALUES (v_lead, 100000, 'lead') RETURNING id INTO v_deal;
    EXCEPTION WHEN OTHERS THEN
      RAISE NOTICE 'the deal is the hub: proof skipped, its rows could not be made here (%)', SQLERRM;
      RAISE EXCEPTION 'proof skipped' USING ERRCODE = 'P0PRF';
    END;

    -- The read is the service role's or a person's with Deals; the migration
    -- role is neither, so it asks as the service role.
    PERFORM set_config('request.jwt.claims', '{"role":"service_role"}', true);
    PERFORM set_config('request.jwt.claim.role', 'service_role', true);
    BEGIN
      v_trail := public.deal_trail(v_deal);
    EXCEPTION WHEN insufficient_privilege THEN
      RAISE NOTICE 'the deal is the hub: the read cannot be asked as the migration role here; the battery asks it';
      RAISE EXCEPTION 'proof skipped' USING ERRCODE = 'P0PRF';
    END;
    IF v_trail->'next'->>'step' IS DISTINCT FROM 'create_quote' THEN
      RAISE EXCEPTION 'proof: a deal with no quote says a quote is next, got %', v_trail->'next';
    END IF;

    INSERT INTO public.quotes (quote_number, lead_id, deal_id, status, subtotal_cents, tax_cents, total_cents)
    VALUES ('PROOF-' || left(md5(random()::text), 8), v_lead, v_deal, 'draft', 100000, 25000, 125000)
    RETURNING id, valid_until INTO v_quote, v_until;
    IF v_until IS DISTINCT FROM public.platform_today() + public.quote_valid_days() THEN
      RAISE EXCEPTION 'proof: a quote is born with a last day, got %', v_until;
    END IF;
    INSERT INTO public.quotes (quote_number, lead_id, status, valid_until, subtotal_cents, tax_cents, total_cents)
    VALUES ('PROOF-' || left(md5(random()::text), 8), v_lead, 'draft', DATE '2031-01-31', 0, 0, 0)
    RETURNING valid_until INTO v_until;
    IF v_until IS DISTINCT FROM DATE '2031-01-31' THEN
      RAISE EXCEPTION 'proof: a written last day is kept, got %', v_until;
    END IF;

    v_trail := public.deal_trail(v_deal);
    IF v_trail->'next'->>'step' IS DISTINCT FROM 'send_quote' OR v_trail->'next'->>'quote_id' IS DISTINCT FROM v_quote::text THEN
      RAISE EXCEPTION 'proof: a draft quote is next to send, got %', v_trail->'next';
    END IF;
    IF jsonb_array_length(v_trail->'quotes') <> 1 THEN
      RAISE EXCEPTION 'proof: the deal lists its quote, got %', v_trail->'quotes';
    END IF;

    UPDATE public.quotes SET status = 'sent', sent_at = now() WHERE id = v_quote;
    v_trail := public.deal_trail(v_deal);
    IF v_trail->'next'->>'step' IS DISTINCT FROM 'await_answer' THEN
      RAISE EXCEPTION 'proof: a sent quote waits for the customer, got %', v_trail->'next';
    END IF;

    RAISE EXCEPTION 'proof passed — rolling back' USING ERRCODE = 'P0PRF';
  EXCEPTION WHEN SQLSTATE 'P0PRF' THEN
    NULL;
  END;
END;
$proof$;

NOTIFY pgrst, 'reload schema';
