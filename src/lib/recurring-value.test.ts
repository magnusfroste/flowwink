import { describe, it, expect } from 'vitest';
import {
  computeRecurringRollup, monthlyCents, effectiveCents,
  dealValue, dealValueContext, dealCalculation, dealProductsLabel, dealLines, deriveContractBilling,
} from './recurring-value';
import { dealBreakdown, readDealLines } from '../../supabase/functions/_shared/deals/deal-lines';

// Amounts in minor units (cents/öre). 10 000 kr = 1_000_000.
const AI_MONTH = { qty: 1, unit_price_cents: 1_000_000, recurrence: 'month' as const };
const INSTALL = { qty: 1, unit_price_cents: 500_000, recurrence: 'one_time' as const };

describe('the degenerate one-time case stays silent', () => {
  it('a pure one-time quote has no MRR and TCV = face value', () => {
    const r = computeRecurringRollup([INSTALL]);
    expect(r.hasRecurring).toBe(false);
    expect(r.mrrCents).toBe(0);
    expect(r.oneTimeCents).toBe(500_000);
    expect(r.tcvCents).toBe(500_000);
  });

  it('treats an unset recurrence as one-time', () => {
    const r = computeRecurringRollup([{ qty: 2, unit_price_cents: 100_000 }]);
    expect(r.hasRecurring).toBe(false);
    expect(r.oneTimeCents).toBe(200_000);
  });
});

describe("Magnus's case: 10 000/mån, 36 mån, + 5 000 engångsinstallation", () => {
  const rollup = computeRecurringRollup([AI_MONTH, INSTALL], 36);

  it('MRR is the monthly recurring only', () => expect(rollup.mrrCents).toBe(1_000_000));
  it('ARR is MRR × 12', () => expect(rollup.arrCents).toBe(12_000_000));
  it('one-time is the install fee only', () => expect(rollup.oneTimeCents).toBe(500_000));
  it('TCV = one-time + monthly × term', () =>
    expect(rollup.tcvCents).toBe(500_000 + 1_000_000 * 36)); // 36_500_000
  it('has recurring and the term is present', () => {
    expect(rollup.hasRecurring).toBe(true);
    expect(rollup.termMissing).toBe(false);
  });
});

describe('cadence normalisation', () => {
  it('a yearly line contributes 1/12 to MRR', () => {
    expect(monthlyCents({ qty: 1, unit_price_cents: 1_200_000, recurrence: 'year' })).toBe(100_000);
  });

  it('a yearly line’s TCV uses the term in months', () => {
    // 1 200 000/år over 24 months = 100 000/mo × 24 = 2 400 000
    const r = computeRecurringRollup([{ qty: 1, unit_price_cents: 1_200_000, recurrence: 'year' }], 24);
    expect(r.arrCents).toBe(1_200_000);
    expect(r.tcvCents).toBe(2_400_000);
  });

  it('applies quantity and discount to the effective amount', () => {
    expect(effectiveCents({ qty: 3, unit_price_cents: 100_000, discount_pct: 10 })).toBe(270_000);
  });
});

