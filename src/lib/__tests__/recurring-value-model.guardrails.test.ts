import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

/**
 * The recurring-value model — a price keeps its dimension from product to quote.
 * The load-bearing invariants: the additions are product-driven, additive and
 * nullable (so the one-time product-sales flow is untouched), and the rollups
 * are derived, never typed. See docs/architecture/recurring-value-model.md.
 */

const productMig = readFileSync(
  resolve(__dirname, '../../../supabase/migrations/20260808370000_product-cadence.sql'), 'utf-8');
const quoteMig = readFileSync(
  resolve(__dirname, '../../../supabase/migrations/20260808380000_quote-line-recurrence.sql'), 'utf-8');
const quoteSheet = readFileSync(
  resolve(__dirname, '../../../src/pages/admin/QuoteDetailPage.tsx'), 'utf-8');
const contractDialog = readFileSync(
  resolve(__dirname, '../../../src/components/admin/contracts/NewContractDialog.tsx'), 'utf-8');
const subscriptionBirth = readFileSync(
  resolve(__dirname, '../../../supabase/migrations/20260808350000_portal-ticket-and-delivery.sql'), 'utf-8');

describe('the cadence lives on the product, additive and nullable', () => {
  it('adds billing_interval + default_term_months to products', () => {
    expect(productMig).toMatch(/ADD COLUMN IF NOT EXISTS billing_interval text/);
    expect(productMig).toMatch(/ADD COLUMN IF NOT EXISTS default_term_months integer/);
  });

  it('constrains the interval to month|year but allows NULL', () => {
    expect(productMig).toMatch(/billing_interval IS NULL OR billing_interval IN \('month', 'year'\)/);
  });

  it('backfills recurring products to monthly and leaves one_time untouched', () => {
    // The one-time flow must be unaffected: no UPDATE targets type='one_time'.
    expect(productMig).toMatch(/SET billing_interval = 'month'\s*WHERE type = 'recurring'/);
    expect(productMig).not.toMatch(/WHERE type = 'one_time'/);
  });
});

describe('the quote carries a default binding term', () => {
  it('adds quotes.default_term_months, nullable and positive', () => {
    expect(quoteMig).toMatch(/ALTER TABLE public\.quotes\s*ADD COLUMN IF NOT EXISTS default_term_months integer/);
    expect(quoteMig).toMatch(/default_term_months IS NULL OR default_term_months > 0/);
  });

  it('does NOT touch the dead quote_items table', () => {
    // quote_items has 0 rows and is superseded by the JSONB quotes.line_items;
    // per-line recurrence rides in the InvoiceLineItem shape, not a table column.
    // (The comment legitimately names quote_items to explain why — strip it.)
    const code = quoteMig.split('\n').filter((l) => !l.trim().startsWith('--')).join('\n');
    expect(code).not.toMatch(/quote_items/);
  });
});

describe('step 4: the dimension travels quote → contract → subscription', () => {
  it('the quote hands the contract its recurring billing and term, and TCV as value', () => {
    // The prefill is the seam. Before this, value_cents was quote.total_cents —
    // ONE period's total posing as the agreement's worth.
    expect(quoteSheet).toMatch(/billing:\s*deriveContractBilling\(lineItems\)/);
    expect(quoteSheet).toMatch(/term_months:/);
    expect(quoteSheet).toMatch(/rollup\.tcvCents\s*:\s*quote\.total_cents/);
  });

  it('the dialog derives the end date from the term — visibly, in the form', () => {
    // create_subscription_from_contract computes commitment_months from
    // start/end; deriving the dates up front means the commitment the customer
    // signs is the one the service is born with.
    expect(contractDialog).toMatch(/prefill\?\.term_months/);
    // On the business's calendar, month arithmetic on the date parts (a
    // Date + setMonth + toISOString lost a day across DST).
    expect(contractDialog).toMatch(/addMonthsYmd\(startStr, prefill\.term_months\)/);
  });

  it('the dialog writes the billing terms onto the born agreement', () => {
    expect(contractDialog).toMatch(/billing_amount_cents:\s*prefill\.billing\.billing_amount_cents/);
    expect(contractDialog).toMatch(/billing_interval:\s*prefill\.billing\.billing_interval/);
  });

  it('the born service inherits amount, interval and commitment from the contract', () => {
    // The step-4 verification: create_subscription_from_contract (already
    // shipped) reads exactly the fields the dialog now seeds.
    const birth = subscriptionBirth.slice(subscriptionBirth.indexOf('create_subscription_from_contract'));
    expect(birth).toMatch(/COALESCE\(c\.billing_amount_cents, c\.value_cents, 0\)/);
    expect(birth).toMatch(/NULLIF\(c\.billing_interval, ''\)/);
    expect(birth).toMatch(/commitment_months/);
    expect(birth).toMatch(/age\(c\.end_date, c\.start_date\)/);
  });
});

