import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { isRecurringPrice, perPeriod, priceParts, productRecurrence, readPriceSplit, termFacts, termText, termTotal, type PriceGroup } from '../../../supabase/functions/_shared/quote-price';
import { computeRecurringRollup } from '../recurring-value';
import { resolveUiText } from '../../../supabase/functions/_shared/locale/ui-text';

/**
 * What the customer accepts on a quote says what the price IS (2026-12-16).
 *
 * A seller wrote 24 000 kr a month for 36 months. The customer's page and the
 * mail said "Total 24 000 kr": no period, no term, and beside a one-time fee the
 * two were added into a sum nobody pays. One function splits the price
 * (`quote_price_split`) and one file words it (`quote-price.ts`); every place a
 * customer reads a quote asks them.
 */
const root = join(__dirname, '../../..');
const read = (p: string) => readFileSync(join(root, p), 'utf8');
const sv = resolveUiText({}, 'sv', 'sv');
const en = resolveUiText({}, 'en', 'en');
const money = (c: number) => `${c / 100} kr`;

const MIXED: PriceGroup[] = [
  { recurrence: 'month', subtotal_cents: 2400000, tax_cents: 600000, total_cents: 3000000 },
  { recurrence: 'one_time', subtotal_cents: 500000, tax_cents: 125000, total_cents: 625000 },
];
const ONCE: PriceGroup[] = [MIXED[1]];

describe('the words', () => {
  it('a monthly and a one-time sum are two prices, never one', () => {
    expect(priceParts(MIXED, 'total_cents', money, en, 3625000)).toEqual(['30000 kr / month', '6250 kr one-time']);
    expect(priceParts(MIXED, 'total_cents', money, sv, 3625000)).toEqual(['30000 kr / månad', '6250 kr engångsbelopp']);
  });

  it('a quote with one-time lines only reads as it always did', () => {
    expect(priceParts(ONCE, 'total_cents', money, en, 625000)).toEqual(['6250 kr']);
    expect(isRecurringPrice(ONCE)).toBe(false);
    expect(termText(en, ONCE, 36)).toBeNull();
  });

  it('without an answer from the database the plain amount is shown', () => {
    expect(priceParts(null, 'total_cents', money, en, 625000)).toEqual(['6250 kr']);
    expect(readPriceSplit(undefined)).toBeNull();
    expect(readPriceSplit([])).toBeNull();
  });

  it('the term is said when something recurs', () => {
    expect(termText(en, MIXED, 36)).toBe('36 months');
    expect(termText(sv, MIXED, 36)).toBe('36 månader');
    expect(termText(en, MIXED, 1)).toBe('1 month');
    expect(termText(en, MIXED, null)).toBeNull();
    expect(termText(en, MIXED, 0)).toBeNull();
  });

  it('with a term the whole deal has a price, as the seller reads it', () => {
    expect(termTotal(MIXED, 36)).toEqual({ net_cents: 2400000 * 36 + 500000, gross_cents: 3000000 * 36 + 625000 });
    const rollup = computeRecurringRollup([
      { qty: 1, unit_price_cents: 2400000, recurrence: 'month' }, { qty: 1, unit_price_cents: 500000 }], 36);
    expect(termTotal(MIXED, 36)?.net_cents).toBe(rollup.tcvCents);
    expect(termFacts(MIXED, 36, money, sv)).toEqual([
      { label: 'Avtalstid', value: '36 månader' },
      { label: 'Totalt under avtalstiden, exkl. moms', value: '869000 kr' },
      { label: 'Totalt under avtalstiden, inkl. moms', value: '1086250 kr' },
    ]);
  });

  it('a yearly price keeps its cents over the term', () => {
    const yearly: PriceGroup[] = [{ recurrence: 'year', subtotal_cents: 10000000, tax_cents: 2500000, total_cents: 12500000 }];
    expect(termTotal(yearly, 12)).toEqual({ net_cents: 10000000, gross_cents: 12500000 });
    expect(termTotal(yearly, 36)?.net_cents).toBe(30000000);
  });

  it('without a term, or with nothing recurring, there is no such total', () => {
    expect(termTotal(MIXED, null)).toBeNull();
    expect(termTotal(ONCE, 36)).toBeNull();
    expect(termFacts(MIXED, null, money, en)).toEqual([]);
  });

  it('a product sold by the month is one, also when its interval is unsaid', () => {
    expect(productRecurrence({ type: 'recurring', billing_interval: null })).toBe('month');
    expect(productRecurrence({ type: 'recurring', billing_interval: 'year' })).toBe('year');
    expect(productRecurrence({ type: 'one_time', billing_interval: 'month' })).toBe('one_time');
    expect(productRecurrence(null)).toBe('one_time');
    expect(perPeriod(en, 'one_time')).toBe('');
  });
});

describe('every place a customer reads a quote asks the same question', () => {
  const newest = (fn: string) => {
    const dir = join(root, 'supabase/migrations');
    for (const f of readdirSync(dir).sort().reverse()) {
      const sql = readFileSync(join(dir, f), 'utf8');
      const at = sql.indexOf(`CREATE OR REPLACE FUNCTION public.${fn}(`);
      if (at >= 0) return sql.slice(at, sql.indexOf('\n$$;', at));
    }
    throw new Error(`no definition of ${fn}`);
  };

  it.each(['get_public_quote', 'my_quotes', 'get_quote_certificate'])('%s hands over the split and the term', (fn) => {
    const body = newest(fn);
    expect(body).toMatch(/quote_price_split\(/);
    expect(body).toContain("'default_term_months'");
  });

  it('every reader of a quote total outside the admin words it through quote-price', () => {
    // Discovered, not listed: whoever formats a quote's total for a customer.
    const files = ['src/pages', 'src/pages/account', 'supabase/functions/comms-send', 'supabase/functions/quote-sign']
      .flatMap((d) => readdirSync(join(root, d)).filter((f) => /\.tsx?$/.test(f)).map((f) => `${d}/${f}`));
    const readers = files.filter((f) => {
      const src = read(f);
      return /\bquotes?\b/i.test(src) && /(my_quotes|get_quote_certificate|usePublicQuote|quote\.total_cents)/.test(src);
    });
    expect(readers).toEqual(expect.arrayContaining(['src/pages/PublicQuotePage.tsx', 'supabase/functions/comms-send/quote_email.ts', 'supabase/functions/quote-sign/index.ts']));
    expect(readers.filter((f) => !/_shared\/quote-price/.test(read(f)))).toEqual([]);
  });

  it('the mail reads the lines where the quote keeps them, not the table only', () => {
    const mail = read('supabase/functions/comms-send/quote_email.ts');
    expect(mail).toMatch(/resolveSignedQuoteLines\(/);
    expect(mail).toMatch(/jsonbLines: quote\.line_items/);
    expect(mail).not.toMatch(/fmt\.money\(quote\.total_cents/);
  });

  it('the customer\'s quote page has no English outside t()', () => {
    const page = read('src/pages/PublicQuotePage.tsx').replace(/\/\*[\s\S]*?\*\/|^\s*\/\/.*$/gm, '');
    const jsx = page.slice(page.indexOf('return ('));
    const loose = [...jsx.matchAll(/>\s*([A-Z][a-z]+[^<>{}=]*)\s*[<{]/g)].map((m) => m[1].trim());
    expect(loose).toEqual([]);
  });
});
