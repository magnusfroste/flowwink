-- ============================================================================
-- The reminder goes out (2026-12-17).
--
-- An agreement has a switch, "Send payment reminders", on by default, and the
-- days they are sent on. Nothing sent them: the loop that did lives in an edge
-- function no schedule calls, and wrote its own English mail. The owner read
-- the switch as a promise; no customer was ever reminded.
--
--   * Which invoice is due for a reminder is one rule, here:
--     claim_contract_invoice_reminders(). The mail is the invoice mail rail's
--     (comms-send, the invoice_reminder template in the customer's language),
--     run every morning by an automation.
--   * Once per invoice and day in the plan. Never in hindsight: a reminder
--     whose day passed more than three days ago is not sent, so switching this
--     on mails nobody about last quarter. Never a burst: only the newest day
--     that has come. Never twice within two days, whoever sent the last one.
--   * A new agreement reminds 7 and 14 days after the due date. The old
--     default also reminded three days BEFORE it, every month, a customer who
--     pays on the due date; a row still holding that untouched default takes
--     the new one. Nothing was ever sent on it.
--
-- Idempotent.
-- ============================================================================

-- ── The ledger says whether the mail went ───────────────────────────────────
-- A row was "sent" the moment it was written. Now it is claimed before the
-- send and settled after: sent, or given back.
ALTER TABLE public.contract_invoice_reminders
  ADD COLUMN IF NOT EXISTS status text NOT NULL DEFAULT 'sent';
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'contract_invoice_reminders_status_check') THEN
    ALTER TABLE public.contract_invoice_reminders
      ADD CONSTRAINT contract_invoice_reminders_status_check CHECK (status IN ('claimed', 'sent'));
  END IF;
END $$;

-- ── The plan of a new agreement ─────────────────────────────────────────────
ALTER TABLE public.contracts ALTER COLUMN billing_reminder_offsets SET DEFAULT ARRAY[7, 14]::integer[];
UPDATE public.contracts SET billing_reminder_offsets = ARRAY[7, 14]::integer[]
 WHERE billing_reminder_offsets = ARRAY[-3, 7, 14]::integer[];

-- ── Which reminders are due ─────────────────────────────────────────────────
-- An agreement's invoice that was mailed to the customer, is unpaid, and has
-- reached a day of the agreement's plan it has not been reminded on. With
-- p_dry_run it only answers; otherwise each one is claimed (at most p_limit)
-- and the caller sends it and settles the claim.
CREATE OR REPLACE FUNCTION public.claim_contract_invoice_reminders(p_dry_run boolean DEFAULT false, p_limit integer DEFAULT 20)
RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $$
DECLARE
  v_today date := public.platform_today();
  v_due jsonb := '[]'::jsonb;
  v_held jsonb := '[]'::jsonb;
  v_id uuid;
  r record;
BEGIN
  IF auth.role() IS DISTINCT FROM 'service_role' THEN
    RAISE EXCEPTION 'claim_contract_invoice_reminders: not allowed for this caller' USING ERRCODE = 'insufficient_privilege';
  END IF;

  FOR r IN
    WITH open AS (
      SELECT i.id, i.invoice_number, i.public_token, i.due_date, i.emailed_at, i.contract_id, c.contract_number,
             COALESCE(NULLIF(btrim(i.customer_email), ''), NULLIF(btrim(c.counterparty_email), '')) AS recipient,
             -- The newest day of the plan that has come: one reminder, never a burst.
             (SELECT max(o) FROM unnest(c.billing_reminder_offsets) AS o WHERE i.due_date + o <= v_today) AS offset_days
        FROM public.invoices i
        JOIN public.contracts c ON c.id = i.contract_id
       WHERE i.status::text IN ('sent', 'overdue', 'partially_paid')
         AND i.due_date IS NOT NULL
         AND COALESCE(i.total_cents, 0) > 0
         AND COALESCE(i.paid_amount_cents, 0) < i.total_cents
         AND c.billing_reminders_enabled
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
       -- Never twice within two days, whoever sent the last one (this sweep, a
       -- person on the invoice page, the dunning run): every reminder mail is
       -- written to the audit log by the rail that sends it.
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
REVOKE ALL ON FUNCTION public.claim_contract_invoice_reminders(boolean, integer) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.claim_contract_invoice_reminders(boolean, integer) TO service_role;

-- ── Proof ───────────────────────────────────────────────────────────────────
-- The rule on rows of a stub of its own would prove the stub; the rule on real
-- invoices needs an agreement, which passes a dozen guards on a live instance.
-- So the proof here is what cannot depend on the instance: the plan's
-- arithmetic. The battery walks the rest from zero.
DO $proof$
DECLARE
  v_today date := DATE '2026-12-17';
  v_pick integer;
BEGIN
  -- Due 2026-12-01, plan 7 and 14: on the 17th the newest day that has come is 14.
  SELECT max(o) INTO v_pick FROM unnest(ARRAY[7, 14]) AS o WHERE DATE '2026-12-01' + o <= v_today;
  IF v_pick IS DISTINCT FROM 14 THEN RAISE EXCEPTION 'proof: the newest day of the plan, got %', v_pick; END IF;
  -- Not yet due: no day has come.
  SELECT max(o) INTO v_pick FROM unnest(ARRAY[7, 14]) AS o WHERE DATE '2026-12-15' + o <= v_today;
  IF v_pick IS NOT NULL THEN RAISE EXCEPTION 'proof: no reminder before the first day of the plan, got %', v_pick; END IF;
  IF (SELECT column_default FROM information_schema.columns
       WHERE table_schema = 'public' AND table_name = 'contracts' AND column_name = 'billing_reminder_offsets') NOT LIKE '%[7,%14]%' THEN
    RAISE EXCEPTION 'proof: a new agreement reminds 7 and 14 days after the due date';
  END IF;
  IF EXISTS (SELECT 1 FROM public.contracts WHERE billing_reminder_offsets = ARRAY[-3, 7, 14]::integer[]) THEN
    RAISE EXCEPTION 'proof: an agreement still holds the old default plan';
  END IF;
END;
$proof$;

NOTIFY pgrst, 'reload schema';
