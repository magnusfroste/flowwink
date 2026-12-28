/**
 * A deal line with a field it does not have is refused, never read without it
 * (optic, 2026-12-28): `period: "month"` was dropped and the line became a
 * one-off — 12 000 kr where 432 000 kr was sold.
 */
import { describe, it, expect } from 'vitest';
import { readDealLines } from '../../../supabase/functions/_shared/deals/deal-lines';

const base = { description: 'Internet', qty: 1, unit_price_cents: 1_200_000, recurrence: 'month' };

describe('a deal line refuses a field it does not have', () => {
  it('names the near miss', () => {
    const r = readDealLines([{ description: 'Internet', quantity: 1, unit_price_cents: 1_200_000, period: 'month' }]);
    expect('error' in r && r.error).toMatch(/period \(did you mean recurrence\?\)/);
  });
  it('names a key it cannot guess', () => {
    const r = readDealLines([{ ...base, colour: 'blue' }]);
    expect('error' in r && r.error).toMatch(/fields a line does not have: colour\./);
  });
  it('reads every name a line goes by, and a line read back with its id', () => {
    for (const line of [
      base,
      { name: 'Internet', quantity: 2, unit_price_cents: 100, billing_interval: 'year', discount_pct: 5 },
      { ...base, id: 'x', unit_price_locked: false, product_id: '5a1efbbc-db59-451f-bf03-97056de2c47e', facts: { handover_point: 'ODF 3' } },
    ]) {
      expect('lines' in readDealLines([line])).toBe(true);
    }
  });
});
