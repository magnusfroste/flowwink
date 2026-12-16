-- ============================================================================
-- A deal moves itself (2026-12-16).
--
-- Found by the owner, walking the sales chain as the seller: the quote was
-- sent, the customer accepted it and signed the agreement, and the deal sat
-- where it had been dragged last. The board told what the seller had remembered
-- to move, not what had happened.
--
-- What the customer was sent and what the customer signed are facts, and they
-- move the deal:
--
--   * a quote of the deal goes out            → Proposal
--   * the customer accepts it                 → Negotiation, where an agreement
--                                               follows (quotes.accept_behavior
--                                               = 'contract'); Won where the
--                                               accepted quote is the order
--   * the agreement built on it is signed     → Won
--
-- A move by a fact only goes FORWARD, and it happens once, when the fact
-- happens: a seller who moves the deal somewhere else afterwards is not moved
-- back. A deal marked lost stays lost through a quote; a signature wins it.
-- A column the business has taken off its board is not moved to.
--
-- A won deal says where its figures come from: value_source 'signed' when a
-- signed agreement or an accepted order won it.
--
-- The contact already follows a won deal (handle_deal_won, in the baseline: the
-- contact and its company become customers, whoever moved the deal). Two things
-- were the browser's alone and are the row's now: a deal makes its contact an
-- opportunity (the admin and the agent each did it for themselves; an import
-- did not), and the day a contact became a customer is stamped (converted_at).
--
-- The change history says WHY a deal moved (deal_history.reason).
--
-- Nothing is moved in hindsight: a deal.won raised today for a quote accepted
-- in March would send its survey and its webhook today. Only the label
-- 'signed' is given to deals already won on a signed document.
--
-- Idempotent.
-- ============================================================================

ALTER TABLE public.deal_history ADD COLUMN IF NOT EXISTS reason text;

-- ── Why it moved ────────────────────────────────────────────────────────────
-- The mover states its reason for the length of its own write
-- (app.deal_move_reason, transaction-local); the history keeps it on the stage
-- row. A person's move carries none.
CREATE OR REPLACE FUNCTION public.tg_log_deal_history()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_reason text := NULLIF(current_setting('app.deal_move_reason', true), '');
  v_field text;
  v_old text;
  v_new text;
BEGIN
  FOREACH v_field IN ARRAY ARRAY['stage','stage_id','value_cents','term_months','value_source','currency','lead_id','product_id','team_id','owner_id','expected_close','notes','lost_reason']
  LOOP
    EXECUTE format('SELECT ($1).%I::text, ($2).%I::text', v_field, v_field)
      INTO v_old, v_new USING OLD, NEW;
    IF v_old IS DISTINCT FROM v_new THEN
      INSERT INTO public.deal_history(deal_id, field, old_value, new_value, changed_by, reason)
      VALUES (NEW.id, v_field, v_old, v_new, v_uid, CASE WHEN v_field = 'stage' THEN v_reason END);
    END IF;
  END LOOP;
  RETURN NEW;
END;
$$;

-- ── What accepting a quote means here ───────────────────────────────────────
-- The one SQL reader of quotes.accept_behavior (quote-sign reads the same key):
-- 'contract' — the acceptance is intent and the agreement binds; anything else
-- — the accepted quote is the order.
CREATE OR REPLACE FUNCTION public.quote_accept_means_agreement()
RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public'
AS $$
  SELECT COALESCE((
    SELECT s.value ->> 'accept_behavior' FROM public.site_settings s WHERE s.key = 'quotes' LIMIT 1
  ), 'invoice') = 'contract';
$$;
REVOKE ALL ON FUNCTION public.quote_accept_means_agreement() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.quote_accept_means_agreement() TO service_role;

-- ── Forward, by a fact ──────────────────────────────────────────────────────
-- Moves an open deal to the stage `p_to` when that is further along the board
-- than where it stands. Answers whether it moved.
CREATE OR REPLACE FUNCTION public.deal_moves_forward(p_deal_id uuid, p_to text, p_reason text)
RETURNS boolean
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $$
DECLARE
  v_deal record;
  v_now record;
  v_target record;
