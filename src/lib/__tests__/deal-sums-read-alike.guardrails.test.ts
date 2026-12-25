/**
 * A deal's figures read alike (2026-12-25). The deal, the board and the
 * pipeline card told a deal's value in whole kronor ("48 000 kr"); the deals
 * page's tiles and a contact's Deals card told the same figure with öre
 * ("48 000,00 kr · ~38 400,00 kr weighted"). Every money call on a deal
 * surface states its digits: at least `minimumFractionDigits: 0`, so no
 * trailing ",00" — and the site's amount_decimals setting still caps it.
 */
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const root = join(__dirname, '..', '..', '..');
const SURFACES = [
  'src/pages/admin/DealsPage.tsx',
  'src/pages/admin/DealDetailPage.tsx',
  'src/components/admin/DealSection.tsx',
  'src/components/admin/DealKanban.tsx',
  'src/components/admin/DealKanbanCard.tsx',
  'src/components/admin/deals/PipelineSummary.tsx',
  'src/components/admin/deals/StaleDealsCard.tsx',
  'src/components/admin/deals/DealValueCard.tsx',
  'src/components/admin/deals/DealHistoryTimeline.tsx',
];

/** Each call's argument list, parentheses counted. */
function calls(src: string, name: RegExp): string[] {
  const out: string[] = [];
  for (const m of src.matchAll(name)) {
    let i = (m.index ?? 0) + m[0].length, depth = 1;
    const start = i;
    while (depth && i < src.length) {
      if (src[i] === '(') depth++;
      else if (src[i] === ')') depth--;
      i++;
    }
    out.push(src.slice(start, i - 1));
  }
  return out;
}

describe("a deal's figures read alike", () => {
  it('every money call on a deal surface says how many digits it shows', () => {
    const bare: string[] = [];
    for (const f of SURFACES) {
      const src = readFileSync(join(root, f), 'utf8');
      for (const args of calls(src, /\b(?:formatCurrency|formatPrice|formatTotals)\(/g)) {
        // A bare call has no third argument (and is not the hook's own declaration).
        const depthless = args.replace(/\([^()]*\)/g, '').replace(/\{[^{}]*\}/g, '{}');
        if (depthless.split(',').length < 3 && !/=>/.test(args)) bare.push(`${f}: ${args.trim().slice(0, 60)}`);
      }
    }
    expect(bare).toEqual([]);
  });
});
