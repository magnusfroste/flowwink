-- ============================================================================
-- An invoice with no agreement is reminded too (2026-12-17).
--
-- An agreement's invoices are reminded by themselves since this morning. An
-- invoice made by hand, from a quote or from timesheets was not: the sweep that
-- would do it (send_dunning_reminders) was never scheduled, and could not be —
-- it wrote a reminder for EVERY overdue invoice EVERY day it ran, back to the
-- oldest one on the instance.
--
--   * One rule for every invoice: claim_invoice_reminders(). The plan is the
--     agreement's when the invoice has one, the business's when it has none
--     (site_settings.invoice_reminders: on, 7 and 14 days after the due date,
--     until someone says otherwise). The three never are the same: a burst,
--     hindsight, twice within two days.
--   * claim_contract_invoice_reminders() asks that rule for the agreements.
--   * send_dunning_reminders(boolean), the daily ladder, is gone. Its ledger
--     invoice_dunning_actions stays as history; nothing writes it.
--   * The ledger of what went out is the one the invoice page already reads
--     (contract_invoice_reminders, contract_id empty for these), now readable
--     by the people who may read invoices.
--
-- Idempotent.
-- ============================================================================

-- ── The business's plan ─────────────────────────────────────────────────────
-- NULL = switched off. An empty list = on, with no day set. Anything unread
-- (no row, a wrong shape) = the default, so a half-written setting never
-- silences the reminders or sends them on a day nobody chose.
CREATE OR REPLACE FUNCTION public._reminder_days_from(p_setting jsonb)
RETURNS integer[]
LANGUAGE plpgsql IMMUTABLE
AS $$
DECLARE
  v_days integer[];
