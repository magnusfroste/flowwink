/**
 * The sales chain speaks the seller's words (2026-12-17).
 *
 * Read on the staff path's own screenshots, as a seller walking lead → deal →
 * quote → agreement → service → invoice: a filled quote line was four boxes
 * with nothing over them; the head of a quote gave one month with tax as its
 * amount; the agreement's billing asked for "Every N intervals" and a tax rate
 * of "0.25 = 25%" and offered "Run billing sweep"; the services list was
 * introduced as "Stripe subs sync via webhook; manual subs billed nightly";
 * the agreement's text was "the source of truth" for "ClawWink (via MCP)";
 * the deal's card offered "Create Quote" twice, and once more beside a signed
 * agreement; and neither the quote nor the agreement led back to the deal.
 *
 * The scanner reads every admin file of the chain for machine-room words in
 * text a person reads, and the count may only shrink.
 */
import { describe, it, expect } from 'vitest';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';

const root = join(__dirname, '../../..');
const read = (p: string) => readFileSync(join(root, p), 'utf8');
const walk = (dir: string): string[] => readdirSync(join(root, dir)).flatMap((f) => {
  const p = `${dir}/${f}`;
  if (statSync(join(root, p)).isDirectory()) return f === '__tests__' ? [] : walk(p);
  return /\.tsx$/.test(f) ? [p] : [];
});

/** Where a seller works from the deal to the invoice. */
const CHAIN = [
  ...['deals', 'quotes', 'contracts', 'subscriptions', 'invoices'].flatMap((d) => walk(`src/components/admin/${d}`)),
  ...readdirSync(join(root, 'src/pages/admin')).filter((f) => /^(Deal|Quote|Contract|Subscription|Invoice)[A-Za-z]*\.tsx$/.test(f)).map((f) => `src/pages/admin/${f}`),
];
/** Words of the machine room: how it is built, not what it does for the seller. */
const MACHINE = /\b(webhooks?|cron|sweep|MCP|ClawWink|source of truth|RPC|N intervals|JSON)\b/;
/** Text a person reads: between tags, or in a prop that is shown. */
const SHOWN = [/>([^<>{}\n]{3,})</g, /\b(?:description|title|placeholder|label)="([^"\n]{3,})"/g, /\b(?:title|placeholder)=\{?'([^'\n]{3,})'/g];

function machineWords(src: string): string[] {
  const code = src.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');
  return SHOWN.flatMap((re) => [...code.matchAll(re)].map((m) => m[1].trim())).filter((t) => MACHINE.test(t));
}

describe('the sales chain speaks the seller\'s words', () => {
  it('the scanner sees the words it exists for', () => {
    expect(machineWords('<p>Stripe subs sync via webhook; manual subs billed nightly</p>')).toHaveLength(1);
    expect(machineWords('<Label className="text-xs">Every N intervals</Label>')).toHaveLength(1);
    expect(machineWords('<Button><Play /> Run billing sweep</Button>')).toHaveLength(1);
    expect(machineWords('<p>The customer signs this text.</p>')).toHaveLength(0);
    expect(machineWords('// a cron job sweeps here\n<p>Invoiced every morning</p>')).toHaveLength(0);
  });

  it('no file of the chain shows more machine-room words than it did (the count may only shrink)', () => {
    expect(CHAIN.length).toBeGreaterThan(40);
    const found = CHAIN.flatMap((f) => machineWords(read(f)).map((t) => `${f}: ${t.slice(0, 90)}`));
    // 2026-12-17: 999 left, none of them on the walk from deal to invoice. Lower it when one goes.
    expect(found.length, found.join('\n')).toBeLessThanOrEqual(2);
  });

  it('every field of a quote line and an invoice line is named', () => {
    for (const [file, marker, end] of [
      ['src/pages/admin/QuoteDetailPage.tsx', 'data-testid="quote-line"', '<Button variant="ghost" size="icon"'],
      ['src/pages/admin/InvoiceDetailPage.tsx', 'data-testid="invoice-line"', '<Button variant="ghost" size="icon"'],
    ] as const) {
      const src = read(file);
      const at = src.indexOf(marker);
      expect(at, `${file} marks its line`).toBeGreaterThan(-1);
      const line = src.slice(at, src.indexOf(end, at));
      // A field is its tag and its attributes: up to the next tag that opens a line.
      const fields = [...line.matchAll(/<(?:Input|SelectTrigger)\b[\s\S]*?(?=\n\s*<)/g)].map((m) => m[0]);
      expect(fields.length, file).toBeGreaterThanOrEqual(3);
      const unnamed = fields.filter((f) => {
        const id = /\bid=(\{`[^`]+`\})/.exec(f)?.[1];
        return !/aria-label=/.test(f) && !(id && line.includes(`htmlFor=${id}`));
      });
      expect(unnamed, `${file}: a field with no label`).toEqual([]);
    }
  });

  it('a quote says its price as the deal does, and leads back to the deal', () => {
    const quote = read('src/pages/admin/QuoteDetailPage.tsx');
    expect(quote).toContain('to={`/admin/deals/${quote.deal_id}`}');
    expect(quote).toMatch(/rollup\.hasRecurring \? \(\s*<span data-testid="quote-header-amount">\s*<span className="font-mono">\{formatAmount\(rollup\.mrrCents\)\}<\/span> \/ month/);
    expect(quote).not.toMatch(/\(MRR\)|\(ARR\)|Binding term/);
  });

  it('an agreement says its number and leads back to the deal and the quote', () => {
    const page = read('src/pages/admin/ContractEditorPage.tsx');
    expect(page).toContain('data-testid="contract-number">{contract.contract_number}');
    expect(page).toContain('to={`/admin/deals/${contract.deal_id}`}');
    expect(page).toContain('to={`/admin/quotes/${contract.quote_id}`}');
    expect(read('src/hooks/useContractWorkflow.ts')).toContain(".select('*, quotes(quote_number)')");
  });

  it('the agreement\'s tax rate is typed as a percentage and stored as a fraction', () => {
    const panel = read('src/components/admin/contracts/ContractBillingPanel.tsx');
    expect(panel).toContain('Tax rate (%)');
    expect(panel).toContain('billing_tax_rate: (Number(taxRate) || 0) / 100,');
    expect(panel).toContain('String(Math.round((rate ?? 0.25) * 10000) / 100)');
    expect(panel).not.toContain('0.25 = 25%');
  });

  it('the deal\'s card offers a quote once, and not beside an agreement', () => {
    const card = read('src/components/admin/deals/DealTrailCard.tsx');
    expect(card).toContain('{canEdit && !trailLoading && !step?.create && (trail?.agreements?.length ?? 0) === 0 && (');
  });
});
