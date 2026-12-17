/**
 * The quote's prices in the agreement, in the agreement's language (optic's
 * order, 2026-12-15). The behaviour is proven in the process battery
 * (sign-to-serve); this keeps the LATEST definitions from losing it.
 */
import { describe, it, expect } from 'vitest';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

const dir = join(process.cwd(), 'supabase/migrations');

/** The body the newest migration gives a function. */
function latest(name: string): string {
  const head = new RegExp(`CREATE OR REPLACE FUNCTION public\\.${name}\\(`);
  const files = readdirSync(dir).filter((f) => f.endsWith('.sql')).sort().reverse();
  for (const f of files) {
    const sql = readFileSync(join(dir, f), 'utf-8');
    const at = sql.search(head);
    if (at === -1) continue;
    const open = sql.indexOf('AS $', at);
    const tag = sql.slice(open + 3, sql.indexOf('$', open + 4) + 1);
    return sql.slice(at, sql.indexOf(tag, open + 3 + tag.length));
  }
  throw new Error(`no migration defines ${name}`);
}

describe('the quote in the agreement', () => {
  const lines = latest('_contract_quote_lines');
  // The table itself has one writer since 2026-12-17: a quote's lines and an agreement's own.
  const table = latest('_price_lines_text');
  const render = latest('_render_contract_tokens');

  it('is written in the template\'s language', () => {
    expect(render).toMatch(/_contract_quote_lines\(v_quote_id, p_ctx->>'language'\)/);
    expect(lines).toContain('public._price_lines_text(v_lines, v_sub, v_tax, v_total, v_q.currency, p_language, false)');
    expect(table).toContain('| Post | Antal | À-pris | Summa exkl. moms |');
    expect(table).toContain('| Item | Quantity | Unit price | Amount excl. VAT |');
  });
  it('reads the cadence and the discount from both stores of lines', () => {
    expect(lines).toMatch(/billing_interval, 'month'/);
    expect(lines).toMatch(/'recurrence' IN \('month', 'year'\)/);
    expect(lines).toMatch(/qi\.discount_pct/);
    expect(lines).toMatch(/li->>'discount_pct'/);
  });
  it('shows a line excl. VAT, as the column says', () => {
    expect(lines).toMatch(/'s', qi\.line_subtotal_cents/);
    expect(lines).not.toMatch(/'s', qi\.line_total_cents/);
  });
  it('leaves out an optional line the customer did not select', () => {
    expect(lines).toMatch(/NOT qi\.is_optional OR qi\.selected_by_customer/);
  });
  it('the renderer kept what was rewritten in place before it', () => {
    expect(render).toContain('public.platform_today()');
    expect(render).not.toMatch(/\bCURRENT_DATE\b/);
    expect(render).toContain('public.format_business_amount(v_value::bigint)');
    expect(render).toContain('public.terms_page_url(');
  });
  it('an unknown price or contact stays a bracket, which stops the send', () => {
    expect(render).toContain('[PRISER ENLIGT ACCEPTERAD OFFERT]');
    expect(render).toContain('[PRICES FROM THE ACCEPTED QUOTE]');
    expect(render).toContain('[KUNDENS KONTAKTPERSON]');
    expect(render).toContain('[CUSTOMER CONTACT PERSON]');
  });
});
