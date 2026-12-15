/**
 * A company's moments as one list, newest first — the Activity panel's
 * timeline (CompanyTimeline). Pure, so the order and the words are tested
 * without a database.
 *
 * A company does little by itself; what happens with it happens through what
 * it holds. So the sources are the company's own stamps (added, enriched),
 * the people added to it, the research run on it, and the steps of its
 * quotes, invoices and agreements — each read only where its module is on
 * and the reader may see it. A draft is not news: a quote, invoice or
 * agreement enters the timeline when it is sent.
 */

export interface CompanyMoments {
  created_at: string;
  enriched_at?: string | null;
}

export interface CompanyContactRow { id: string; name: string | null; email: string | null; created_at: string }
export interface CompanyResearchMoment { id: string; activity_type: string; metadata?: unknown; created_at: string }
export interface CompanyQuoteRow {
  id: string; quote_number: string | null; title?: string | null;
  sent_at?: string | null; accepted_at?: string | null; rejected_at?: string | null;
}
export interface CompanyInvoiceRow { id: string; invoice_number: string | null; sent_at?: string | null; paid_at?: string | null }
export interface CompanyContractRow {
  id: string; title: string | null;
  sent_at?: string | null; signed_at?: string | null; terminated_at?: string | null;
}

export type CompanyEventKind =
  | 'created' | 'enriched' | 'contact' | 'research' | 'fit'
  | 'quote_sent' | 'quote_accepted' | 'quote_declined'
  | 'invoice_sent' | 'invoice_paid'
  | 'contract_sent' | 'contract_signed' | 'contract_terminated';

export interface CompanyEvent {
  kind: CompanyEventKind;
  at: string;
  label: string;
  /** Where the moment's record opens, when it has a page of its own. */
  href?: string;
}

export interface CompanySources {
  contacts?: CompanyContactRow[];
  research?: CompanyResearchMoment[];
  quotes?: CompanyQuoteRow[];
  invoices?: CompanyInvoiceRow[];
  contracts?: CompanyContractRow[];
}

/** The newest this many; the rest lives on each record's own page. */
export const COMPANY_TIMELINE_LIMIT = 30;

export function companyTimeline(c: CompanyMoments, s: CompanySources = {}): CompanyEvent[] {
  const events: CompanyEvent[] = [{ kind: 'created', at: c.created_at, label: 'Added' }];
  if (c.enriched_at) events.push({ kind: 'enriched', at: c.enriched_at, label: 'Enriched from their website' });

  for (const p of s.contacts ?? []) {
    const who = p.name || p.email || 'a contact';
    events.push({ kind: 'contact', at: p.created_at, label: `${who} added as a contact`, href: `/admin/contacts/${p.id}` });
  }

  for (const r of s.research ?? []) {
    if (r.activity_type === 'fit_analysis') {
      const m = (r.metadata ?? {}) as Record<string, unknown>;
      const score = typeof m.fit_score === 'number' ? m.fit_score : null;
      events.push({ kind: 'fit', at: r.created_at, label: score !== null ? `Fit analysed — ${score}/100` : 'Fit analysed' });
    } else {
      events.push({ kind: 'research', at: r.created_at, label: 'Researched' });
    }
  }

  for (const q of s.quotes ?? []) {
    const name = q.quote_number ? `Quote ${q.quote_number}` : 'A quote';
    const href = `/admin/quotes/${q.id}`;
    if (q.sent_at) events.push({ kind: 'quote_sent', at: q.sent_at, label: `${name} sent`, href });
    if (q.accepted_at) events.push({ kind: 'quote_accepted', at: q.accepted_at, label: `${name} accepted`, href });
    if (q.rejected_at) events.push({ kind: 'quote_declined', at: q.rejected_at, label: `${name} declined`, href });
  }

  for (const i of s.invoices ?? []) {
    const name = i.invoice_number ? `Invoice ${i.invoice_number}` : 'An invoice';
    const href = `/admin/invoices/${i.id}`;
    if (i.sent_at) events.push({ kind: 'invoice_sent', at: i.sent_at, label: `${name} sent`, href });
    if (i.paid_at) events.push({ kind: 'invoice_paid', at: i.paid_at, label: `${name} paid`, href });
  }

  for (const k of s.contracts ?? []) {
    const name = k.title ? `“${k.title}”` : 'An agreement';
    const href = `/admin/contracts/${k.id}`;
    if (k.sent_at) events.push({ kind: 'contract_sent', at: k.sent_at, label: `${name} sent for signature`, href });
    if (k.signed_at) events.push({ kind: 'contract_signed', at: k.signed_at, label: `${name} signed`, href });
    if (k.terminated_at) events.push({ kind: 'contract_terminated', at: k.terminated_at, label: `${name} terminated`, href });
  }

  return events
    .sort((a, b) => (a.at < b.at ? 1 : a.at > b.at ? -1 : 0))
    .slice(0, COMPANY_TIMELINE_LIMIT);
}
