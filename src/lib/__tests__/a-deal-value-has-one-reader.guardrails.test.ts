import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { describe, expect, it } from 'vitest';

/**
 * What a deal is worth has one reader (2026-12-16).
 *
 * `deals.value_cents` is the order value: what the lines add up to over the
 * contract term, or the estimate somebody typed. A board, a total or a KPI
 * that prints it as it stands shows 864 000 kr beside a card that says
 * 288 000 a year, and the day a line is added the two no longer describe the
 * same deal. `dealValue(deal, basis)` (src/lib/recurring-value.ts) reads the
 * lines, the term and the site's basis; `useDealValue()` is the hook over it.
 *
 * The guard does not list the surfaces it knows. It walks every file in src/
 * that reads the deals table or the Deal type, and counts the places where a
 * deal's `value_cents` is formatted or summed directly. The count may only
 * shrink; a new surface that prints the raw column turns this red.
 */
const root = join(__dirname, '../../..');
const SRC = join(root, 'src');

function walk(dir: string, out: string[] = []): string[] {
  for (const name of readdirSync(dir)) {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) {
      if (name === '__tests__' || name === 'node_modules') continue;
      walk(path, out);
    } else if (/\.(ts|tsx)$/.test(name) && !/\.test\.tsx?$/.test(name)) {
      out.push(path);
    }
  }
  return out;
}

