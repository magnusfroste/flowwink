import { describe, it, expect } from 'vitest';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { deriveContractBilling } from '@/lib/recurring-value';

// The customer signed 2 700 kr a month and got a service for 0 kr: the admin's
// dialog carried the fee from quote to agreement, an agent's order did not
// (2026-12-15). The rule is the row's now, so every writer gets it.
const root = join(__dirname, '../../..');
const read = (p: string) => readFileSync(join(root, p), 'utf8');
const migrations = readdirSync(join(root, 'supabase/migrations')).filter((f) => f.endsWith('.sql')).sort();
const latest = (shape: RegExp) => read(`supabase/migrations/${migrations.filter((f) => shape.test(read(`supabase/migrations/${f}`))).pop()}`);

describe('an agreement bills what the quote says', () => {
  it('the row takes the fee on insert, only where nobody stated one', () => {
    const sql = latest(/CREATE TRIGGER contracts_billing_from_quote/);
    // The fee is the quote's, or the agreement's own lines' when it was drafted straight from a deal (2026-12-17).
    expect(sql).toMatch(/BEFORE INSERT ON public\.contracts\s+FOR EACH ROW WHEN \(\(NEW\.quote_id IS NOT NULL OR NEW\.line_items IS NOT NULL\) AND NEW\.billing_amount_cents IS NULL\)/);
    // Starting to bill is a person's decision, and one currency is not another.
    expect(sql).not.toMatch(/NEW\.billing_enabled :=/);
    expect(sql).toMatch(/upper\(COALESCE\(q\.currency, NEW\.currency\)\) = upper\(NEW\.currency\)/);
  });

  it('the price table and the fee read a line\'s cadence the same way', () => {
    const cadence = /CASE WHEN p\.type::text = 'recurring' THEN COALESCE\(p\.billing_interval, 'month'\) ELSE 'one_time' END/;
    const agreed = /WHERE qi\.quote_id = p_quote_id AND \(NOT qi\.is_optional OR qi\.selected_by_customer\)/;
    for (const sql of [latest(/FUNCTION public\._quote_recurring_fee\(/), latest(/FUNCTION public\._contract_quote_lines\(/)]) {
      expect(sql).toMatch(cadence);
      expect(sql).toMatch(agreed);
    }
  });

  it('an agent that drafts from a template keeps the terms it stated', () => {
    const core = read('supabase/functions/_shared/execute/core.ts');
    const branch = core.slice(core.indexOf("supabase.rpc('create_contract_from_template'"), core.indexOf('// Direct create path'));
    expect(branch).toMatch(/for \(const k of CONTRACT_BILLING_FIELDS\)/);
    expect(branch).toMatch(/billing_error/);
  });

  it('the arithmetic the database mirrors', () => {
    const line = (unit_price_cents: number, recurrence: 'month' | 'year' | 'one_time', discount_pct = 0) => ({ qty: 1, unit_price_cents, recurrence, discount_pct });
    expect(deriveContractBilling([line(500_000, 'one_time'), line(300_000, 'month', 10)])).toEqual({ billing_amount_cents: 270_000, billing_interval: 'month' });
    expect(deriveContractBilling([line(100_000, 'month'), line(100_000, 'year')])).toEqual({ billing_amount_cents: 108_333, billing_interval: 'month' });
  });
});