BEGIN
  IF p_setting IS NULL OR jsonb_typeof(p_setting) <> 'object' THEN RETURN ARRAY[7, 14]; END IF;
  IF jsonb_typeof(p_setting->'enabled') = 'boolean' AND NOT (p_setting->>'enabled')::boolean THEN RETURN NULL; END IF;
  IF jsonb_typeof(p_setting->'days') <> 'array' THEN RETURN ARRAY[7, 14]; END IF;
  SELECT COALESCE(array_agg(DISTINCT d ORDER BY d), ARRAY[]::integer[]) INTO v_days
    FROM (SELECT (e #>> '{}')::integer AS d
            FROM jsonb_array_elements(p_setting->'days') AS e
           WHERE jsonb_typeof(e) = 'number' AND (e #>> '{}') ~ '^-?[0-9]{1,3}$') x;
  RETURN v_days;
END;
$$;

CREATE OR REPLACE FUNCTION public.invoice_reminder_days()
RETURNS integer[]
LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public'
AS $$
  SELECT public._reminder_days_from((SELECT s.value FROM public.site_settings s WHERE s.key = 'invoice_reminders'));
$$;
REVOKE ALL ON FUNCTION public._reminder_days_from(jsonb) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.invoice_reminder_days() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public._reminder_days_from(jsonb) TO service_role;
GRANT EXECUTE ON FUNCTION public.invoice_reminder_days() TO service_role;

-- The plan is the invoicing people's to set (Invoices → Aging Report), as the
-- payment details are: the matrix, not a role list.
DROP POLICY IF EXISTS "Invoice reminder plan creatable by invoicing roles" ON public.site_settings;
CREATE POLICY "Invoice reminder plan creatable by invoicing roles" ON public.site_settings
  FOR INSERT TO authenticated
  WITH CHECK (key = 'invoice_reminders' AND public.can_access_module(auth.uid(), 'invoicing'));
DROP POLICY IF EXISTS "Invoice reminder plan editable by invoicing roles" ON public.site_settings;
CREATE POLICY "Invoice reminder plan editable by invoicing roles" ON public.site_settings
  FOR UPDATE TO authenticated
  USING (key = 'invoice_reminders' AND public.can_access_module(auth.uid(), 'invoicing'))
  WITH CHECK (key = 'invoice_reminders' AND public.can_access_module(auth.uid(), 'invoicing'));

-- ── Which reminders are due ─────────────────────────────────────────────────
-- An invoice that was mailed to the customer, is unpaid, and has reached a day
-- of its plan it has not been reminded on. p_scope says whose plan:
--   'agreement'  the invoices of an agreement whose switch is on, on its days;
--   'business'   the invoices of no agreement, on the business's days.
-- With p_dry_run it only answers; otherwise each one is claimed (at most
-- p_limit) and the caller sends it and settles the claim.
CREATE OR REPLACE FUNCTION public.claim_invoice_reminders(
  p_dry_run boolean DEFAULT false, p_limit integer DEFAULT 20, p_scope text DEFAULT 'business')
RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $$
DECLARE
  v_today date := public.platform_today();
  v_business integer[] := public.invoice_reminder_days();
  v_due jsonb := '[]'::jsonb;
  v_held jsonb := '[]'::jsonb;
  v_id uuid;
  r record;
BEGIN
  IF auth.role() IS DISTINCT FROM 'service_role' THEN
    RAISE EXCEPTION 'claim_invoice_reminders: not allowed for this caller' USING ERRCODE = 'insufficient_privilege';
  END IF;
  IF p_scope IS NULL OR p_scope NOT IN ('agreement', 'business') THEN
    RAISE EXCEPTION 'claim_invoice_reminders: p_scope is agreement or business, got %', COALESCE(p_scope, 'null');
  END IF;
  -- The business has switched its reminders off: nothing is due, nothing is held.
  IF p_scope = 'business' AND v_business IS NULL THEN
    RETURN jsonb_build_object('today', v_today, 'due', v_due, 'held', v_held, 'switched_off', true);
  END IF;

  FOR r IN
    WITH open AS (
      SELECT i.id, i.invoice_number, i.public_token, i.due_date, i.emailed_at, i.contract_id, c.contract_number,
             COALESCE(NULLIF(btrim(i.customer_email), ''), NULLIF(btrim(c.counterparty_email), '')) AS recipient,
             -- The newest day of the plan that has come: one reminder, never a burst.
             (SELECT max(o)
                FROM unnest(CASE WHEN i.contract_id IS NULL THEN v_business ELSE c.billing_reminder_offsets END) AS o
               WHERE i.due_date + o <= v_today) AS offset_days
        FROM public.invoices i
        LEFT JOIN public.contracts c ON c.id = i.contract_id
       WHERE i.status::text IN ('sent', 'overdue', 'partially_paid')
         AND i.invoice_type = 'invoice'
         AND i.due_date IS NOT NULL
         AND COALESCE(i.total_cents, 0) > 0
         AND COALESCE(i.paid_amount_cents, 0) < i.total_cents
         AND CASE WHEN p_scope = 'agreement'
                  THEN i.contract_id IS NOT NULL AND c.billing_reminders_enabled
                  ELSE i.contract_id IS NULL
                       -- A subscription whose failed payment is being chased has its own
                       -- letters (the dunning sequence): one voice about one debt.
                       AND NOT EXISTS (SELECT 1 FROM public.dunning_sequences d
                                        WHERE d.subscription_id = i.subscription_id AND d.status IN ('active', 'paused'))
             END
    )
    SELECT o.*, v_today - (o.due_date + o.offset_days) AS days_late
      FROM open o
     WHERE o.offset_days IS NOT NULL
       -- Never in hindsight: a day that passed more than three days ago is a person's matter.
       AND v_today - (o.due_date + o.offset_days) <= 3
       AND NOT EXISTS (
             SELECT 1 FROM public.contract_invoice_reminders l
              WHERE l.invoice_id = o.id AND l.offset_days = o.offset_days
                AND (l.status = 'sent' OR l.sent_at > now() - interval '1 hour'))
       -- Never twice within two days, whoever sent the last one: every reminder
       -- mail is written to the audit log by the rail that sends it.
       AND NOT EXISTS (
             SELECT 1 FROM public.audit_logs a
              WHERE a.entity_type = 'invoice' AND a.entity_id::text = o.id::text
                AND a.action = 'invoice.reminder_sent' AND a.created_at > now() - interval '2 days')
     ORDER BY o.due_date, o.invoice_number
  LOOP
    IF r.emailed_at IS NULL THEN
      v_held := v_held || jsonb_build_object('invoice_id', r.id, 'invoice_number', r.invoice_number, 'why', 'never_mailed');
      CONTINUE;
    ELSIF r.recipient IS NULL THEN
      v_held := v_held || jsonb_build_object('invoice_id', r.id, 'invoice_number', r.invoice_number, 'why', 'no_email');
      CONTINUE;
    END IF;
    EXIT WHEN jsonb_array_length(v_due) >= GREATEST(COALESCE(p_limit, 20), 1);

    v_id := NULL;
    IF NOT p_dry_run THEN
      INSERT INTO public.contract_invoice_reminders AS l (invoice_id, contract_id, offset_days, triggered_by, recipient, status, sent_at)
      VALUES (r.id, r.contract_id, r.offset_days, 'automation', r.recipient, 'claimed', now())
      ON CONFLICT (invoice_id, offset_days) DO UPDATE SET sent_at = now(), recipient = EXCLUDED.recipient
        WHERE l.status = 'claimed' AND l.sent_at <= now() - interval '1 hour'
      RETURNING l.id INTO v_id;
      CONTINUE WHEN v_id IS NULL;  -- another run has it
    END IF;

    v_due := v_due || jsonb_build_object(
      'reminder_id', v_id, 'invoice_id', r.id, 'invoice_number', r.invoice_number, 'public_token', r.public_token,
      'contract_id', r.contract_id, 'contract_number', r.contract_number, 'recipient', r.recipient,
      'due_date', r.due_date, 'offset_days', r.offset_days, 'days_from_due', v_today - r.due_date);
  END LOOP;

  RETURN jsonb_build_object('today', v_today, 'due', v_due, 'held', v_held);
END;
$$;
REVOKE ALL ON FUNCTION public.claim_invoice_reminders(boolean, integer, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.claim_invoice_reminders(boolean, integer, text) TO service_role;

-- The agreements' own name for it: the same rule, their scope. Kept for a
-- caller deployed before this migration.
CREATE OR REPLACE FUNCTION public.claim_contract_invoice_reminders(p_dry_run boolean DEFAULT false, p_limit integer DEFAULT 20)
RETURNS jsonb
LANGUAGE sql SECURITY DEFINER SET search_path TO 'public'
AS $$
  SELECT public.claim_invoice_reminders(p_dry_run, p_limit, 'agreement');
$$;
REVOKE ALL ON FUNCTION public.claim_contract_invoice_reminders(boolean, integer) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.claim_contract_invoice_reminders(boolean, integer) TO service_role;

-- ── The daily ladder is gone ────────────────────────────────────────────────
-- It reminded every overdue invoice on every run. The skill of the same name
-- now runs the rule above; the table keeps what was written.
DROP FUNCTION IF EXISTS public.send_dunning_reminders(boolean);
COMMENT ON TABLE public.invoice_dunning_actions IS
  'History of the invoice reminder ladder that ran until 2026-12-17. Nothing writes it: which reminder is due is claim_invoice_reminders(), and what went out is contract_invoice_reminders.';

-- ── Who reads what went out ─────────────────────────────────────────────────
-- The invoice page shows the reminders of an invoice. The ledger was readable
-- by the agreements' people only; an invoice is the invoicing people's too.
DROP POLICY IF EXISTS "Invoicing staff read invoice reminders" ON public.contract_invoice_reminders;
CREATE POLICY "Invoicing staff read invoice reminders"
  ON public.contract_invoice_reminders FOR SELECT TO authenticated
  USING (public.can_access_module(auth.uid(), 'invoicing'));
COMMENT ON TABLE public.contract_invoice_reminders IS
  'The payment reminders that went out, one row per invoice and day of its plan (status claimed | sent). contract_id is empty for an invoice that belongs to no agreement.';

-- ── Proof ───────────────────────────────────────────────────────────────────
-- What cannot depend on the instance: how the plan is read. The rule on rows
-- is walked by the battery from zero (an invoice here would wake the booking
-- triggers of a live instance).
DO $proof$
DECLARE
  v integer[];
BEGIN
  IF public._reminder_days_from(NULL) IS DISTINCT FROM ARRAY[7, 14] THEN
    RAISE EXCEPTION 'proof: no setting means 7 and 14 days after the due date';
  END IF;
  IF public._reminder_days_from('{"enabled": false, "days": [7, 14]}'::jsonb) IS NOT NULL THEN
    RAISE EXCEPTION 'proof: switched off means no plan';
  END IF;
  v := public._reminder_days_from('{"enabled": true, "days": [20, 5, 5, "x", 2.5, 4000]}'::jsonb);
  IF v IS DISTINCT FROM ARRAY[5, 20] THEN
    RAISE EXCEPTION 'proof: the days are whole numbers, once each, in order; got %', v;
  END IF;
  v := public._reminder_days_from('{"days": []}'::jsonb);
  IF v IS NULL OR cardinality(v) <> 0 THEN
    RAISE EXCEPTION 'proof: on with no day set is an empty plan, not the default';
  END IF;
  IF public._reminder_days_from('{"days": "7, 14"}'::jsonb) IS DISTINCT FROM ARRAY[7, 14] THEN
    RAISE EXCEPTION 'proof: a setting of the wrong shape is the default';
  END IF;
  IF to_regprocedure('public.send_dunning_reminders(boolean)') IS NOT NULL THEN
    RAISE EXCEPTION 'proof: the daily ladder is still callable';
  END IF;
  IF has_function_privilege('authenticated', 'public.claim_invoice_reminders(boolean, integer, text)', 'EXECUTE')
     OR has_function_privilege('anon', 'public.claim_invoice_reminders(boolean, integer, text)', 'EXECUTE') THEN
    RAISE EXCEPTION 'proof: the rule is the service role''s to ask';
  END IF;
END;
$proof$;

NOTIFY pgrst, 'reload schema';
