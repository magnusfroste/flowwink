/**
 * An invoice's moments as one list, newest first — the Activity panel's
 * timeline (InvoiceTimeline). Pure, so the order and the words are tested
 * without a database.
 *
 * The sources are what the platform already keeps: the invoice's own dates
 * (created, sent, opened by the customer, paid), each recorded payment
 * (`audit_logs` 'invoice.payment_recorded', written by
 * `record_invoice_payment`), each reminder (`contract_invoice_reminders`)
 * and each credit note against it.
 */

export interface InvoiceMoments {
  created_at: string;
  sent_at?: string | null;
  viewed_at?: string | null;
  paid_at?: string | null;
  status?: string | null;
  updated_at?: string | null;
}

export interface PaymentRow {
  created_at: string;
  amount_cents: number;
  method?: string | null;
  fully_paid?: boolean | null;
}

export interface ReminderRow {
  sent_at: string;
  offset_days: number;
  recipient?: string | null;
}

export interface CreditNoteRow {
  invoice_number: string;
  created_at: string;
  total_cents: number;
}

export type InvoiceEventKind =
  | 'created' | 'sent' | 'viewed' | 'reminded' | 'payment' | 'paid' | 'credited' | 'cancelled';

export interface InvoiceEvent {
  kind: InvoiceEventKind;
  at: string;
  label: string;
  /** An amount to show beside the label, in cents of the invoice's currency. */
  amount_cents?: number;
  detail?: string;
}

const days = (n: number) => (Math.abs(n) === 1 ? 'day' : 'days');

export function reminderLabel(offsetDays: number): string {
  if (offsetDays < 0) return `Reminder sent ${-offsetDays} ${days(offsetDays)} before it was due`;
  if (offsetDays === 0) return 'Reminder sent on the due date';
  return `Reminder sent ${offsetDays} ${days(offsetDays)} after it was due`;
}

export function invoiceTimeline(
  inv: InvoiceMoments,
  extra: { payments?: PaymentRow[]; reminders?: ReminderRow[]; creditNotes?: CreditNoteRow[] } = {},
): InvoiceEvent[] {
  const events: InvoiceEvent[] = [{ kind: 'created', at: inv.created_at, label: 'Created' }];
  if (inv.sent_at) events.push({ kind: 'sent', at: inv.sent_at, label: 'Sent to the customer' });
  if (inv.viewed_at) events.push({ kind: 'viewed', at: inv.viewed_at, label: 'Opened by the customer' });

  for (const r of extra.reminders ?? []) {
    events.push({ kind: 'reminded', at: r.sent_at, label: reminderLabel(r.offset_days), detail: r.recipient || undefined });
  }

  const payments = extra.payments ?? [];
  for (const p of payments) {
    events.push({
      kind: 'payment',
      at: p.created_at,
      label: p.fully_paid ? 'Payment recorded — paid in full' : 'Payment recorded',
      amount_cents: p.amount_cents,
      detail: p.method || undefined,
    });
  }
  // Paid without a recorded payment we can read (Stripe, a bank match, a
  // reader who may not open the audit log): the date alone tells it.
  if (inv.paid_at && !payments.some((p) => p.fully_paid)) {
    events.push({ kind: 'paid', at: inv.paid_at, label: 'Paid' });
  }

  for (const c of extra.creditNotes ?? []) {
    events.push({ kind: 'credited', at: c.created_at, label: `Credit note ${c.invoice_number}`, amount_cents: c.total_cents });
  }

  if (inv.status === 'cancelled' && inv.updated_at) {
    events.push({ kind: 'cancelled', at: inv.updated_at, label: 'Cancelled' });
  }

  return events.sort((a, b) => (a.at < b.at ? 1 : a.at > b.at ? -1 : 0));
}
