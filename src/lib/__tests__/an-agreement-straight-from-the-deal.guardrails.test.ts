import { describe, it, expect } from 'vitest';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

/**
 * An agreement straight from the deal (2026-12-17).
 *
 * Prices, the recurring fee, the services and the first invoice's one-off fees
 * reached an agreement only through a quote. A business whose customer signs
 * an order had to quote first, and the customer answered twice.
 */
const root = join(__dirname, '../../..');
const read = (p: string) => readFileSync(join(root, p), 'utf8');
const FILE = '20261217130000_avtalet-direkt-fran-affaren.sql';
const migration = read(`supabase/migrations/${FILE}`);
const core = read('supabase/functions/_shared/execute/core.ts');

/** The body of one function as this migration writes it. */
const fn = (name: string) => {
  const at = migration.indexOf(`CREATE OR REPLACE FUNCTION public.${name}(`);
  expect(at, name).toBeGreaterThan(-1);
  const end = migration.indexOf('\n$$;', at);
  return migration.slice(at, end);
};

describe('the agreement knows its deal and carries what was offered', () => {
  it('two facts on the row: the deal, and a copy of its lines', () => {
    expect(migration).toMatch(/ADD COLUMN IF NOT EXISTS deal_id uuid REFERENCES public\.deals\(id\) ON DELETE SET NULL/);
    expect(migration).toMatch(/ADD COLUMN IF NOT EXISTS line_items jsonb;/);
  });

  it('the row takes them itself, whoever writes it — and before the fee is read from them', () => {
    expect(migration).toMatch(/CREATE TRIGGER a_contract_takes_its_deal\s+BEFORE INSERT OR UPDATE OF quote_id ON public\.contracts/);
    // BEFORE triggers run in name order: the copy is there when the fee is taken.
    expect('a_contract_takes_its_deal' < 'contracts_billing_from_quote').toBe(true);
    expect(migration).toMatch(/CREATE TRIGGER contracts_billing_from_quote[\s\S]{0,160}NEW\.quote_id IS NOT NULL OR NEW\.line_items IS NOT NULL/);
    // A copy only where there is no quote: a quote's lines are read from the quote.
    expect(fn('contract_takes_its_deal')).toMatch(/TG_OP = 'INSERT' AND NEW\.quote_id IS NULL AND NEW\.deal_id IS NOT NULL AND NEW\.line_items IS NULL/);
  });

  it('what was already true is written down before any trigger listens for it', () => {
    const backfill = migration.indexOf('UPDATE public.contracts c SET deal_id = q.deal_id');
    expect(backfill).toBeGreaterThan(-1);
    expect(backfill).toBeLessThan(migration.indexOf('CREATE TRIGGER contracts_win_their_deal'));
  });
});

