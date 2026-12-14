import { describe, it, expect } from 'vitest';
import { invoiceTimeline, reminderLabel } from '@/lib/invoice-timeline';

describe('an invoice’s timeline', () => {
  it('is newest first, from the invoice’s own stamps', () => {
    const e = invoiceTimeline({
      created_at: '2026-12-01T09:00:00Z',
      sent_at: '2026-12-01T10:00:00Z',
      viewed_at: '2026-12-02T08:00:00Z',
      paid_at: '2026-12-05T12:00:00Z',
    });
    expect(e.map((x) => x.kind)).toEqual(['paid', 'viewed', 'sent', 'created']);
  });

  it('a recorded payment in full replaces the bare “Paid”', () => {
    const e = invoiceTimeline(
      { created_at: '2026-12-01T09:00:00Z', paid_at: '2026-12-05T12:00:00Z' },
      { payments: [
        { created_at: '2026-12-03T09:00:00Z', amount_cents: 40000, method: 'bank_transfer', fully_paid: false },
        { created_at: '2026-12-05T12:00:00Z', amount_cents: 60000, method: 'bank_transfer', fully_paid: true },
      ] },
    );
    expect(e.map((x) => x.kind)).toEqual(['payment', 'payment', 'created']);
    expect(e[0]).toMatchObject({ label: 'Payment recorded — paid in full', amount_cents: 60000 });
  });

  it('reminders and credit notes are moments of their own', () => {
    const e = invoiceTimeline(
      { created_at: '2026-12-01T09:00:00Z' },
      {
        reminders: [{ sent_at: '2026-12-20T09:00:00Z', offset_days: 7, recipient: 'erik@example.com' }],
        creditNotes: [{ invoice_number: 'CN-2026-00001', created_at: '2026-12-21T09:00:00Z', total_cents: -10000 }],
      },
    );
    expect(e.map((x) => x.kind)).toEqual(['credited', 'reminded', 'created']);
    expect(e[1].label).toBe('Reminder sent 7 days after it was due');
  });

  it('says when a reminder went, in words', () => {
    expect(reminderLabel(-3)).toBe('Reminder sent 3 days before it was due');
    expect(reminderLabel(0)).toBe('Reminder sent on the due date');
    expect(reminderLabel(1)).toBe('Reminder sent 1 day after it was due');
  });

  it('a draft is only created', () => {
    expect(invoiceTimeline({ created_at: '2026-12-01T09:00:00Z', status: 'draft' })).toEqual([
      { kind: 'created', at: '2026-12-01T09:00:00Z', label: 'Created' },
    ]);
  });
});