describe('step 3: the deal headlines a derived basis, configured as data', () => {
  const dealsPage = readFileSync(
    resolve(__dirname, '../../../src/pages/admin/DealsPage.tsx'), 'utf-8');
  const kanbanCard = readFileSync(
    resolve(__dirname, '../../../src/components/admin/DealKanbanCard.tsx'), 'utf-8');
  const settings = readFileSync(
    resolve(__dirname, '../../../src/hooks/useSiteSettings.tsx'), 'utf-8');

  it('the basis is a site setting (data), never a tenant code branch', () => {
    expect(settings).toMatch(/deal_value_basis:\s*'per_period'\s*\|\s*'arr'\s*\|\s*'tcv'/);
    expect(settings).toMatch(/useSiteSettings<SalesPipelineSettings>\('sales_pipeline'/);
  });

  it('both deal surfaces render through the one reader, not raw value_cents', () => {
    // dealValue reads the deal's lines and term (2026-12-16); the board asks it
    // through useDealValue, which adds the site's basis.
    expect(kanbanCard).toMatch(/useDealValue\(\)\(deal\)/);
    expect(dealsPage).toMatch(/dealValue\(deal, valueBasis\)/);
    expect(kanbanCard + dealsPage).not.toMatch(/formatCurrency\(deal\.value_cents/);
  });
});

describe('step 5: one dimension per sum, and the agent learns the inheritance', () => {
  const dealsHook = readFileSync(
    resolve(__dirname, '../../../src/hooks/useDeals.ts'), 'utf-8');
  const pipelineSummary = readFileSync(
    resolve(__dirname, '../../../src/components/admin/deals/PipelineSummary.tsx'), 'utf-8');
  const contractsModule = readFileSync(
    resolve(__dirname, '../../../src/lib/modules/contracts-module.ts'), 'utf-8');

  it('pipeline stats normalise every deal through dealValue before summing', () => {
    // A deal sold for 36 months and a one-off sale are not the same kind of
    // number until they are put in one basis; the sums must not mix them. The
    // select brings the lines and the term the reader needs; the basis keys the
    // query cache.
    expect(dealsHook).toMatch(/\.select\('stage, value_cents, line_items, term_months, currency, closed_at/);
    expect(dealsHook).toMatch(/queryKey:\s*\['deal-stats', basis, configSignature\]/);
    const statsFn = dealsHook.slice(dealsHook.indexOf('export function useDealStats'));
    expect(statsFn).toMatch(/dealValue\(/);
    // No raw value_cents may reach a += after normalisation exists.
    expect(statsFn).not.toMatch(/\+=\s*deal\.value_cents/);
  });

  it('the pipeline summary bar sums the same dimension', () => {
    expect(pipelineSummary).toMatch(/sum \+ valueOf\(d\)\.cents/);
    expect(pipelineSummary).not.toMatch(/sum \+ \(d\.value_cents \|\| 0\)/);
  });

  it('manage_contract instructions teach the quote inheritance to agents', () => {
    // The MCP operator must get the same seam the UI got: per-period billing,
    // term-derived dates, TCV as value, one-time items excluded.
    const skill = contractsModule.slice(contractsModule.indexOf("name: 'manage_contract'"));
    // The instructions string is single-line; bound the slice to its own line.
    const instrStart = skill.indexOf('instructions:');
    const instructions = skill.slice(instrStart, skill.indexOf('\n', instrStart));
    // The row takes the fee from the quote itself since 2026-12-15 (contracts_billing_from_quote).
    expect(instructions).toMatch(/Pass quote_id and the agreement takes the quote\\'s recurring per-period sum and its cadence by itself/);
    expect(instructions).toMatch(/end = start \+ term months/);
    expect(instructions).toMatch(/commitment_months/);
    expect(instructions).toMatch(/TOTAL contract value/);
    expect(instructions).toMatch(/One-time items belong on the first invoice/);
  });
});
