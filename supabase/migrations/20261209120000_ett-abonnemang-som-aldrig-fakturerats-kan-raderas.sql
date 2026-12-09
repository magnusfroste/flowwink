-- A subscription that was never invoiced can be deleted (optic, 2026-12-09).
--
-- Three subscriptions on optic were tests from August: no invoice, no event,
-- no dunning, no ticket. Nothing could remove them — no admin button, no
-- skill — and the two born from agreements (provider 'contract') could not
-- even be cancelled, since cancel_manual_subscription takes provider 'manual'
-- only. They counted as active in MRR, renewals and the portal.
--
-- delete_subscription(p_subscription_id) deletes ONE subscription, and only
-- when deleting it loses nothing the business must keep:
--   * an invoice that points at it refuses the deletion — the invoice is the
--     books' record (and its FK would silently drop the link: SET NULL);
--     cancel it instead;
--   * a Stripe subscription that is not cancelled refuses: deleting the row
--     would leave the customer billed at Stripe with nothing here to see it.
-- Its own rows go with it (events, usage, dunning: ON DELETE CASCADE); a
-- win-back send or a ticket keeps its row and loses the link (SET NULL).
-- The deletion is written to audit_logs with what the row was.
--
-- An admin's action (as delete-user is): the browser calls it, so EXECUTE
-- stays with authenticated and the body asks has_role(admin); the service
-- role passes for the platform's own callers.

CREATE OR REPLACE FUNCTION public.delete_subscription(p_subscription_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
DECLARE
  _sub public.subscriptions%ROWTYPE;
  _invoices integer;
BEGIN
  IF NOT (auth.role() = 'service_role' OR has_role(auth.uid(), 'admin'::app_role)) THEN
    RAISE EXCEPTION 'Only an admin can delete a subscription';
  END IF;

  SELECT * INTO _sub FROM public.subscriptions WHERE id = p_subscription_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'No subscription with id %', p_subscription_id;
  END IF;

  SELECT count(*) INTO _invoices FROM public.invoices WHERE subscription_id = p_subscription_id;
  IF _invoices > 0 THEN
    RAISE EXCEPTION 'This subscription has % invoice(s): it is part of the books and cannot be deleted. Cancel it instead.', _invoices;
  END IF;

  IF _sub.provider = 'stripe'
     AND _sub.provider_subscription_id IS NOT NULL
     AND _sub.status <> 'canceled'::subscription_status THEN
    RAISE EXCEPTION 'This subscription is still live at Stripe: cancel it first, so the customer is not billed for something that no longer exists here.';
  END IF;

  DELETE FROM public.subscriptions WHERE id = p_subscription_id;

  INSERT INTO public.audit_logs (action, entity_type, entity_id, user_id, metadata)
  VALUES (
    'delete_subscription',
    'subscription',
    p_subscription_id,
    auth.uid(),
    jsonb_build_object(
      'customer_email', _sub.customer_email,
      'customer_name', _sub.customer_name,
      'product_name', _sub.product_name,
      'status', _sub.status,
      'provider', _sub.provider,
      'created_at', _sub.created_at
    )
  );

  RETURN jsonb_build_object('ok', true, 'subscription_id', p_subscription_id, 'deleted', true);
END $$;

REVOKE ALL ON FUNCTION public.delete_subscription(uuid) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.delete_subscription(uuid) FROM anon;
GRANT EXECUTE ON FUNCTION public.delete_subscription(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.delete_subscription(uuid) TO service_role;
