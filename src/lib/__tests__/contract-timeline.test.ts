import { describe, it, expect } from 'vitest';
import { contractTimeline } from '@/lib/contract-timeline';

describe('an agreement’s timeline', () => {
  it('is newest first, from the contract’s own stamps', () => {
    const e = contractTimeline({
      created_at: '2026-12-01T09:00:00Z',
      sent_at: '2026-12-01T10:00:00Z',
      viewed_at: '2026-12-02T08:00:00Z',
      signed_at: '2026-12-03T12:00:00Z',
    });
    expect(e.map((x) => x.kind)).toEqual(['signed', 'viewed', 'sent', 'created']);
  });

  it('names who signed or declined, and what they wrote', () => {
    const e = contractTimeline(
      { created_at: '2026-12-01T09:00:00Z', signed_at: '2026-12-04T09:00:00Z' },
      [
        { action: 'reject', signer_name: 'Erik Lund', signer_email: null, comment: 'Clause 4 needs a cap', created_at: '2026-12-02T09:00:00Z' },
        { action: 'accept', signer_name: 'Erik Lund', signer_email: null, comment: null, created_at: '2026-12-04T09:00:00Z' },
      ],
    );
    expect(e.map((x) => x.kind)).toEqual(['signed', 'rejected', 'created']);
    expect(e[0].label).toBe('Signed by Erik Lund');
    expect(e[1]).toMatchObject({ label: 'Declined by Erik Lund', detail: 'Clause 4 needs a cap' });
  });

  it('a draft is only created', () => {
    expect(contractTimeline({ created_at: '2026-12-01T09:00:00Z' })).toEqual([
      { kind: 'created', at: '2026-12-01T09:00:00Z', label: 'Created' },
    ]);
  });
});
