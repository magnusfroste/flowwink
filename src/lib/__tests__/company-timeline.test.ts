import { describe, it, expect } from 'vitest';
import { companyTimeline, COMPANY_TIMELINE_LIMIT } from '@/lib/company-timeline';

describe('a company’s timeline', () => {
  it('is newest first, from the company and what it holds', () => {
    const e = companyTimeline(
      { created_at: '2026-11-01T09:00:00Z', enriched_at: '2026-11-01T10:00:00Z' },
      {
        contacts: [{ id: 'l1', name: 'Erik Lund', email: 'erik@nordbrygg.se', created_at: '2026-11-02T09:00:00Z' }],
        research: [{ id: 'r1', activity_type: 'fit_analysis', metadata: { fit_score: 86 }, created_at: '2026-11-03T09:00:00Z' }],
        quotes: [{ id: 'q1', quote_number: 'QUO-0012', sent_at: '2026-11-04T09:00:00Z', accepted_at: '2026-11-05T09:00:00Z' }],
        invoices: [{ id: 'i1', invoice_number: 'INV-2026-00042', sent_at: '2026-11-06T09:00:00Z', paid_at: '2026-11-20T09:00:00Z' }],
        contracts: [{ id: 'c1', title: 'Fibre agreement', sent_at: '2026-11-05T10:00:00Z', signed_at: '2026-11-05T12:00:00Z' }],
      },
    );
    expect(e.map((x) => x.kind)).toEqual([
      'invoice_paid', 'invoice_sent', 'contract_signed', 'contract_sent', 'quote_accepted',
      'quote_sent', 'fit', 'contact', 'enriched', 'created',
    ]);
    expect(e.find((x) => x.kind === 'fit')?.label).toBe('Fit analysed — 86/100');
    expect(e.find((x) => x.kind === 'contact')).toMatchObject({ label: 'Erik Lund added as a contact', href: '/admin/contacts/l1' });
    expect(e[0]).toMatchObject({ label: 'Invoice INV-2026-00042 paid', href: '/admin/invoices/i1' });
  });

  it('a draft is not news — nothing sent, nothing told', () => {
    const e = companyTimeline(
      { created_at: '2026-11-01T09:00:00Z' },
      { quotes: [{ id: 'q1', quote_number: 'QUO-1' }], invoices: [{ id: 'i1', invoice_number: 'INV-1' }], contracts: [{ id: 'c1', title: 'Draft' }] },
    );
    expect(e).toEqual([{ kind: 'created', at: '2026-11-01T09:00:00Z', label: 'Added' }]);
  });

  it('a declined quote and a terminated agreement are told', () => {
    const e = companyTimeline(
      { created_at: '2026-11-01T09:00:00Z' },
      {
        quotes: [{ id: 'q1', quote_number: null, sent_at: '2026-11-02T09:00:00Z', rejected_at: '2026-11-03T09:00:00Z' }],
        contracts: [{ id: 'c1', title: null, signed_at: '2026-11-04T09:00:00Z', terminated_at: '2026-11-30T09:00:00Z' }],
      },
    );
    expect(e.map((x) => x.label)).toEqual(['An agreement terminated', 'An agreement signed', 'A quote declined', 'A quote sent', 'Added']);
  });

  it('keeps the newest only', () => {
    const contacts = Array.from({ length: 50 }, (_, i) => ({
      id: `l${i}`, name: `P${i}`, email: null, created_at: new Date(Date.UTC(2026, 10, 2, 0, i)).toISOString(),
    }));
    const e = companyTimeline({ created_at: '2026-11-01T09:00:00Z' }, { contacts });
    expect(e).toHaveLength(COMPANY_TIMELINE_LIMIT);
    expect(e[0].label).toBe('P49 added as a contact');
  });
});