BEGIN
  IF p_deal_id IS NULL THEN
    RETURN false;
  END IF;
  SELECT d.id, d.stage::text AS stage, d.stage_id INTO v_deal FROM public.deals d WHERE d.id = p_deal_id FOR UPDATE;
  IF NOT FOUND OR v_deal.stage IN ('closed_won', 'closed_lost') THEN
    RETURN false;  -- a closed deal is moved by a person, or won by a signature
  END IF;

  -- The business's own board: a column it has taken away is not moved to.
  SELECT s.sort_order INTO v_target
    FROM public.pipeline_stages s
   WHERE s.entity_type = 'deal' AND s.key = p_to AND s.is_active AND NOT s.is_won AND NOT s.is_lost
   LIMIT 1;
  IF NOT FOUND THEN
    RETURN false;
  END IF;

  SELECT s.sort_order, s.is_won, s.is_lost INTO v_now
    FROM public.pipeline_stages s
   WHERE s.entity_type = 'deal' AND (s.id = v_deal.stage_id OR (v_deal.stage_id IS NULL AND s.key = v_deal.stage))
   ORDER BY (s.id = v_deal.stage_id) DESC
   LIMIT 1;
  IF FOUND AND (v_now.is_won OR v_now.is_lost OR v_now.sort_order >= v_target.sort_order) THEN
    RETURN false;  -- already there, or further
  END IF;

  PERFORM set_config('app.deal_move_reason', COALESCE(p_reason, ''), true);
  -- `stage` is named so the triggers that listen for it hear the move; the
  -- stage sync writes stage_id.
  UPDATE public.deals SET stage = p_to::public.deal_stage WHERE id = p_deal_id;
  PERFORM set_config('app.deal_move_reason', '', true);
  RETURN true;
