import { describe, it, expect } from 'vitest';
import { quoteTimeline } from '@/lib/quote-timeline';

describe('a quote’s timeline', () => {
  it('is newest first, from the quote’s own stamps', () => {
    const e = quoteTimeline({
      created_at: '2026-12-01T09:00:00Z',
      sent_at: '2026-12-01T10:00:00Z',
      viewed_at: '2026-12-02T08:00:00Z',
      accepted_at: '2026-12-03T12:00:00Z',
    });
    expect(e.map((x) => x.kind)).toEqual(['accepted', 'viewed', 'sent', 'created']);
  });

  it('names who signed and what they wrote', () => {
    const e = quoteTimeline(
      { created_at: '2026-12-01T09:00:00Z', rejected_at: '2026-12-02T09:00:00Z' },
      [{ action: 'decline', signer_name: 'Erik Lund', signer_email: null, comment: 'Too early for us', created_at: '2026-12-02T09:00:00Z' }],
    );
    expect(e[0]).toMatchObject({ kind: 'rejected', label: 'Declined by Erik Lund', detail: 'Too early for us' });
  });

  it('a draft is only created', () => {
    expect(quoteTimeline({ created_at: '2026-12-01T09:00:00Z' })).toEqual([
      { kind: 'created', at: '2026-12-01T09:00:00Z', label: 'Created' },
    ]);
  });
});
