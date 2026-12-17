import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { pipelineSide } from '@/hooks/useDeals';

/**
 * The pipeline says what the customer has in hand (2026-12-17).
 *
 * A deal with an agreement out for signature still read "Estimate", and its
 * lines could be changed behind the agreement the customer was reading. And
 * the pipeline was one sum of what customers had been offered and what sellers
 * hoped for.
 */
const root = join(__dirname, '../../..');
const read = (p: string) => readFileSync(join(root, p), 'utf8');
const migration = read('supabase/migrations/20261217140000_pipelinen-sager-vad-kunden-fatt.sql');
const core = read('supabase/functions/_shared/execute/core.ts');

describe('an agreement out for signature is what the customer was sent', () => {
  it('one function says where a deal\'s figures come from: a live quote, else that agreement, else the estimate', () => {
    const at = migration.indexOf('CREATE OR REPLACE FUNCTION public.deal_follows_its_quote(');
    const body = migration.slice(at, migration.indexOf('\n$$;', at));
    const quote = body.indexOf("public.deal_takes_quote(p_deal_id, v_quote, 'quoted')");
    const agreement = body.indexOf("c.quote_id IS NULL AND c.status::text = 'pending_signature'");
    const estimate = body.indexOf("SET value_source = 'estimate', value_quote_id = NULL");
    expect(quote).toBeGreaterThan(-1);
    expect(agreement).toBeGreaterThan(quote);
    expect(estimate).toBeGreaterThan(agreement);
    // The agreement's lines become the deal's, with no quote behind them; a signed deal is never taken back.
    expect(body).toMatch(/SET line_items = v_lines, value_source = 'quoted', value_quote_id = NULL\s+WHERE id = p_deal_id AND value_source <> 'signed'/);
  });

  it('asked again when the agreement goes out or stops being out — withdrawn, declined or deleted', () => {
    expect(migration).toMatch(/CREATE TRIGGER contracts_tell_their_deal_what_was_sent\s+AFTER UPDATE OF status ON public\.contracts[\s\S]{0,260}OLD\.status::text = 'pending_signature' OR NEW\.status::text = 'pending_signature'/);
    expect(migration).toMatch(/CREATE TRIGGER contracts_gone_tell_their_deal\s+AFTER DELETE ON public\.contracts/);
    // The signature has its own writer.
    expect(migration).toMatch(/AND NEW\.status::text <> 'active'\)/);
  });

  it('the lock says which document the lines are', () => {
    expect(core).toContain("This deal's lines and term are what the customer was sent to sign");
    expect(read('src/components/admin/deals/DealDialog.tsx')).toContain('are what the customer was sent to sign');
  });
});

describe('the pipeline is counted in two', () => {
  it('an open deal is on one side or the other', () => {
    expect(pipelineSide('quoted')).toBe('quoted');
    expect(pipelineSide('signed')).toBe('quoted');
    expect(pipelineSide('estimate')).toBe('estimate');
    expect(pipelineSide(null)).toBe('estimate');
    expect(pipelineSide(undefined)).toBe('estimate');
  });

  it('the deals page says both, and an agent reads the same split', () => {
    const hook = read('src/hooks/useDeals.ts');
    expect(hook).toMatch(/stats\.totalPipeline \+= value;[\s\S]{0,400}stats\.quotedPipeline \+= value;\s+else stats\.estimatedPipeline \+= value;/);
    expect(read('src/pages/admin/DealsPage.tsx')).toContain('sent to customers ·');
    expect(core).toContain('open_by_source: bySource,');
    expect(read('src/lib/modules/crm-module.ts')).toContain('forecast.open_by_source: quoted | estimate');
  });
});
