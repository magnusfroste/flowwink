import { describe, it, expect } from 'vitest';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

/**
 * The deal is the hub (2026-12-17).
 *
 * The deal page listed its quotes and nothing after them: the agreement, the
 * services and the invoices were on three other pages, and what to do next was
 * the seller's to remember. One read (`deal_trail`) names the chain and the
 * next step, for the page and for an agent; and a quote is born with a last
 * day, whoever writes it.
 */
const root = join(__dirname, '../../..');
const read = (p: string) => readFileSync(join(root, p), 'utf8');
const migrationsDir = join(root, 'supabase/migrations');
const migration = read('supabase/migrations/20261217100000_affaren-ar-navet.sql');
const card = read('src/components/admin/deals/DealTrailCard.tsx');
const hook = read('src/hooks/useDealTrail.ts');

/** Every step `deal_trail` can answer, read out of the function itself. */
const stepsInSql = [...new Set([...migration.matchAll(/jsonb_build_object\('step', '([a-z_]+)'/g)].map((m) => m[1]))].sort();

describe('one read names the chain and the next step', () => {
  it('the function answers the steps the page knows, and the page knows every one', () => {
    expect(stepsInSql.length).toBeGreaterThanOrEqual(9);
    const typed = [...hook.matchAll(/'([a-z_]+)'/g)].map((m) => m[1]);
    for (const step of stepsInSql) {
      expect(typed, `useDealTrail types ${step}`).toContain(step);
      if (step !== 'none') expect(card, `DealTrailCard words ${step}`).toContain(`case '${step}':`);
    }
  });

  it('it is the deal module\'s read, and each part is listed for a role that has its module', () => {
    expect(migration).toMatch(/v_service OR public\.can_access_module\(auth\.uid\(\), 'deals'\)/);
    for (const module of ['quotes', 'contracts', 'subscriptions', 'invoicing']) {
      expect(migration, module).toContain(`IF v_service OR public.can_access_module(auth.uid(), '${module}') THEN`);
    }
    expect(migration).toMatch(/REVOKE ALL ON FUNCTION public\.deal_trail\(uuid\) FROM PUBLIC, anon;/);
  });

  it('whether an agreement follows is asked of the one reader the stage moves by', () => {
    expect(migration).toContain('public.quote_accept_means_agreement()');
    expect(migration).not.toMatch(/accept_behavior/);
  });

  it('the page and an agent read the same function', () => {
    expect(hook).toContain("supabase.rpc('deal_trail'");
    const core = read('supabase/functions/_shared/execute/core.ts');
    expect(core).toMatch(/supabase\.rpc\('deal_trail', \{ p_deal_id: deal_id \}\)/);
    expect(core).toContain('next_step: next');
    expect(read('src/lib/modules/deals-module.ts')).toContain('### What is next');
  });

  it('no later migration redefines it without the gate', () => {
    const later = readdirSync(migrationsDir).filter((f) => f > '20261217100000_affaren-ar-navet.sql' && f.endsWith('.sql'));
    for (const f of later) {
      const sql = readFileSync(join(migrationsDir, f), 'utf8');
      if (!/CREATE OR REPLACE FUNCTION public\.deal_trail\(/.test(sql)) continue;
      expect(sql, f).toMatch(/can_access_module\(auth\.uid\(\), 'deals'\)/);
    }
  });
});

describe('the deal page shows the chain', () => {
  const page = read('src/pages/admin/DealDetailPage.tsx');

  it('the card is in the middle of the deal, with the next step first', () => {
    expect(page).toMatch(/<DealTrailCard\s+dealId=\{deal\.id\}\s+leadId=\{deal\.lead_id\}\s+canEdit=\{isWriter\}/);
    expect(card.indexOf('data-testid="deal-next-step"')).toBeGreaterThan(0);
    expect(card.indexOf('data-testid="deal-next-step"')).toBeLessThan(card.indexOf('aria-label="Quotes"'));
    for (const part of ['Quotes', 'Agreement', 'Services', 'Invoices']) expect(card).toContain(`aria-label="${part}"`);
  });

  it('a service quote is shown by the month and its term, not one period with VAT on it', () => {
    expect(card).toContain('computeRecurringRollup(q.line_items ?? [], q.default_term_months ?? null)');
    expect(card).toMatch(/r\.hasRecurring\s*\?\s*`\$\{money\(r\.mrrCents, q\.currency\)\} \/ month/);
  });

  it('Create Quote makes the draft and opens it: no dialog that asks for a date', () => {
    expect(card).not.toContain('CreateQuoteDialog');
    expect(card).toMatch(/createQuote\.mutate\(\{ lead_id: leadId, deal_id: dealId \}, \{ onSuccess: \(q\) => navigate\(`\/admin\/quotes\/\$\{q\.id\}`\) \}\)/);
  });

  it('the agreement step lands in the dialog on the quote, where the draft is prefilled', () => {
    expect(card).toContain('`/admin/quotes/${next.quote_id}?draft=agreement`');
    const quotePage = read('src/pages/admin/QuoteDetailPage.tsx');
    expect(quotePage).toContain("searchParams.get('draft') === 'agreement'");
    expect(quotePage).toMatch(/p\.delete\('draft'\)/);
    // The dialog is prefilled from the form, so it opens when the form is seeded: opened on the quote's
    // row alone (2026-12-17) it had no term, so the agreement had no dates and its services no commitment.
    expect(quotePage).toContain('const formSeeded = loadedLineCount !== null;');
    expect(quotePage).toMatch(/if \(!wantsAgreement \|\| quote\?\.status !== 'accepted' \|\| !formSeeded\) return;/);
  });
});

describe('a quote is born with a last day', () => {
  it('the rule is the row\'s: a trigger before insert, never touching a written date', () => {
    expect(migration).toMatch(/CREATE TRIGGER a_quotes_born_with_a_last_day\s+BEFORE INSERT ON public\.quotes/);
    expect(migration).toMatch(/IF NEW\.valid_until IS NULL THEN\s+NEW\.valid_until := public\.platform_today\(\) \+ public\.quote_valid_days\(\);/);
  });

  it('the days are a described setting', () => {
    expect(read('supabase/functions/_shared/settings/catalog.ts')).toMatch(/quotes: \{[^\n]*valid_days:/);
  });
});