describe('one reader says what an agreement\'s agreed lines are', () => {
  it('the quote\'s, else its own', () => {
    const agreed = fn('_contract_agreed_lines');
    expect(agreed).toMatch(/_quote_agreed_lines\(c\.quote_id\)[\s\S]*c\.quote_id IS NOT NULL[\s\S]*_lines_agreed\(c\.line_items\)[\s\S]*c\.quote_id IS NULL/);
  });

  it('the services and the first invoice ask it, not the quote', () => {
    expect(fn('create_subscription_from_contract')).toContain('public._contract_service_lines(c.id)');
    expect(fn('create_subscription_from_contract')).not.toContain('_quote_service_lines');
    expect(fn('_contract_invoice_lines')).toContain('public._contract_agreed_lines(c.id)');
    expect(fn('_contract_invoice_lines')).not.toContain('_quote_agreed_lines');
  });

  it('and so does every later migration: a reader of an agreement\'s lines never goes to the quote alone', () => {
    const later = readdirSync(join(root, 'supabase/migrations')).filter((f) => f.endsWith('.sql') && f > FILE);
    const offenders = later.filter((f) => /FROM public\._quote_service_lines\(|LATERAL public\._quote_service_lines\(/.test(read(`supabase/migrations/${f}`)));
    expect(offenders, 'read public._contract_service_lines(contract id): an agreement drafted straight from a deal has no quote').toEqual([]);
  });

  it('the price table has one writer, for a quote\'s lines and for the agreement\'s own', () => {
    expect(fn('_contract_quote_lines')).toContain('public._price_lines_text(v_lines, v_sub, v_tax, v_total, v_q.currency, p_language, false)');
    expect(fn('_contract_own_lines_text')).toMatch(/public\._price_lines_text\([\s\S]*NULL, NULL, NULL, p_currency, p_language, true\)/);
    // No VAT sum is invented for lines that carry no VAT rate.
    expect(fn('_price_lines_text')).toContain('cardinality(v_cadences) = 1 AND NOT p_own');
    expect(fn('_render_contract_tokens')).toContain("public._contract_own_lines_text(p_ctx->'lines', v_currency, p_ctx->>'language')");
    expect(fn('_render_appendix_body')).toContain("'lines', c.line_items");
  });
});

describe('the deal follows its agreement', () => {
  it('sent for signature moves it forward; signed wins it with what was signed', () => {
    expect(migration).toMatch(/CREATE TRIGGER contracts_sent_move_their_deal\s+AFTER UPDATE OF status ON public\.contracts[\s\S]{0,200}NEW\.status::text = 'pending_signature' AND OLD\.status IS DISTINCT FROM NEW\.status/);
    expect(fn('contract_sent_moves_its_deal')).toContain("public.deal_moves_forward(v_deal, 'negotiation'");
    const wins = fn('contract_wins_its_deal');
    expect(wins).toContain('COALESCE(NEW.deal_id, (SELECT q.deal_id FROM public.quotes q WHERE q.id = NEW.quote_id))');
    expect(wins).toMatch(/SET line_items = NEW\.line_items, value_source = 'signed', value_quote_id = NULL/);
  });

  it('the chain lists every agreement of the deal, on it or on a quote of it', () => {
    const trail = fn('deal_trail');
    expect(trail).not.toMatch(/JOIN public\.quotes q ON q\.id = c\.quote_id/);
    expect(trail.match(/public\._deal_contract_ids\(p_deal_id\)/g)?.length).toBe(5);
    expect(trail).toContain("'has_lines', v_deal.has_lines");
  });

  it('the notice to the business opens the agreement\'s own deal', () => {
    expect(read('supabase/functions/contract-sign/index.ts')).toMatch(/dealId = \(contract as \{ deal_id\?: string \| null \}\)\.deal_id \?\? null;\s+if \(!dealId && contract\.quote_id\)/);
  });
});

describe('every way in', () => {
  it('an agent passes deal_id, and a deal that says nothing is refused in words', () => {
    expect(core).toContain("'quote_id', 'deal_id', 'company_id', 'org_number', 'counterparty_address', 'line_facts', 'billing_interval', 'billing_interval_count']");
    expect(core).toContain("[...CONTRACT_BILLING_FIELDS, 'quote_id', 'deal_id']");
    expect(core).toMatch(/This deal has no lines: there is nothing for the agreement to price, bill or deliver\.',\s+code: 'INVALID_INPUT'/);
    expect(read('src/lib/modules/contracts-module.ts')).toMatch(/deal_id: \{ type: 'string', description: 'On create: UUID of the deal this agreement is drafted straight from/);
  });

  it('a person presses Draft agreement on the deal, and the dialog hands the deal over', () => {
    const card = read('src/components/admin/deals/DealTrailCard.tsx');
    expect(card).toMatch(/trail\?\.next\.step === 'create_quote' && trail\.next\.has_lines === true && !trail\.next\.after/);
    expect(card).toContain("prefill={{ ...agreementStart, deal_id: dealId }}");
    const dialog = read('src/components/admin/contracts/NewContractDialog.tsx');
    expect(dialog).toContain('deal_id: prefill?.deal_id || undefined,');
    expect(dialog).toContain('p_company_id: prefill?.company_id || undefined,');
  });

  it('a signed deal\'s lines are not edited behind the agreement', () => {
    expect(core).toContain("This deal's lines and term are what the customer signed");
  });
});
