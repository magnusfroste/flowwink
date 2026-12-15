/**
 * An agreement's moments as one list, newest first — the Activity panel's
 * timeline (ContractTimeline). Pure, so the order and the words are tested
 * without a database.
 *
 * The sources are the contract's own stamps (created, sent, opened by the
 * counterparty, signed, terminated) and the signing evidence the public page
 * records in `contract_signatures` (who answered, and what they wrote).
 */

export interface ContractMoments {
  created_at: string;
  sent_at?: string | null;
  viewed_at?: string | null;
  signed_at?: string | null;
  terminated_at?: string | null;
}

export interface ContractSignatureRow {
  action: string;
  signer_name: string | null;
  signer_email: string | null;
  comment: string | null;
  created_at: string;
}

export type ContractEventKind = 'created' | 'sent' | 'viewed' | 'signed' | 'rejected' | 'terminated';

export interface ContractEvent {
  kind: ContractEventKind;
  at: string;
  label: string;
  /** What the signer wrote, when they wrote something. */
  detail?: string;
}

const SIGNS = new Set(['accept', 'accepted', 'sign', 'signed']);
const REJECTS = new Set(['reject', 'rejected', 'decline', 'declined']);

export function contractTimeline(c: ContractMoments, signatures: ContractSignatureRow[] = []): ContractEvent[] {
  const who = (s: ContractSignatureRow) => s.signer_name || s.signer_email || null;
  const events: ContractEvent[] = [{ kind: 'created', at: c.created_at, label: 'Created' }];
  if (c.sent_at) events.push({ kind: 'sent', at: c.sent_at, label: 'Sent for signature' });
  if (c.viewed_at) events.push({ kind: 'viewed', at: c.viewed_at, label: 'Opened by the counterparty' });

  // Every answer on the signing page is a moment of its own — a rejection,
  // a new version and then the signature all show.
  for (const s of signatures) {
    if (SIGNS.has(s.action)) {
      events.push({ kind: 'signed', at: s.created_at, label: who(s) ? `Signed by ${who(s)}` : 'Signed', detail: s.comment || undefined });
    } else if (REJECTS.has(s.action)) {
      events.push({ kind: 'rejected', at: s.created_at, label: who(s) ? `Declined by ${who(s)}` : 'Declined', detail: s.comment || undefined });
    }
  }
  // Signed without evidence we can read (signed on paper, an import): the
  // stamp alone tells it.
  if (c.signed_at && !signatures.some((s) => SIGNS.has(s.action))) {
    events.push({ kind: 'signed', at: c.signed_at, label: 'Signed' });
  }
  if (c.terminated_at) events.push({ kind: 'terminated', at: c.terminated_at, label: 'Terminated' });

  return events.sort((a, b) => (a.at < b.at ? 1 : a.at > b.at ? -1 : 0));
}
