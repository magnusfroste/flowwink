import { describe, it, expect } from 'vitest';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, resolve } from 'node:path';

/**
 * A deal moves itself (2026-12-16).
 *
 * Found by the owner, walking the sales chain as the seller: the quote was
 * sent, the customer accepted it and signed, and the deal sat where it had
 * been dragged last; the deal page offered four stages on a board of seven; a
 * deal made by hand was born in Proposal with no quote in sight; and the day a
 * contact became a customer was stamped by the admin's browser only.
 *
 * The rule is the row's: what the customer was sent and what the customer
 * signed move the deal, forward and once, and the contact follows the deal —
 * whoever did the step. Nothing in the browser repeats or replaces it.
 */

const root = resolve(__dirname, '../../..');
const read = (path: string) => readFileSync(join(root, path), 'utf-8');
const moves = read('supabase/migrations/20261216200000_affaren-flyttar-sig-sjalv.sql');

function sources(dir: string, out: string[] = []): string[] {
  for (const name of readdirSync(join(root, dir))) {
    const path = `${dir}/${name}`;
    if (statSync(join(root, path)).isDirectory()) {
      if (name !== '__tests__' && name !== 'node_modules') sources(path, out);
    } else if (/\.tsx?$/.test(name) && !/\.test\.tsx?$/.test(name)) {
      out.push(path);
    }
  }
  return out;
}
const src = sources('src');

describe('the facts move the deal, in the database', () => {
  it('a quote sent or accepted and an agreement signed each have their trigger', () => {
    expect(moves).toMatch(/CREATE TRIGGER quotes_tell_their_deal_where_it_stands\s+AFTER UPDATE OF status, deal_id ON public\.quotes/);
    expect(moves).toMatch(/CREATE TRIGGER quotes_tell_their_deal_where_it_stands_on_insert\s+AFTER INSERT ON public\.quotes/);
    expect(moves).toMatch(/CREATE TRIGGER contracts_win_their_deal\s+AFTER UPDATE OF status, quote_id ON public\.contracts/);
    expect(moves).toMatch(/CREATE TRIGGER contracts_win_their_deal_on_insert\s+AFTER INSERT ON public\.contracts/);
  });

  it('a move by a fact is forward only, never out of a closed deal, never to a column taken off the board', () => {
    const forward = moves.slice(moves.indexOf('FUNCTION public.deal_moves_forward'), moves.indexOf('FUNCTION public.deal_takes_quote'));
    expect(forward).toMatch(/v_deal\.stage IN \('closed_won', 'closed_lost'\)/);
    expect(forward).toMatch(/s\.is_active AND NOT s\.is_won AND NOT s\.is_lost/);
    expect(forward).toMatch(/v_now\.sort_order >= v_target\.sort_order/);
  });

  it('the move names `stage`, so the triggers that listen for it hear it', () => {
    // trg_emit_deal_lifecycle and trg_deal_won_to_customer are UPDATE OF stage:
    // a write of stage_id alone would move the card, raise nothing and leave
    // the contact where it was.
    expect(moves).toMatch(/UPDATE public\.deals SET stage = p_to::public\.deal_stage WHERE id = p_deal_id/);
    expect(moves).toMatch(/SET stage = 'closed_won'::public\.deal_stage,/);
  });

  it('what an accepted quote means is read from the one setting quote-sign reads', () => {
    expect(moves).toMatch(/s\.value ->> 'accept_behavior' FROM public\.site_settings s WHERE s\.key = 'quotes'/);
    expect(read('supabase/functions/quote-sign/index.ts')).toMatch(/\.eq\('key', 'quotes'\)/);
  });

  it('the history keeps why, and only the mover\'s own write carries it', () => {
    expect(moves).toMatch(/ADD COLUMN IF NOT EXISTS reason text/);
    const sets = moves.match(/set_config\('app\.deal_move_reason', [^)]*\)/g) ?? [];
    // Every reason that is set is cleared again in the same function.
    expect(sets.filter((c) => /''/.test(c) && !/COALESCE/.test(c)).length).toBe(sets.filter((c) => /COALESCE/.test(c)).length);
    expect(sets.length).toBeGreaterThanOrEqual(4);
  });

  it('nothing is moved in hindsight: the migration moves no stage of an existing deal', () => {
    const backfill = moves.slice(moves.indexOf('DO $backfill$'), moves.indexOf('END $backfill$'));
    expect(backfill).not.toMatch(/SET[^;]*\bstage\b\s*=/);
    expect(backfill).not.toMatch(/deal_moves_forward|deal_is_won_by/);
  });
});

describe('the contact follows the deal, whoever moved it', () => {
  it('the row makes the contact an opportunity, and a customer with its day when the deal is won', () => {
    expect(moves).toMatch(/CREATE TRIGGER deals_make_their_contact_an_opportunity\s+AFTER INSERT ON public\.deals/);
    // The baseline's handle_deal_won, with the stamp the browser used to write.
    expect(moves).toMatch(/FUNCTION public\.handle_deal_won\(\)[\s\S]*?SET status = 'customer',\s+converted_at = COALESCE\(converted_at, now\(\)\)/);
  });

  it('no browser code sets a contact\'s status because of a deal', () => {
    // Discovered, not listed: any file that both writes a deal and writes
    // leads.status is the browser remembering the row's rule.
    const offenders = src.filter((path) => {
      const text = read(path);
      return /from\('deals'\)\s*\.(insert|update)/.test(text.replace(/\s+/g, ' ').replace(/\) \./g, ').'))
        && (/updateLeadStatus\(/.test(text) || /from\('leads'\)\s*\.update\(\{[^}]*status/.test(text.replace(/\s+/g, ' ')));
    });
    expect(offenders).toEqual([]);
  });
});

describe('every stage picker reads the board', () => {
  it('no select offers deal stages from a list of its own', () => {
    // The shape that bit: <SelectItem value="proposal">Proposal</SelectItem>.
    const hardcoded = src.filter((path) => /\.tsx$/.test(path)
      && /<SelectItem value="(prospecting|qualified|proposal|negotiation|closed_won|closed_lost)"/.test(read(path)));
    expect(hardcoded).toEqual([]);
  });

  it('the deal page and the list read the same options', () => {
    expect(read('src/pages/admin/DealDetailPage.tsx')).toMatch(/useDealStageOptions\(\)/);
    expect(read('src/pages/admin/DealsPage.tsx')).toMatch(/useDealStageOptions\(\)/);
  });

  it('a deal made by hand starts in the board\'s first column, not in Proposal', () => {
    const hook = read('src/hooks/useDeals.ts');
    expect(hook).not.toMatch(/stage: deal\.stage \|\| 'proposal'/);
    expect(hook).toMatch(/from\('pipeline_stages'\)[\s\S]{0,260}order\('sort_order', \{ ascending: true \}\)/);
  });
});

describe('the admin shows a move at once, and says why', () => {
  it('sending a quote and changing an agreement refresh the deal views', () => {
    expect(read('src/hooks/useQuoteWorkflow.ts')).toMatch(/refreshDealViews\(qc\)/);
    expect(read('src/hooks/useQuotes.ts')).toMatch(/refreshDealViews\(queryClient\)/);
    expect(read('src/hooks/useContracts.ts')).toMatch(/refreshDealViews\(qc\)/);
  });

  it('the deal page tells a move by a fact from a move by hand', () => {
    expect(read('src/pages/admin/DealDetailPage.tsx')).toMatch(/data-testid="deal-moved-because"/);
    expect(read('src/components/admin/deals/DealHistoryTimeline.tsx')).toMatch(/e\.reason/);
  });
});