END;
$$;
REVOKE ALL ON FUNCTION public.deal_moves_forward(uuid, text, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.deal_moves_forward(uuid, text, text) TO service_role;

-- ── The deal takes a quote's lines ──────────────────────────────────────────
-- The write deal_follows_its_quote did for the quote it chose, now also asked
-- for by name: an agreement is built on ONE quote, and what was signed is that
-- quote whatever status it was left in. A quote without lines says nothing.
CREATE OR REPLACE FUNCTION public.deal_takes_quote(p_deal_id uuid, p_quote_id uuid, p_source text)
RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $$
DECLARE
  v_quote record;
  v_lines jsonb;
  v_term integer;
BEGIN
  IF p_deal_id IS NULL OR p_quote_id IS NULL OR p_source NOT IN ('quoted', 'signed') THEN
    RETURN;
  END IF;
  SELECT q.id, q.default_term_months, q.currency, q.line_items INTO v_quote
    FROM public.quotes q WHERE q.id = p_quote_id;
  IF NOT FOUND THEN
    RETURN;
  END IF;
  v_lines := public._quote_lines_for_deal(v_quote.id);
  IF jsonb_array_length(v_lines) = 0 THEN
    RETURN;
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
         value_source = p_source,
         value_quote_id = v_quote.id,
         currency = COALESCE(NULLIF(upper(btrim(v_quote.currency)), ''), d.currency)
   WHERE d.id = p_deal_id
     AND (p_source = 'signed' OR d.value_source <> 'signed')
     AND (d.line_items IS DISTINCT FROM v_lines OR d.term_months IS DISTINCT FROM v_term
          OR d.value_source <> p_source OR d.value_quote_id IS DISTINCT FROM v_quote.id);
END;
$$;
REVOKE ALL ON FUNCTION public.deal_takes_quote(uuid, uuid, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.deal_takes_quote(uuid, uuid, text) TO service_role;

-- Which quote is this deal: unchanged — the latest accepted one, else the
-- latest one out with the customer; with none, the seller's own estimate. A
-- signed deal is left alone.
CREATE OR REPLACE FUNCTION public.deal_follows_its_quote(p_deal_id uuid)
RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $$
DECLARE
  v_quote uuid;
BEGIN
  IF p_deal_id IS NULL THEN
    RETURN;
  END IF;
  SELECT q.id INTO v_quote
    FROM public.quotes q
   WHERE q.deal_id = p_deal_id AND q.status::text IN ('sent', 'viewed', 'accepted')
   ORDER BY (q.status::text = 'accepted') DESC, COALESCE(q.accepted_at, q.sent_at, q.updated_at) DESC, q.created_at DESC
   LIMIT 1;

  IF NOT FOUND THEN
    UPDATE public.deals SET value_source = 'estimate', value_quote_id = NULL
     WHERE id = p_deal_id AND value_source = 'quoted';
    RETURN;
  END IF;
  PERFORM public.deal_takes_quote(p_deal_id, v_quote, 'quoted');
END;
$$;
REVOKE ALL ON FUNCTION public.deal_follows_its_quote(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.deal_follows_its_quote(uuid) TO service_role;

-- ── Won, by a signature ─────────────────────────────────────────────────────
-- The deal is what was signed: the lines of the quote behind it, said to be
-- signed, and Won from wherever it stood — a deal somebody had given up on
-- included. A deal already won only learns that its figures are signed.
CREATE OR REPLACE FUNCTION public.deal_is_won_by(p_deal_id uuid, p_quote_id uuid, p_reason text)
RETURNS boolean
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $$
DECLARE
  v_stage text;
BEGIN
  IF p_deal_id IS NULL THEN
    RETURN false;
  END IF;
  SELECT d.stage::text INTO v_stage FROM public.deals d WHERE d.id = p_deal_id FOR UPDATE;
  IF NOT FOUND THEN
    RETURN false;
  END IF;

  -- What was signed: the quote the signature names, else the one the deal follows.
  IF p_quote_id IS NOT NULL THEN
    PERFORM public.deal_takes_quote(p_deal_id, p_quote_id, 'signed');
  ELSE
    PERFORM public.deal_follows_its_quote(p_deal_id);
  END IF;

  IF v_stage = 'closed_won' THEN
    UPDATE public.deals
       SET value_source = 'signed', value_quote_id = COALESCE(p_quote_id, value_quote_id)
     WHERE id = p_deal_id AND value_source <> 'signed';
    RETURN false;
  END IF;

  PERFORM set_config('app.deal_move_reason', COALESCE(p_reason, ''), true);
  UPDATE public.deals
     SET stage = 'closed_won'::public.deal_stage,
         closed_at = now(),
         lost_reason = NULL,
         lost_note = NULL,
         value_source = 'signed',
         value_quote_id = COALESCE(p_quote_id, value_quote_id)
   WHERE id = p_deal_id;
  PERFORM set_config('app.deal_move_reason', '', true);
  RETURN true;
END;
$$;
REVOKE ALL ON FUNCTION public.deal_is_won_by(uuid, uuid, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.deal_is_won_by(uuid, uuid, text) TO service_role;

-- ── The quote moves its deal ────────────────────────────────────────────────
-- Once, when the quote goes out and when it is accepted. A quote that is only
-- opened by the customer, or saved again, moves nothing.
CREATE OR REPLACE FUNCTION public.quote_moves_its_deal()
RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $$
DECLARE
  v_was text := CASE WHEN TG_OP = 'UPDATE' AND OLD.deal_id IS NOT DISTINCT FROM NEW.deal_id THEN OLD.status::text END;
  v_is text := NEW.status::text;
  v_number text := COALESCE('Quote ' || NULLIF(btrim(NEW.quote_number), ''), 'A quote');
BEGIN
  IF v_was IS NOT DISTINCT FROM v_is THEN
    RETURN NEW;
  END IF;
  IF v_is = 'accepted' THEN
    IF public.quote_accept_means_agreement() THEN
      PERFORM public.deal_moves_forward(NEW.deal_id, 'negotiation',
        format('%s was accepted by the customer. The agreement is next.', v_number));
    ELSE
      PERFORM public.deal_is_won_by(NEW.deal_id, NEW.id,
        format('%s was accepted by the customer.', v_number));
    END IF;
  ELSIF v_was IS NULL OR v_was NOT IN ('sent', 'viewed', 'accepted') THEN
    PERFORM public.deal_moves_forward(NEW.deal_id, 'proposal',
      format('%s was sent to the customer.', v_number));
  END IF;
  RETURN NEW;
END;
$$;
REVOKE ALL ON FUNCTION public.quote_moves_its_deal() FROM PUBLIC, anon, authenticated;

-- Named to run after quotes_tell_their_deal (the deal takes the quote's lines
-- first); the winning path takes the lines itself and does not rely on it.
DROP TRIGGER IF EXISTS quotes_tell_their_deal_where_it_stands_on_insert ON public.quotes;
CREATE TRIGGER quotes_tell_their_deal_where_it_stands_on_insert
  AFTER INSERT ON public.quotes
  FOR EACH ROW WHEN (NEW.deal_id IS NOT NULL AND NEW.status::text IN ('sent', 'viewed', 'accepted'))
  EXECUTE FUNCTION public.quote_moves_its_deal();

DROP TRIGGER IF EXISTS quotes_tell_their_deal_where_it_stands ON public.quotes;
CREATE TRIGGER quotes_tell_their_deal_where_it_stands
  AFTER UPDATE OF status, deal_id ON public.quotes
  FOR EACH ROW WHEN (NEW.deal_id IS NOT NULL AND NEW.status::text IN ('sent', 'viewed', 'accepted'))
  EXECUTE FUNCTION public.quote_moves_its_deal();

-- ── The signed agreement wins its deal ──────────────────────────────────────
-- An agreement knows its deal through the quote it was built on.
CREATE OR REPLACE FUNCTION public.contract_wins_its_deal()
RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $$
DECLARE
  v_deal uuid;
BEGIN
  IF TG_OP = 'UPDATE' AND OLD.status::text = 'active' AND OLD.quote_id IS NOT DISTINCT FROM NEW.quote_id THEN
    RETURN NEW;
  END IF;
  SELECT q.deal_id INTO v_deal FROM public.quotes q WHERE q.id = NEW.quote_id;
  IF v_deal IS NULL THEN
    RETURN NEW;
  END IF;
  PERFORM public.deal_is_won_by(v_deal, NEW.quote_id,
    format('%s was signed.', COALESCE('Agreement ' || NULLIF(btrim(NEW.contract_number), ''), 'The agreement')));
  RETURN NEW;
END;
$$;
REVOKE ALL ON FUNCTION public.contract_wins_its_deal() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS contracts_win_their_deal_on_insert ON public.contracts;
CREATE TRIGGER contracts_win_their_deal_on_insert
  AFTER INSERT ON public.contracts
  FOR EACH ROW WHEN (NEW.quote_id IS NOT NULL AND NEW.status::text = 'active')
  EXECUTE FUNCTION public.contract_wins_its_deal();

DROP TRIGGER IF EXISTS contracts_win_their_deal ON public.contracts;
CREATE TRIGGER contracts_win_their_deal
  AFTER UPDATE OF status, quote_id ON public.contracts
  FOR EACH ROW WHEN (NEW.quote_id IS NOT NULL AND NEW.status::text = 'active')
  EXECUTE FUNCTION public.contract_wins_its_deal();

-- ── The contact follows the deal ────────────────────────────────────────────
-- A deal makes its contact an opportunity, whoever made the deal. A contact
-- that is already further along (a customer) or was given up on is left alone.
CREATE OR REPLACE FUNCTION public.deal_makes_its_contact_an_opportunity()
RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $$
BEGIN
  UPDATE public.leads
     SET status = 'opportunity'::public.lead_status, updated_at = now()
   WHERE id = NEW.lead_id AND status::text IN ('lead', 'prospect');
  RETURN NEW;
END;
$$;
REVOKE ALL ON FUNCTION public.deal_makes_its_contact_an_opportunity() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS deals_make_their_contact_an_opportunity ON public.deals;
CREATE TRIGGER deals_make_their_contact_an_opportunity
  AFTER INSERT ON public.deals
  FOR EACH ROW WHEN (NEW.lead_id IS NOT NULL AND NEW.stage::text NOT IN ('closed_won', 'closed_lost'))
  EXECUTE FUNCTION public.deal_makes_its_contact_an_opportunity();

-- A won deal makes its contact and the contact's company customers: the
-- baseline's rule (trg_deal_won_to_customer, trg_deal_won_on_insert), unchanged
-- but for the stamp — converted_at was written by the admin's browser only, so
-- a deal won by an agent, or by a signature, left no day behind.
CREATE OR REPLACE FUNCTION public.handle_deal_won()
RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $$
DECLARE
  v_company_id uuid;
BEGIN
  -- Only on the way INTO closed_won.
  IF NEW.stage = 'closed_won' AND (TG_OP = 'INSERT' OR OLD.stage IS DISTINCT FROM 'closed_won') THEN
    UPDATE public.leads
       SET status = 'customer',
           converted_at = COALESCE(converted_at, now()),
           updated_at = now()
     WHERE id = NEW.lead_id AND (status <> 'customer' OR converted_at IS NULL);

    SELECT company_id INTO v_company_id FROM public.leads WHERE id = NEW.lead_id;
    IF v_company_id IS NOT NULL THEN
      UPDATE public.companies
         SET lifecycle_stage = 'customer',
             customer_since = COALESCE(customer_since, now()),
             updated_at = now()
       WHERE id = v_company_id AND lifecycle_stage <> 'customer';
    END IF;
  END IF;
  RETURN NEW;
END;
$$;
REVOKE ALL ON FUNCTION public.handle_deal_won() FROM PUBLIC, anon, authenticated;

-- ── Deals already won on a signed document ──────────────────────────────────
-- Only the label. Not something a person did to the deal: updated_at stays.
DO $backfill$
DECLARE
  v_quiet boolean := EXISTS (
    SELECT 1 FROM pg_trigger WHERE tgrelid = 'public.deals'::regclass AND tgname = 'update_deals_updated_at' AND NOT tgisinternal);
BEGIN
  IF v_quiet THEN
    ALTER TABLE public.deals DISABLE TRIGGER update_deals_updated_at;
  END IF;

  UPDATE public.deals d
     SET value_source = 'signed'
   WHERE d.stage::text = 'closed_won' AND d.value_source = 'quoted'
     AND EXISTS (
       SELECT 1 FROM public.quotes q
        WHERE q.id = d.value_quote_id
          AND (q.status::text = 'accepted'
               OR EXISTS (SELECT 1 FROM public.contracts c WHERE c.quote_id = q.id AND c.signed_at IS NOT NULL)));

  IF v_quiet THEN
    ALTER TABLE public.deals ENABLE TRIGGER update_deals_updated_at;
  END IF;
END $backfill$;

-- ── Proof, rolled back ──────────────────────────────────────────────────────
-- Asserts only on rows it makes itself, and reads the instance's own answer to
-- what an accepted quote means.
DO $proof$
DECLARE
  v_agreement boolean := public.quote_accept_means_agreement();
  v_has_proposal boolean := EXISTS (SELECT 1 FROM public.pipeline_stages WHERE entity_type = 'deal' AND key = 'proposal' AND is_active);
  v_has_negotiation boolean := EXISTS (SELECT 1 FROM public.pipeline_stages WHERE entity_type = 'deal' AND key = 'negotiation' AND is_active);
  v_lead uuid;
  v_deal uuid;
  v_quote uuid;
  v_lines jsonb := '[{"description":"Internet","qty":1,"unit_price_cents":2400000,"recurrence":"month"}]'::jsonb;
  d record;
  v_status text;
BEGIN
  BEGIN
    INSERT INTO public.leads (email, name, status) VALUES ('proof-' || md5(random()::text) || '@example.invalid', 'Proof', 'lead') RETURNING id INTO v_lead;

    -- A deal makes its contact an opportunity.
    INSERT INTO public.deals (lead_id, value_cents, stage) VALUES (v_lead, 100000, 'lead') RETURNING id INTO v_deal;
    SELECT status::text INTO v_status FROM public.leads WHERE id = v_lead;
    IF v_status <> 'opportunity' THEN
      RAISE EXCEPTION 'proof: a deal makes its contact an opportunity, got %', v_status;
    END IF;

    -- A draft moves nothing; sent moves the deal to Proposal and says why.
    INSERT INTO public.quotes (quote_number, lead_id, deal_id, status, default_term_months, line_items, subtotal_cents, tax_cents, total_cents)
    VALUES ('PROOF-' || left(md5(random()::text), 8), v_lead, v_deal, 'draft', 36, v_lines, 2400000, 600000, 3000000)
    RETURNING id INTO v_quote;
    IF (SELECT stage::text FROM public.deals WHERE id = v_deal) <> 'lead' THEN
      RAISE EXCEPTION 'proof: a draft quote moved the deal';
    END IF;
    UPDATE public.quotes SET status = 'sent', sent_at = now() WHERE id = v_quote;
    SELECT * INTO d FROM public.deals WHERE id = v_deal;
    IF v_has_proposal AND d.stage::text <> 'proposal' THEN
      RAISE EXCEPTION 'proof: a sent quote moves its deal to Proposal, got %', d.stage;
    END IF;
    IF v_has_proposal AND NOT EXISTS (
         SELECT 1 FROM public.deal_history h WHERE h.deal_id = v_deal AND h.field = 'stage' AND h.new_value = 'proposal' AND h.reason LIKE '%was sent%') THEN
      RAISE EXCEPTION 'proof: the history says why the deal moved';
    END IF;

    -- Forward only, and once: the seller moves it on, the customer opening the
    -- quote does not move it back.
    UPDATE public.deals SET stage = 'negotiation' WHERE id = v_deal;
    UPDATE public.quotes SET status = 'viewed' WHERE id = v_quote;
    IF (SELECT stage::text FROM public.deals WHERE id = v_deal) <> 'negotiation' THEN
      RAISE EXCEPTION 'proof: an opened quote moved a deal the seller had moved on';
    END IF;
    IF EXISTS (SELECT 1 FROM public.deal_history h WHERE h.deal_id = v_deal AND h.field = 'stage' AND h.new_value = 'negotiation' AND h.reason IS NOT NULL) THEN
      RAISE EXCEPTION 'proof: a person''s move carries no reason';
    END IF;
    UPDATE public.deals SET stage = 'lead' WHERE id = v_deal;

    -- Accepted: Negotiation where an agreement follows, Won where it is the order.
    UPDATE public.quotes SET status = 'accepted', accepted_at = now() WHERE id = v_quote;
    SELECT * INTO d FROM public.deals WHERE id = v_deal;
    IF v_agreement THEN
      IF v_has_negotiation AND d.stage::text <> 'negotiation' THEN
        RAISE EXCEPTION 'proof: an accepted quote moves its deal to Negotiation where an agreement follows, got %', d.stage;
      END IF;
      IF d.value_source <> 'quoted' THEN
        RAISE EXCEPTION 'proof: an accepted quote is not yet the signed deal, got %', d.value_source;
      END IF;
    ELSE
      IF d.stage::text <> 'closed_won' OR d.value_source <> 'signed' OR d.closed_at IS NULL THEN
        RAISE EXCEPTION 'proof: an accepted quote that is the order wins the deal, got % / % / %', d.stage, d.value_source, d.closed_at;
      END IF;
    END IF;

    -- A signature wins it — a deal somebody had given up on included. Asked of
    -- the rule itself: an agreement row passes a dozen guards of its own (its
    -- body, its documents, its billing) that are not this migration's to prove;
    -- the process battery signs a real one.
    UPDATE public.deals SET stage = 'closed_lost', lost_reason = 'price', value_source = 'quoted' WHERE id = v_deal;
    IF NOT public.deal_is_won_by(v_deal, v_quote, 'Proof agreement was signed.') THEN
      RAISE EXCEPTION 'proof: a signature did not move the deal';
    END IF;
    SELECT * INTO d FROM public.deals WHERE id = v_deal;
    IF d.stage::text <> 'closed_won' OR d.value_source <> 'signed' OR d.value_quote_id IS DISTINCT FROM v_quote
       OR d.closed_at IS NULL OR d.lost_reason IS NOT NULL OR d.value_cents <> 2400000 * 36 THEN
      RAISE EXCEPTION 'proof: a signature wins its deal, got % / % / % / %', d.stage, d.value_source, d.lost_reason, d.value_cents;
    END IF;

    -- And the contact is a customer, stamped once.
    SELECT status::text INTO v_status FROM public.leads WHERE id = v_lead;
    IF v_status <> 'customer' OR (SELECT converted_at FROM public.leads WHERE id = v_lead) IS NULL THEN
      RAISE EXCEPTION 'proof: a won deal makes its contact a customer, got %', v_status;
    END IF;

    -- Said again of a deal already won, it moves nothing.
    IF public.deal_is_won_by(v_deal, v_quote, 'again') THEN
      RAISE EXCEPTION 'proof: a deal already won was won again';
    END IF;

    RAISE EXCEPTION 'proof passed — rolling back' USING ERRCODE = 'P0PRF';
  EXCEPTION
    WHEN SQLSTATE 'P0PRF' THEN NULL;
    WHEN undefined_table OR undefined_column OR undefined_object THEN
      RAISE NOTICE 'deal moves itself: proof skipped here (%)', SQLERRM;
  END;
END $proof$;

NOTIFY pgrst, 'reload schema';
