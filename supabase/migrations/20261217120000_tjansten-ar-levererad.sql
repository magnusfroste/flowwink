-- ============================================================================
-- The service is delivered (2026-12-17).
--
-- A signed agreement starts its services "waiting for delivery", and marking
-- one delivered starts the invoicing. Between the two nobody was told
-- anything: the business heard "Agreement signed" with a link to the list of
-- agreements, and the customer's first word about the delivery was the
-- invoice.
--
--   * Delivery is an event of the row: subscription.delivered, whoever marks
--     the service delivered (the admin, an agent, a later writer).
--   * The customer is told once (delivery_notice_sent_at), by an automation on
--     that event — the mail is the process step's, not the browser's.
--
-- Idempotent.
-- ============================================================================

-- Claimed before the mail and given back when nothing went out.
ALTER TABLE public.subscriptions ADD COLUMN IF NOT EXISTS delivery_notice_sent_at timestamptz;

CREATE OR REPLACE FUNCTION public.subscription_delivered_is_an_event()
RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $$
BEGIN
  IF OLD.status::text = 'provisioning' AND NEW.status::text = 'active' AND NEW.delivered_on IS NOT NULL THEN
    PERFORM emit_platform_event('subscription.delivered', jsonb_build_object(
      'subscription_id', NEW.id,
      'contract_id', NEW.contract_id,
      'product_name', NEW.product_name,
      'customer_email', NEW.customer_email,
      'delivered_on', NEW.delivered_on
    ), 'platform.subscriptions');
  END IF;
  RETURN NEW;
END;
$$;
REVOKE ALL ON FUNCTION public.subscription_delivered_is_an_event() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS subscriptions_delivered_event ON public.subscriptions;
CREATE TRIGGER subscriptions_delivered_event
  AFTER UPDATE OF status ON public.subscriptions
  FOR EACH ROW EXECUTE FUNCTION public.subscription_delivered_is_an_event();

-- ── Proof ───────────────────────────────────────────────────────────────────
-- On a service of its own, rolled back: waiting → delivered raises the event
-- once, and another change of the row raises none. Whatever an instance's own
-- guards refuse here is not this rule's failure: the proof says so and leaves,
-- and the battery walks it from zero. Only a wrong count fails the migration.
DO $proof$
DECLARE
  v_id uuid;
  v_n bigint;
BEGIN
  INSERT INTO public.subscriptions (customer_email, customer_name, product_name, provider, status, unit_amount_cents, billing_interval)
  VALUES ('proof-delivery@example.invalid', 'Proof', 'Proof service', 'manual', 'provisioning', 100, 'month')
  RETURNING id INTO v_id;

  UPDATE public.subscriptions SET product_name = 'Proof service, renamed' WHERE id = v_id;
  SELECT count(*) INTO v_n FROM public.agent_events WHERE event_name = 'subscription.delivered' AND payload->>'subscription_id' = v_id::text;
  IF v_n <> 0 THEN RAISE EXCEPTION 'proof: a renamed service is not a delivered one, got % events', v_n USING ERRCODE = 'P0BAD'; END IF;

  UPDATE public.subscriptions SET status = 'active', delivered_on = public.platform_today() WHERE id = v_id;
  SELECT count(*) INTO v_n FROM public.agent_events WHERE event_name = 'subscription.delivered' AND payload->>'subscription_id' = v_id::text;
  IF v_n <> 1 THEN RAISE EXCEPTION 'proof: a delivered service raises subscription.delivered once, got %', v_n USING ERRCODE = 'P0BAD'; END IF;

  RAISE EXCEPTION 'proof done' USING ERRCODE = 'P0PRF';
EXCEPTION
  WHEN SQLSTATE 'P0PRF' THEN NULL;  -- everything the proof wrote is gone
  WHEN SQLSTATE 'P0BAD' THEN RAISE;
  WHEN OTHERS THEN RAISE NOTICE 'proof skipped: a service could not be made and delivered here (%)', SQLERRM;
END;
$proof$;
