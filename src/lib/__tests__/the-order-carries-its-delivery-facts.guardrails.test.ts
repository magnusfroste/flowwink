/**
 * Guardrail: what a product says is known at the order travels with the line.
 *
 * Optic, 2026-12-24: Internet Services declares a hand-over point known at the
 * order, and nobody was asked for it until the delivery; the Order printed a
 * bracket for a person to type over. Now the deal line carries `facts`, the
 * agreement keeps them per agreed line (`contracts.line_facts`), the Order
 * prints them (`{{service.<key>}}`, `{{service.details}}`) and the service is
 * born with them (service_delivery_facts). No line names a product.
 */
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { readDealLines } from '../../../supabase/functions/_shared/deals/deal-lines';

const ROOT = resolve(__dirname, '../../..');
const read = (p: string) => readFileSync(join(ROOT, p), 'utf8');
const MIGRATION = read('supabase/migrations/20261225120000_ordern-bar-leveransuppgifterna.sql');
const fn = (name: string) => {
  const i = MIGRATION.indexOf(`CREATE OR REPLACE FUNCTION public.${name}(`);
  expect(i, name).toBeGreaterThan(-1);
  const end = MIGRATION.slice(i).search(/\n\$(function)?\$;/);
  return MIGRATION.slice(i, i + end);
};

const P = '11111111-2222-4333-8444-555555555555';

describe('a deal line carries what is known at the order', () => {
  it('keeps facts, trimmed, and drops empty ones', () => {
    const r = readDealLines([{ description: 'Access', qty: 1, unit_price_cents: 100, recurrence: 'month', product_id: P, facts: { handover_point: ' ODF 3 ', site: '' } }]);
    expect('lines' in r && r.lines[0].facts).toEqual({ handover_point: 'ODF 3' });
  });
  it('needs the product: the fields are the product\'s', () => {
    const r = readDealLines([{ description: 'Access', qty: 1, unit_price_cents: 100, recurrence: 'month', facts: { a: 'b' } }]);
    expect('error' in r && r.error).toMatch(/product_id/);
  });
  it('the row checks each fact against the product\'s order fields', () => {
    const t = fn('deal_line_facts_are_its_products');
    expect(t).toContain("e->>'known_at' = 'order'");
    expect(t).toContain('_delivery_fact_checked');
    expect(MIGRATION).toContain('BEFORE INSERT OR UPDATE OF line_items ON public.deals');
  });
  it('a quote\'s lines back to the deal keep them', () => {
    expect(fn('_quote_lines_for_deal')).toContain("'facts'");
  });
});

describe('one rule for a value', () => {
  it('the service\'s setter and the order both ask _delivery_fact_checked', () => {
    expect(fn('set_service_delivery_facts')).toContain('_delivery_fact_checked(f, v)');
    expect(fn('_agreed_line_facts')).toContain('_delivery_fact_checked(f, v)');
    // The type rules live in one place.
    expect(fn('set_service_delivery_facts')).not.toContain('::inet');
  });
});

describe('the agreement keeps them and the Order prints them', () => {
  it('the draft computes line_facts before it takes a number, and stores them', () => {
    const c = fn('create_contract_from_template');
    expect(c.indexOf('_agreed_line_facts(')).toBeGreaterThan(-1);
    expect(c.indexOf('_agreed_line_facts(')).toBeLessThan(c.indexOf("next_document_number('contract'"));
    expect(c).toContain("'line_facts', v_line_facts");
    expect(c).toMatch(/line_items, line_facts, contract_number/);
  });
  it('an appendix renders with the same facts', () => {
    expect(fn('_render_appendix_body')).toContain("'line_facts', c.line_facts");
  });
  it('each row is handed its facts and its product\'s order fields', () => {
    const r = fn('_render_contract_tokens');
    expect(r).toContain("'f', COALESCE(v_facts->(l.n::text)");
    expect(r).toContain("'fields'");
  });
  it('a required field still empty prints its label in brackets, so the send is held', () => {
    const e = fn('_expand_contract_lines');
    expect(e).toContain(".details}}");
    expect(e).toContain("'[' || (v_field->>'label') || ']'");
  });
  it('a template may name a field key without it being an unrendered token', () => {
    expect(fn('_contract_template_unrendered_tokens')).toContain('= ANY(public._delivery_field_keys())');
  });
  it('a quote of table rows takes its deal line\'s facts by product', () => {
    expect(fn('_line_facts_carried')).toContain('PARTITION BY lower(e.li->>\'product_id\')');
  });
});

describe('the service is born with them', () => {
  it('a trigger on the new service copies its line\'s facts, its product\'s keys only, never over a value', () => {
    const t = fn('service_takes_its_line_facts');
    expect(t).toContain("l.cadence IN ('month', 'year')");
    expect(t).toContain('v_facts || public.service_delivery_facts.facts');
    expect(MIGRATION).toContain('AFTER INSERT ON public.subscriptions');
  });
});

describe('it is asked for', () => {
  const core = read('supabase/functions/_shared/execute/core.ts');
  it('manage_contract create passes line_facts and answers order_facts', () => {
    expect(core).toContain("'counterparty_address', 'line_facts',");
    expect(core).toContain("supabase.rpc('contract_order_facts'");
    expect(core).toContain('order_facts: factLines');
  });
  it('the deal dialog draws the product\'s order fields', () => {
    const d = read('src/components/admin/deals/DealDialog.tsx');
    expect(d).toContain("f.known_at === 'order'");
    expect(d).toContain('<OrderFacts');
  });
  it('no product is named in the code (comments tell the history)', () => {
    expect(MIGRATION.replace(/--.*$/gm, '')).not.toMatch(/Internet Services|Optic|Fiber/);
  });
});
