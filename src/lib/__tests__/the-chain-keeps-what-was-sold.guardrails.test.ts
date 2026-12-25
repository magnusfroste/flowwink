/**
 * Guardrail: the sales chain keeps what was sold, and a test run sends nothing.
 *
 * Optic, 2026-12-24. An operator ran the whole chain with a test customer:
 * contact → deal → quote → agreement → signature → delivery → invoice. Four
 * things the platform got wrong on the way, each pinned here:
 *
 * 1. `manage_quote send` with `email: false` mailed the customer anyway — the
 *    invoice and the agreement honoured the flag, the quote did not.
 * 2. A deal line had nowhere to keep the product's variant, so "Trusted Core"
 *    reached the service as text only. The quote, the agreement and the
 *    service already carry `variant_id`.
 * 3. `add_lead` declared `company_id` and the insert left it out; the
 *    agreement printed the person's name as the customer company.
 * 4. An agreement with open [brackets] was answered as an `error`
 *    (HANDLER_ERROR): three in a row would have quarantined the skill that
 *    sends every agreement. It is a refusal.
 */
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { readDealLines } from '../../../supabase/functions/_shared/deals/deal-lines';

const ROOT = resolve(__dirname, '../../..');
const read = (p: string) => readFileSync(join(ROOT, p), 'utf8');
const core = read('supabase/functions/_shared/execute/core.ts');
const between = (start: string, end: string) => {
  const i = core.indexOf(start);
  expect(i, start).toBeGreaterThan(-1);
  return core.slice(i, core.indexOf(end, i + start.length));
};

const P = '11111111-2222-4333-8444-555555555555';
const V = '66666666-7777-4888-8999-aaaaaaaaaaaa';

describe('1. a quote sent with email: false mails nobody', () => {
  const send = between("if (action === 'send') {\n        const a = args as any;", "if (action === 'request_approval')");
  it('asks the flag before it calls the mail rail', () => {
    const flag = send.indexOf('email === false');
    const rail = send.indexOf("kind: 'quote_email'");
    expect(flag).toBeGreaterThan(-1);
    expect(flag).toBeLessThan(rail);
  });
  it('the skill declares the flag', () => {
    expect(read('src/lib/modules/quotes-module.ts')).toMatch(/email: \{ type: 'boolean', description: 'send only/);
  });
});

describe('2. a deal line keeps the variant that is sold', () => {
  it('reads variant_id with its product', () => {
    const out = readDealLines([{ description: 'Internet', unit_price_cents: 100, recurrence: 'month', product_id: P, variant_id: V.toUpperCase() }]);
    expect('lines' in out && out.lines[0].variant_id).toBe(V);
  });
  it('refuses a variant without a product, and one that is no id', () => {
    expect(readDealLines([{ unit_price_cents: 1, description: 'x', variant_id: V }])).toHaveProperty('error');
    expect(readDealLines([{ unit_price_cents: 1, product_id: P, variant_id: 'gold' }])).toHaveProperty('error');
  });
  it('the row refuses a variant that is not its product\'s, and the quote hands it back to the deal', () => {
    const sql = read('supabase/migrations/20261225090000_affarsraden-bar-sin-variant.sql');
    expect(sql).toMatch(/CREATE TRIGGER a_deal_line_variant_is_its_products\s+BEFORE INSERT OR UPDATE OF line_items ON public\.deals/);
    expect(sql).toMatch(/v\.product_id::text = lower\(COALESCE\(li->>'product_id'/);
    const fn = sql.slice(sql.indexOf('FUNCTION public._quote_lines_for_deal'));
    expect(fn.match(/'variant_id', \w+\.id/g)).toHaveLength(2);
    expect(fn).toMatch(/qv\.product_id = qi\.product_id/);
    expect(fn).toMatch(/v\.product_id = p\.id/);
  });
  it('the deal dialog keeps the variant and offers the product\'s', () => {
    const dialog = read('src/components/admin/deals/DealDialog.tsx');
    expect(dialog).toMatch(/variantId: l\.variant_id \?\? ''/);
    expect(dialog).toMatch(/r\.productId && r\.variantId \? \{ variant_id: r\.variantId \}/);
    expect(dialog).toMatch(/useProductVariants\(product\.id\)/);
  });
});

describe('3. add_lead keeps the company', () => {
  const addLead = between("// add_lead — upsert to handle duplicate emails gracefully", "case 'booking': {");
  it('writes company_id on insert and fills it on an existing contact without one', () => {
    expect(addLead).toMatch(/insert\(\{\s*email, name, source, phone, \.\.\.\(companyId \? \{ company_id: companyId \} : \{\}\)/);
    expect(addLead).toMatch(/if \(companyId && !existing\.company_id\) updates\.company_id = companyId/);
  });
  it('refuses a company that does not exist instead of dropping it', () => {
    expect(addLead).toMatch(/from\('companies'\)\.select\('id'\)\.eq\('id', companyId\)/);
    expect(addLead).toMatch(/code: 'NOT_FOUND'/);
  });
});

describe('4. an unfinished agreement is a refusal, not a broken skill', () => {
  const ready = between('if (readiness && readiness.ready === false) {', '// Checked BEFORE anything is written');
  it('answers status refused with its code and no error', () => {
    expect(ready).toMatch(/status: 'refused',\s*code: 'CONTRACT_NOT_READY',\s*retryable: false/);
    expect(ready).not.toMatch(/\berror:/);
  });
  it('the battery reads a refusal as a no', () => {
    const lib = read('scripts/process-battery/lib.ts');
    const must = lib.slice(lib.indexOf('async mustRefuse('), lib.indexOf('async sql<'));
    expect(must).toMatch(/data\.status === 'refused'/);
  });
});
