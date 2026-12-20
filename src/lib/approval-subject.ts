/**
 * What an approval request is about, in the words of the business
 * (2026-12-20). The request row carries `entity_type` and `entity_id`; the
 * Approvals page printed both as they stand ("purchase_order", a uuid) and an
 * approver had to open another page to learn WHICH order and for whom.
 *
 * One reader per type: the record's own number and counterparty, and the
 * page that answers for it. A type this file does not know falls back to its
 * own words and no link — never to a uuid.
 */
import { entityLink } from '@/lib/entity-link';

export type ApprovalSubject = {
  /** "Purchase order PO-0042" — the kind and the record's own number or title. */
  title: string;
  /** Who it concerns: the vendor, the customer, the counterparty. */
  party: string | null;
  /** The page the approver opens to look at it, or null. */
  href: string | null;
};

const TYPE_LABELS: Record<string, string> = {
  purchase_order: 'Purchase order',
  vendor_invoice: 'Vendor invoice',
  expense_report: 'Expense report',
  journal_entry: 'Journal entry',
  invoice: 'Invoice',
  quote: 'Quote',
  contract: 'Agreement',
  agent_skill: 'Agent action',
};

/** "purchase_order" → "Purchase order"; an unknown type in plain words. */
export function approvalTypeLabel(entityType: string): string {
  if (TYPE_LABELS[entityType]) return TYPE_LABELS[entityType];
  const words = entityType.replace(/_/g, ' ').trim();
  return words ? words.charAt(0).toUpperCase() + words.slice(1) : 'Request';
}

/** "manage_purchase_order" → "Manage purchase order": a skill as a person reads it. */
export function skillInWords(skill: string): string {
  const words = skill.replace(/_/g, ' ').trim();
  return words.charAt(0).toUpperCase() + words.slice(1);
}

/** The page that answers for a record of this type. */
export function approvalSubjectHref(entityType: string, entityId: string): string | null {
  switch (entityType) {
    case 'purchase_order':
    case 'vendor_invoice':
      return '/admin/purchase-orders';
    case 'expense_report':
      return '/admin/expenses';
    case 'journal_entry':
      return '/admin/accounting?tab=journal';
    default:
      return entityLink(entityType, entityId);
  }
}

export type SubjectFacts = {
  number?: string | number | null;
  title?: string | null;
  party?: string | null;
};

/** Title, party and link from what was read about the record (or nothing). */
export function approvalSubject(entityType: string, entityId: string, facts: SubjectFacts | undefined): ApprovalSubject {
  const kind = approvalTypeLabel(entityType);
  const ref = facts?.number != null && `${facts.number}`.trim() ? `${facts.number}`.trim() : null;
  const named = facts?.title?.trim() || null;
  const title = [kind, ref, !ref ? named : null].filter(Boolean).join(' ');
  const party = facts?.party?.trim() || null;
  return { title, party, href: approvalSubjectHref(entityType, entityId) };
}
