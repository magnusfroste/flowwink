-- ============================================================================
-- The pipeline says what the customer has in hand (2026-12-17).
--
-- A deal's figures are the seller's own estimate, or what the customer was
-- sent (value_source: estimate | quoted | signed). Two things were missing:
--
--   * An agreement drafted straight from a deal and sent for signature IS what
--     the customer was sent, and the deal still read "Estimate": its lines
--     could be changed behind an agreement the customer was reading.
--   * Nothing counted the two apart. The pipeline was one sum of what
--     customers had been offered and what sellers hoped for.
--
-- Now: sent for signature, the deal's lines are the agreement's and its
-- figures are `quoted` (no value_quote_id — the document is the agreement).
-- Declined, withdrawn or deleted, the deal is an estimate again. A quote of the
-- deal that is out still wins: it is the newer word to the customer.
--
-- Idempotent.
-- ============================================================================

-- What the customer has in hand decides where the deal's figures come from: a
-- live quote of the deal, else an agreement drafted straight from it that is
-- out for signature, else nothing — the seller's own estimate.
CREATE OR REPLACE FUNCTION public.deal_follows_its_quote(p_deal_id uuid)
RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $$
DECLARE
  v_quote uuid;
  v_lines jsonb;
BEGIN
  IF p_deal_id IS NULL THEN
    RETURN;
  END IF;
  SELECT q.id INTO v_quote
    FROM public.quotes q
   WHERE q.deal_id = p_deal_id AND q.status::text IN ('sent', 'viewed', 'accepted')
   ORDER BY (q.status::text = 'accepted') DESC, COALESCE(q.accepted_at, q.sent_at, q.updated_at) DESC, q.created_at DESC
   LIMIT 1;
  IF FOUND THEN
    PERFORM public.deal_takes_quote(p_deal_id, v_quote, 'quoted');
    RETURN;
  END IF;

  SELECT c.line_items INTO v_lines
    FROM public.contracts c
   WHERE c.deal_id = p_deal_id AND c.quote_id IS NULL AND c.status::text = 'pending_signature'
     AND jsonb_typeof(c.line_items) = 'array' AND jsonb_array_length(c.line_items) > 0
   ORDER BY c.sent_at DESC NULLS LAST, c.created_at DESC
   LIMIT 1;
  IF FOUND THEN
    UPDATE public.deals
       SET line_items = v_lines, value_source = 'quoted', value_quote_id = NULL
     WHERE id = p_deal_id AND value_source <> 'signed'
       AND (line_items IS DISTINCT FROM v_lines OR value_source <> 'quoted' OR value_quote_id IS NOT NULL);
    RETURN;
  END IF;

  UPDATE public.deals SET value_source = 'estimate', value_quote_id = NULL
   WHERE id = p_deal_id AND value_source = 'quoted';
END;
$$;
REVOKE ALL ON FUNCTION public.deal_follows_its_quote(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.deal_follows_its_quote(uuid) TO service_role;

-- An agreement drafted straight from a deal goes out, or stops being out: the
-- deal asks again what the customer has. The signature is not this rule's —
-- contract_wins_its_deal writes what was signed.
CREATE OR REPLACE FUNCTION public.contract_tells_its_deal_what_was_sent()
RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $$
BEGIN
  IF TG_OP = 'DELETE' THEN
    PERFORM public.deal_follows_its_quote(OLD.deal_id);
    RETURN OLD;
  END IF;
  PERFORM public.deal_follows_its_quote(NEW.deal_id);
  RETURN NEW;
END;
$$;
REVOKE ALL ON FUNCTION public.contract_tells_its_deal_what_was_sent() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS contracts_tell_their_deal_what_was_sent ON public.contracts;
CREATE TRIGGER contracts_tell_their_deal_what_was_sent
  AFTER UPDATE OF status ON public.contracts
  FOR EACH ROW WHEN (NEW.quote_id IS NULL AND NEW.deal_id IS NOT NULL AND OLD.status IS DISTINCT FROM NEW.status
                     AND (OLD.status::text = 'pending_signature' OR NEW.status::text = 'pending_signature')
                     AND NEW.status::text <> 'active')
  EXECUTE FUNCTION public.contract_tells_its_deal_what_was_sent();

DROP TRIGGER IF EXISTS contracts_gone_tell_their_deal ON public.contracts;
CREATE TRIGGER contracts_gone_tell_their_deal
  AFTER DELETE ON public.contracts
  FOR EACH ROW WHEN (OLD.quote_id IS NULL AND OLD.deal_id IS NOT NULL AND OLD.status::text = 'pending_signature')
  EXECUTE FUNCTION public.contract_tells_its_deal_what_was_sent();

-- What is true today, written down: an agreement that is out for signature now.
DO $$
DECLARE
  v_deal uuid;
BEGIN
  FOR v_deal IN
    SELECT DISTINCT c.deal_id FROM public.contracts c
     WHERE c.quote_id IS NULL AND c.deal_id IS NOT NULL AND c.status::text = 'pending_signature'
  LOOP
    PERFORM public.deal_follows_its_quote(v_deal);
  END LOOP;
END;
$$;

NOTIFY pgrst, 'reload schema';