describe("the deal's value: lines and a term, one reader", () => {
  const money = (c: number) => `${c / 100} kr`;
  const INTERNET = { description: 'Internet', qty: 1, unit_price_cents: 2_400_000, recurrence: 'month' as const };
  const FEE = { description: 'Installation', qty: 1, unit_price_cents: 500_000, recurrence: 'one_time' as const };

  it('a deal without lines is the plain amount somebody typed', () => {
    const v = dealValue({ value_cents: 120_000_00, line_items: [] }, 'arr');
    expect(v).toMatchObject({ cents: 120_000_00, suffix: '', secondaryCents: null, hasLines: false, hasRecurring: false });
    expect(v.orderValueCents).toBe(120_000_00);
    expect(dealValueContext(v, money)).toBeNull();
    expect(dealCalculation(v, money)).toEqual([]);
  });

  it('one-time lines add up to the plain amount, whatever the basis', () => {
    for (const basis of ['arr', 'tcv', 'per_period'] as const) {
      const v = dealValue({ value_cents: 1, line_items: [FEE, { ...FEE, qty: 2 }] }, basis);
      expect(v.cents).toBe(1_500_000);
      expect(v.suffix).toBe('');
      expect(v.termMonths).toBeNull();
    }
  });

  it("Magnus's deal: 24 000 a month for 36 months is 864 000, and 288 000 a year", () => {
    const deal = { value_cents: 86_400_000, line_items: [INTERNET], term_months: 36 };
    const year = dealValue(deal, 'arr');
    expect(year).toMatchObject({ cents: 28_800_000, suffix: 'ARR', secondaryCents: 2_400_000, secondarySuffix: '/mo', termMonths: 36 });
    expect(year.orderValueCents).toBe(86_400_000);
    expect(dealValueContext(year, money)).toBe('24000 kr/mo · 36 months');
    expect(dealValue(deal, 'tcv')).toMatchObject({ cents: 86_400_000, suffix: 'TCV' });
    expect(dealValue(deal, 'per_period')).toMatchObject({ cents: 2_400_000, suffix: '/mo', secondaryCents: null });
    expect(dealCalculation(year, money)).toEqual([
      '24000 kr per month × 36 months = 864000 kr',
      'Order value 864000 kr · 288000 kr per year',
    ]);
  });

  it('a one-off fee beside the service: the year says it is the first year', () => {
    const v = dealValue({ line_items: [INTERNET, FEE], term_months: 36 }, 'arr');
    expect(v).toMatchObject({ cents: 500_000 + 28_800_000, suffix: 'first year', oneTimeCents: 500_000, monthlyCents: 2_400_000 });
    expect(v.orderValueCents).toBe(500_000 + 2_400_000 * 36);
    expect(dealValueContext(v, money)).toBe('24000 kr/mo · 5000 kr once · 36 months');
    expect(dealCalculation(v, money)).toEqual([
      '24000 kr per month × 36 months = 864000 kr',
      '5000 kr once',
      'Order value 869000 kr · 288000 kr per year',
    ]);
  });

  it('without a term the order value counts twelve months, says so, and TCV falls back to the year', () => {
    const v = dealValue({ line_items: [INTERNET] }, 'tcv');
    expect(v).toMatchObject({ cents: 28_800_000, suffix: 'ARR', termAssumed: true, termMonths: null });
    expect(v.orderValueCents).toBe(28_800_000);
    expect(dealCalculation(v, money)[0]).toContain('counted as twelve months');
  });

  it('yearly lines only: per period is per year', () => {
    const v = dealValue({ line_items: [{ qty: 1, unit_price_cents: 1_200_000, recurrence: 'year' }], term_months: 24 }, 'per_period');
    expect(v).toMatchObject({ cents: 1_200_000, suffix: '/yr' });
    expect(v.orderValueCents).toBe(100_000 * 24);
  });

  it('a row that carries no lines at all is read through its product (a database that has not taken them yet)', () => {
    const product = { type: 'recurring' as const, billing_interval: 'month' as const, default_term_months: 36 };
    expect(dealLines({ value_cents: 1_000_000, product })).toHaveLength(1);
    expect(dealValue({ value_cents: 1_000_000, product }, 'arr')).toMatchObject({ cents: 12_000_000, suffix: 'ARR' });
    expect(dealValue({ value_cents: 1_000_000, product }, 'tcv')).toMatchObject({ cents: 36_000_000, suffix: 'TCV' });
    // With the column present the lines decide, and the product is not asked.
    expect(dealValue({ value_cents: 1_000_000, line_items: [], product }, 'arr').cents).toBe(1_000_000);
  });

  it('what a deal sells, in the space a card has', () => {
    expect(dealProductsLabel({ line_items: [INTERNET, FEE] })).toBe('Internet +1');
    expect(dealProductsLabel({ line_items: [INTERNET] })).toBe('Internet');
    expect(dealProductsLabel({ line_items: [] }, 'Router')).toBe('Router');
    expect(dealProductsLabel({ line_items: null })).toBeNull();
  });
});

