/**
 * A quote's moments as one list, newest first — the Activity panel's
 * timeline (QuoteTimeline). Pure, so the order and the words are tested
 * without a database.
 */

export interface QuoteMoments {
  created_at: string;
  sent_at?: string | null;
  viewed_at?: string | null;
  expiry_reminder_sent_at?: string | null;
  accepted_at?: string | null;
  rejected_at?: string | null;
  converted_at?: string | null;
  paid_at?: string | null;
}

export interface SignatureRow {
  action: string;
  signer_name: string | null;
  signer_email: string | null;
  comment: string | null;
  created_at: string;
}

export type QuoteEventKind =
  | 'created' | 'sent' | 'viewed' | 'reminded' | 'accepted' | 'rejected' | 'converted' | 'paid';

export interface QuoteEvent {
  kind: QuoteEventKind;
  at: string;
  label: string;
  /** What the signer wrote, when they wrote something. */
  detail?: string;
}

const ACCEPTS = new Set(['accept', 'accepted']);
const DECLINES = new Set(['decline', 'declined', 'reject', 'rejected']);

export function quoteTimeline(q: QuoteMoments, signatures: SignatureRow[] = []): QuoteEvent[] {
  const signer = (kinds: Set<string>) => signatures.find((s) => kinds.has(s.action));
  const who = (s?: SignatureRow) => s?.signer_name || s?.signer_email || null;

  const events: QuoteEvent[] = [{ kind: 'created', at: q.created_at, label: 'Created' }];
  if (q.sent_at) events.push({ kind: 'sent', at: q.sent_at, label: 'Sent to the customer' });
  if (q.viewed_at) events.push({ kind: 'viewed', at: q.viewed_at, label: 'Opened by the customer' });
  if (q.expiry_reminder_sent_at) {
    events.push({ kind: 'reminded', at: q.expiry_reminder_sent_at, label: 'Reminder sent before it expires' });
  }
  if (q.accepted_at) {
    const s = signer(ACCEPTS);
    events.push({
      kind: 'accepted',
      at: q.accepted_at,
      label: who(s) ? `Accepted by ${who(s)}` : 'Accepted',
      detail: s?.comment || undefined,
    });
  }
  if (q.rejected_at) {
    const s = signer(DECLINES);
    events.push({
      kind: 'rejected',
      at: q.rejected_at,
      label: who(s) ? `Declined by ${who(s)}` : 'Declined',
      detail: s?.comment || undefined,
    });
  }
  if (q.converted_at) events.push({ kind: 'converted', at: q.converted_at, label: 'Invoiced' });
  if (q.paid_at) events.push({ kind: 'paid', at: q.paid_at, label: 'Paid' });

  return events.sort((a, b) => (a.at < b.at ? 1 : a.at > b.at ? -1 : 0));
}
