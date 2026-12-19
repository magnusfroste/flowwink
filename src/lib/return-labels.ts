/*
 * The words a return (RMA) is told in, and its history — one reader for the
 * returns list and the return's page.
 */

export const RETURN_STATUS_LABELS: Record<string, string> = {
  requested: 'Requested',
  approved: 'Approved',
  received: 'Received',
  inspected: 'Inspected',
  partially_refunded: 'Partly refunded',
  refunded: 'Refunded',
  rejected: 'Rejected',
  cancelled: 'Cancelled',
};

export const REASON_CODES = [
  { value: 'defective', label: 'Defective' },
  { value: 'wrong_item', label: 'Wrong item' },
  { value: 'not_as_described', label: 'Not as described' },
  { value: 'changed_mind', label: 'Changed mind' },
  { value: 'damaged_in_transit', label: 'Damaged in transit' },
  { value: 'other', label: 'Other' },
];

export function reasonLabel(code: string | null | undefined): string {
  return REASON_CODES.find((r) => r.value === code)?.label ?? code ?? '—';
}

export const ITEM_ACTION_LABELS: Record<string, string> = {
  restock: 'Restock',
  refurbish: 'Refurbish',
  rtv: 'Return to vendor',
  scrap: 'Scrap',
};

/** The step a return waits for next, or null when it is settled. */
export type ReturnStep = 'approve' | 'receive' | 'inspect' | 'refund' | null;

export function nextReturnStep(status: string): ReturnStep {
  switch (status) {
    case 'requested': return 'approve';
    case 'approved': return 'receive';
    case 'received': return 'inspect';
    case 'inspected':
    case 'partially_refunded': return 'refund';
    default: return null;
  }
}

/** A refund can be posted from receipt until the return is settled. */
export function canRefund(status: string): boolean {
  return status === 'received' || status === 'inspected' || status === 'partially_refunded';
}

export interface ReturnMoney {
  total_amount_cents?: number | null;
  restocking_fee_cents?: number | null;
  refunded_cents?: number | null;
}

/** What is still owed the customer: the items less the restocking fee less what was paid. */
export function returnRemaining(r: ReturnMoney): number {
  const expected = (r.total_amount_cents ?? 0) - (r.restocking_fee_cents ?? 0);
  return Math.max(0, expected - (r.refunded_cents ?? 0));
}

export interface ReturnHistoryInput {
  created_at: string;
  approved_at?: string | null;
  received_at?: string | null;
  inspected_at?: string | null;
  refund_processed_at?: string | null;
  status: string;
  updated_at?: string | null;
}

export interface ReturnHistoryEntry {
  kind: 'requested' | 'approved' | 'received' | 'inspected' | 'refunded' | 'closed';
  label: string;
  at: string;
}

/** What happened to the return, newest first, from the stamps the row carries. */
export function returnHistory(r: ReturnHistoryInput): ReturnHistoryEntry[] {
  const out: ReturnHistoryEntry[] = [{ kind: 'requested', label: 'Return requested', at: r.created_at }];
  if (r.approved_at) out.push({ kind: 'approved', label: 'Approved', at: r.approved_at });
  if (r.received_at) out.push({ kind: 'received', label: 'Received and restocked', at: r.received_at });
  if (r.inspected_at) out.push({ kind: 'inspected', label: 'Inspected', at: r.inspected_at });
  if (r.refund_processed_at) {
    out.push({
      kind: 'refunded',
      label: r.status === 'partially_refunded' ? 'Partly refunded' : 'Refunded',
      at: r.refund_processed_at,
    });
  }
  if ((r.status === 'rejected' || r.status === 'cancelled') && r.updated_at) {
    out.push({ kind: 'closed', label: r.status === 'rejected' ? 'Rejected' : 'Cancelled', at: r.updated_at });
  }
  return out.sort((a, b) => b.at.localeCompare(a.at));
}