describe("the agent surface counts a deal as the app does", () => {
  const cases: Array<{ lines: Array<Record<string, unknown>>; term: number | null }> = [
    { lines: [], term: null },
    { lines: [{ qty: 1, unit_price_cents: 2_400_000, recurrence: 'month' }], term: 36 },
    { lines: [{ qty: 1, unit_price_cents: 2_400_000, recurrence: 'month' }], term: null },
    { lines: [{ qty: 2, unit_price_cents: 500_000, recurrence: 'month' }, { qty: 1, unit_price_cents: 1_000_000, discount_pct: 10 },
      { qty: 1, unit_price_cents: 1_200_000, recurrence: 'year' }], term: 24 },
    { lines: [{ qty: 1.5, unit_price_cents: 333, discount_pct: 12.5, recurrence: 'year' }], term: null },
    { lines: [{ qty: 3, unit_price_cents: 10_000 }], term: 36 },
  ];

  it.each(cases)('dealBreakdown agrees with dealValue (%#)', ({ lines, term }) => {
    const app = dealValue({ line_items: lines as never, term_months: term, value_cents: 0 }, 'tcv');
    const edge = dealBreakdown(lines, term);
    expect(edge.order_value_cents).toBe(app.orderValueCents);
    expect(edge.monthly_cents).toBe(app.monthlyCents);
    expect(edge.one_time_cents).toBe(lines.length ? app.oneTimeCents : 0);
    expect(edge.term_months).toBe(app.termMonths);
    expect(edge.term_assumed).toBe(app.termAssumed);
  });

  it('the figures the migration proves are the same figures (deal_lines_value)', () => {
    // 20261216190000: 900 000 once + (1 000 000 + 100 000) a month for 24 months.
    expect(dealBreakdown(cases[3].lines, 24).order_value_cents).toBe(900_000 + 1_100_000 * 24);
    expect(dealBreakdown(cases[3].lines, null).order_value_cents).toBe(900_000 + 1_100_000 * 12);
    expect(dealBreakdown(cases[4].lines, null)).toMatchObject({ monthly_cents: 36, order_value_cents: 432 });
  });

  it('reads the names a line goes by and refuses what cannot be counted, in words', () => {
    const ok = readDealLines([{ name: 'Internet', quantity: 2, unit_price_cents: '2400000', billing_interval: 'month' }]);
    expect(ok).toEqual({ lines: [{ description: 'Internet', qty: 2, unit_price_cents: 2_400_000, recurrence: 'month', unit_price_locked: true }] });
    expect(readDealLines('nope')).toHaveProperty('error');
    expect(readDealLines([{ description: 'x' }])).toMatchObject({ error: expect.stringContaining('unit_price_cents is required') });
    expect(readDealLines([{ description: 'x', unit_price_cents: 1, qty: 'many' }])).toMatchObject({ error: expect.stringContaining('qty') });
    expect(readDealLines([{ description: 'x', unit_price_cents: 1, recurrence: 'weekly' }])).toMatchObject({ error: expect.stringContaining('recurrence') });
    expect(readDealLines([{ unit_price_cents: 1 }])).toMatchObject({ error: expect.stringContaining('description or a product_id') });
    expect(readDealLines([{ description: 'x', unit_price_cents: 1, product_id: 'router' }])).toMatchObject({ error: expect.stringContaining('UUID') });
  });
});

describe('the contract inherits the quote billing (step 4)', () => {
  it('a pure one-time quote seeds no recurring billing', () => {
    expect(deriveContractBilling([INSTALL])).toBeNull();
  });

  it('single cadence: bills the per-period sum in that cadence', () => {
    const seed = deriveContractBilling([AI_MONTH, INSTALL]);
    expect(seed).toEqual({ billing_amount_cents: 1_000_000, billing_interval: 'month' });
  });

  it('a yearly-only quote bills yearly, untranslated', () => {
    const seed = deriveContractBilling([{ qty: 1, unit_price_cents: 1_200_000, recurrence: 'year' }]);
    expect(seed).toEqual({ billing_amount_cents: 1_200_000, billing_interval: 'year' });
  });

  it('mixed cadences normalise to monthly — the honest common denominator', () => {
    const seed = deriveContractBilling([
      AI_MONTH,
      { qty: 1, unit_price_cents: 1_200_000, recurrence: 'year' },
    ]);
    expect(seed).toEqual({ billing_amount_cents: 1_100_000, billing_interval: 'month' });
  });

  it('one-time lines never leak into the recurring billing amount', () => {
    const seed = deriveContractBilling([AI_MONTH, { qty: 10, unit_price_cents: 999_999, recurrence: 'one_time' }]);
    expect(seed!.billing_amount_cents).toBe(1_000_000);
  });
});

describe('a term must be known for TCV to be complete', () => {
  it('flags termMissing and understates TCV when no term is set', () => {
    const r = computeRecurringRollup([AI_MONTH]); // no line term, no default
    expect(r.termMissing).toBe(true);
    expect(r.mrrCents).toBe(1_000_000);
    expect(r.tcvCents).toBe(0); // recurring contributes 0 to TCV without a term
  });

  it('a per-line term overrides the quote default', () => {
    const r = computeRecurringRollup([{ ...AI_MONTH, term_months: 12 }], 36);
    expect(r.tcvCents).toBe(1_000_000 * 12);
    expect(r.termMissing).toBe(false);
  });
});