/** A file that handles deals: it reads the table, or the type, or one of the deal hooks. */
const HANDLES_DEALS = /from\('deals'\)|\bDeal\b[^a-zA-Z]|useDeals?\(|useStaleDeals\(|StaleDeal\b/;

/**
 * A deal's stored value printed or added up as it stands:
 *   formatCurrency(deal.value_cents …)      formatPrice(d.value_cents …)
 *   sum + d.value_cents                     += deal.value_cents
 *   (d) => d.value_cents                    an accessor handed to a summer
 */
const RAW_USE = [
  /format(?:Currency|Price|Money)\(\s*[\w.?]*\bvalue_cents\b/g,
  /(?:\+=|\bsum\s*\+|\bacc\s*\+|\btotal\s*\+)\s*\(?\s*[\w.?]*\bvalue_cents\b/g,
  /\(\s*\w+\s*\)\s*=>\s*\w+\.value_cents\b/g,
];

/**
 * Files where `value_cents` is not a deal's: the same column name on a
 * contract, an inventory valuation, a conversion goal. Named by what they
 * hold, so a deal surface can never hide here.
 */
const NOT_A_DEAL: Record<string, string> = {
  'src/components/admin/inventory/InventoryValuationPanel.tsx': 'stock valuation per product',
  'src/components/admin/analytics/ConversionsTab.tsx': 'what a conversion goal is worth',
};

function findings(): string[] {
  const out: string[] = [];
  for (const file of walk(SRC)) {
    const rel = relative(root, file);
    if (rel === 'src/lib/recurring-value.ts') continue; // the reader itself
    const text = readFileSync(file, 'utf8');
    if (!/value_cents/.test(text)) continue;
    if (NOT_A_DEAL[rel]) continue;
    if (!HANDLES_DEALS.test(text)) continue;
    const lines = text.split('\n');
    lines.forEach((line, i) => {
      if (RAW_USE.some((re) => { re.lastIndex = 0; return re.test(line); })) out.push(`${rel}:${i + 1}: ${line.trim()}`);
    });
  }
  return out;
}

/**
 * What is left, and why each is not a board figure:
 *   - useLeadPipelineChain: the contact's process strip puts deal, quote,
 *     agreement and invoice side by side; a deal and an agreement are both the
 *     order value there, on purpose.
 * Lower this when one goes; never raise it.
 */
const BASELINE = 1;

describe("a deal's value is read through dealValue", () => {
  const found = findings();

  it('no new surface prints or sums the stored column as it stands', () => {
    expect(found, `raw readers of a deal's value_cents:\n${found.join('\n')}`).toHaveLength(BASELINE);
  });

  it('the one that is left is the process strip', () => {
    expect(found.every((f) => f.startsWith('src/hooks/useLeadPipelineChain.ts'))).toBe(true);
  });

  it('the scanner sees the shapes it is for', () => {
    const hit = (line: string) => RAW_USE.some((re) => { re.lastIndex = 0; return re.test(line); });
    expect(hit('{formatCurrency(deal.value_cents, deal.currency)}')).toBe(true);
    expect(hit('formatPrice(d.value_cents, d.currency, { minimumFractionDigits: 0 })')).toBe(true);
    expect(hit('const total = deals.reduce((sum, d) => sum + d.value_cents, 0);')).toBe(true);
    expect(hit('acc[stage].value += deal.value_cents || 0;')).toBe(true);
    expect(hit('sumByCurrency(deals, (d) => d.value_cents, (d) => d.currency)')).toBe(true);
    expect(hit('sumByCurrency(deals, (d) => valueOf(d).cents, (d) => d.currency)')).toBe(false);
    expect(hit('formatCurrency(dealValue(deal, basis).cents, deal.currency)')).toBe(false);
  });

  it('the old two-argument headline is gone, with the second dialog', () => {
    const all = walk(SRC).map((f) => readFileSync(f, 'utf8')).join('\n');
    expect(all).not.toMatch(/\bdealHeadline\b/);
    expect(all).not.toMatch(/CreateDealDialogWithLeadPicker|from '\.\/CreateDealDialog'/);
  });
});

describe('the deal carries its lines, and the proof stays', () => {
  const read = (p: string) => readFileSync(join(root, p), 'utf8');
  const sql = read('supabase/migrations/20261216190000_affaren-bar-sina-rader.sql');

  it('the row derives the value: no writer has to know the rule', () => {
    expect(sql).toMatch(/CREATE TRIGGER a_deals_value_follows_lines\s+BEFORE INSERT OR UPDATE ON public\.deals/);
    expect(sql).toMatch(/NEW\.value_cents := \(v_value->>'order_value_cents'\)::bigint/);
    // The quote tells the deal, on a new quote and on a changed one.
    expect(sql).toMatch(/CREATE TRIGGER quotes_tell_their_deal\s+AFTER UPDATE OF status, deal_id, line_items, default_term_months ON public\.quotes/);
    expect(sql).toMatch(/CREATE TRIGGER quotes_tell_their_deal_on_insert\s+AFTER INSERT ON public\.quotes/);
  });

  it('what only the platform calls is not open to a session', () => {
    expect(sql).toMatch(/REVOKE ALL ON FUNCTION public\.deal_follows_its_quote\(uuid\) FROM PUBLIC, anon, authenticated/);
  });

  it('the generated types carry the columns the app reads', () => {
    const types = read('src/integrations/supabase/types.ts');
    const deals = types.slice(types.indexOf('      deals: {'), types.indexOf('      deals: {') + 4000);
    for (const column of ['line_items: Json', 'term_months: number | null', 'value_source: string', 'value_quote_id: string | null']) {
      expect(deals, column).toContain(column);
    }
  });

  it('the agent surface says it, and refuses what would be a silent no-op', () => {
    const seed = read('src/lib/modules/deals-module.ts');
    expect(seed).toMatch(/line_items:\s*\{/);
    expect(seed).toMatch(/term_months:\s*\{/);
    const core = read('supabase/functions/_shared/execute/core.ts');
    expect(core).toMatch(/its value_cents and product_id are derived from them and cannot be set on their own/);
    expect(core).toMatch(/lines and term follow its quote/);
  });

  it('the battery sells a deal with two lines, and a person does it in the browser', () => {
    const battery = read('scripts/process-battery/scenarios/quote-to-cash.ts');
    expect(battery).toMatch(/await dealCarriesItsLines\(s\);/);
    expect(battery).toMatch(/the deal now says what was sent: quoted/);
    expect(battery).toMatch(/the deal is the seller\\'s estimate again/);
    const staff = read('scripts/staff-path/index.ts');
    expect(staff).toMatch(/async function dealByHand\(/);
    expect(staff).toMatch(/getByTestId\('deal-calculation'\)/);
    expect(staff).toMatch(/'deal-page\.png'/);
  });
});
