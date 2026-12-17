// Payment reminders, sent by themselves (2026-12-17).
//
// An agreement's switch "Send payment reminders" was read by a loop no
// schedule called, which wrote its own English mail; an invoice with no
// agreement had a sweep that would have reminded every overdue invoice every
// day. Nobody was ever reminded. Which invoice is due is the database's rule
// (claim_invoice_reminders: the plan of the agreement, or the business's for an
// invoice that has none; once per day in it, never in hindsight, never a
// burst). The mail is the invoice mail rail's own (invoice_email with
// reminder: the invoice_reminder template in the customer's language, with the
// PDF and the link). This only hands one to the other and settles each claim:
// sent, or given back so a later run still can.
import { getServiceClient } from '../_shared/supabase-clients.ts';
import { resolveSiteUrl } from '../_shared/site-url.ts';
import { handler as invoiceEmail } from './invoice_email.ts';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

interface DueReminder {
  reminder_id: string | null;
  invoice_id: string;
  invoice_number: string | null;
  public_token: string | null;
  contract_number: string | null;
  recipient: string;
  due_date: string;
  offset_days: number;
  days_from_due: number;
}

/** A run stops claiming after this long; what is left is due again on the next run. */
const BUDGET_MS = 90_000;
const BATCH = 10;

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });

/** Whose plan a run follows: an agreement's, or the business's for the invoices of no agreement. */
type Scope = 'agreement' | 'business';

const sweep = (scope: Scope) => async function handler(req: Request): Promise<Response> {
  if (req.method === 'OPTIONS') return new Response(null, { headers: corsHeaders });
  const supabase = getServiceClient();
  const started = Date.now();
  const body = (await req.json().catch(() => ({}))) as { dry_run?: boolean; p_dry_run?: boolean };
  const dryRun = body.dry_run === true || body.p_dry_run === true;
  const claim = (dry: boolean, limit: number) =>
    supabase.rpc('claim_invoice_reminders', { p_dry_run: dry, p_limit: limit, p_scope: scope });

  const origin = await resolveSiteUrl(supabase);
  const results: Array<{ invoice_number: string | null; to: string; days_from_due: number; sent: boolean; error?: string }> = [];
  let held: unknown[] = [];

  try {
    if (!origin && !dryRun) {
      // Without the site's address there is no link to the invoice. Say so before anything is claimed.
      const { data, error } = await claim(true, BATCH);
      if (error) throw new Error(`Could not read which reminders are due: ${error.message}`);
      const waiting = ((data ?? {}) as { due?: DueReminder[] }).due ?? [];
      if (waiting.length === 0) return json({ success: true, reminders_sent: 0, reminders_failed: 0, work_done: 0, results: [], held: ((data ?? {}) as { held?: unknown[] }).held ?? [] });
      return json({
        status: 'refused', code: 'INVALID_INPUT', retryable: false, waiting: waiting.length,
        hint: 'Public Site URL is not configured (Admin → Site Settings → General), so no link to the invoice could be made and nobody was reminded.',
      });
    }
    for (;;) {
      // A question is answered whole; a run claims a batch at a time.
      const { data, error } = await claim(dryRun, dryRun ? 200 : BATCH);
      if (error) throw new Error(`Could not read which reminders are due: ${error.message}`);
      const answer = (data ?? {}) as { due?: DueReminder[]; held?: unknown[]; switched_off?: boolean };
      const due = answer.due ?? [];
      held = answer.held ?? [];
      if (dryRun) return json({ success: true, dry_run: true, due, held, count: due.length, ...(answer.switched_off ? { switched_off: true } : {}) });
      if (due.length === 0) break;

      for (const r of due) {
        let sent = false;
        let reason: string | undefined;
        if (!r.public_token) {
          reason = 'the invoice has no public link';
        } else {
          try {
            const res = await invoiceEmail(new Request(req.url, {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ invoice_id: r.invoice_id, public_url: `${origin}/invoice/${r.public_token}`, reminder: true }),
            }));
            const out = (await res.json().catch(() => ({}))) as { success?: boolean; error?: string };
            sent = res.ok && out.success === true;
            if (!sent) reason = String(out.error ?? `the invoice mail answered ${res.status}`);
          } catch (e) {
            reason = (e as Error).message;
          }
        }
        // Settle the claim: the mail went, or the claim is given back.
        const settle = sent
          ? supabase.from('contract_invoice_reminders').update({ status: 'sent', sent_at: new Date().toISOString() }).eq('id', r.reminder_id)
          : supabase.from('contract_invoice_reminders').delete().eq('id', r.reminder_id).eq('status', 'claimed');
        const { error: settleErr } = await settle;
        if (settleErr) reason = `${reason ? `${reason}; ` : ''}the outcome could not be recorded: ${settleErr.message}`;
        results.push({ invoice_number: r.invoice_number, to: r.recipient, days_from_due: r.days_from_due, sent, ...(reason ? { error: reason } : {}) });
      }
      // A reminder that could not be sent is due again at once: one pass over a failing batch, not a loop.
      if (results.some((x) => !x.sent) || due.length < BATCH || Date.now() - started > BUDGET_MS) break;
    }
  } catch (e) {
    console.error('[invoice-reminders]', (e as Error).message);
    return json({ success: false, error: (e as Error).message, results }, 500);
  }

  const failed = results.filter((x) => !x.sent);
  return json({
    success: failed.length === 0,
    reminders_sent: results.length - failed.length,
    reminders_failed: failed.length,
    // A morning with nobody to remind leaves no row in the journal (the work-done contract).
    work_done: results.length - failed.length,
    results,
    held,
    ...(failed.length ? { error: `${failed.length} reminder(s) could not be sent: ${failed[0].error}` } : {}),
  });
};

/** The invoices of agreements, on each agreement's plan. */
export const handler = sweep('agreement');
/** The invoices of no agreement, on the business's plan. */
export const paymentReminders = sweep('business');
