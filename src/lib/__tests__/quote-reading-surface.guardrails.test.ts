/**
 * A quote is a page (/admin/quotes/:id), on the admin-surface rule
 * (docs/contributing/admin-surfaces.md, 2026-12-13): the middle is what the
 * customer reads, under ONE line; the next step top right.
 *
 * 2026-12-14, the contact's pattern ("Two panels on a record"): an Activity
 * panel, open by default — the timeline (sent, opened, accepted …), the
 * revisions, what the agents changed — and the side panel, closed —
 * prepayment and internal notes, files, Ask. The quote's number in the
 * breadcrumb is its menu; the ··· at the far right is gone.
 *
 * Before: a sheet over the list with a status badge in its title and up to
 * nine buttons in a row at its foot, a red trash can among them. The nightly
 * staff path writes #quote-title, #quote-intro, a line and #quote-terms, then
 * presses Save changes and Send to Customer — those stay, by those names.
 */
import { describe, it, expect } from 'vitest';
import { readFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';

const read = (p: string) => readFileSync(join(process.cwd(), p), 'utf-8');
const page = read('src/pages/admin/QuoteDetailPage.tsx');
const main = page.slice(page.indexOf('<main'), page.indexOf('</main>'));
const bar = page.slice(page.indexOf('aria-label="Breadcrumb"'), page.indexOf('<main'));
const tab = (id: string) => {
  const start = page.indexOf(`id: '${id}'`);
  const next = page.indexOf("      id: '", start + 1);
  return page.slice(start, next > 0 ? next : undefined);
};

describe('a quote is a page', () => {
  it('has its own route, and the old deep link lands on it', () => {
    expect(read('src/App.tsx')).toContain('{ path: "/admin/quotes/:id", element: <QuoteDetailPage /> }');
    const list = read('src/pages/admin/QuotesPage.tsx');
    expect(list).toMatch(/<Navigate to=\{`\/admin\/quotes\/\$\{deepLinked\}`\} replace \/>/);
    expect(list).toMatch(/navigate\(`\/admin\/quotes\/\$\{q\.id\}`\)/);
    expect(existsSync(join(process.cwd(), 'src/components/admin/quotes/QuoteDetailSheet.tsx'))).toBe(false);
  });

  it('the links into it name the page', () => {
    expect(read('src/lib/entity-link.ts')).toContain('`/admin/quotes/${entityId}`');
    expect(read('src/lib/agent-work.ts')).toContain('`/admin/quotes/${id}`');
    expect(read('src/components/admin/deals/DealTrailCard.tsx')).toContain('`/admin/quotes/${q.id}`');
  });
});

describe('the middle is what the customer reads', () => {
  it('the title is the heading, then one line: number, to whom, status, valid until, total', () => {
    expect(main).toMatch(/<TitleField\s+id="quote-title"/);
    expect(main).toMatch(/quote\.quote_number[\s\S]*To \{customerName\}[\s\S]*STATUS_WORDS[\s\S]*Valid until[\s\S]*totals\.total_cents/);
    expect(main).not.toMatch(/<Badge\b/);
    // A document the customer reads: an A4 sheet wide (2026-12-21).
    expect(main).toMatch(/<ReadingColumn width="document"/);
  });

  it('what the staff path writes stays in the middle, by the same names', () => {
    for (const marker of ['id="quote-intro"', 'placeholder="Description"', 'className="basis-full"', 'id="quote-terms"', 'Save Changes']) {
      expect(main, marker).toContain(marker);
    }
  });

  it('prepayment and internal notes are in the panel — the notes still say who reads them', () => {
    expect(main).not.toContain('id="quote-notes"');
    expect(tab('details')).toContain('id="quote-notes"');
    expect(tab('details')).toContain('Not shown to the customer.');
    expect(tab('details')).toContain('Prepayment %');
    // One "Save changes" on the page: the staff path presses it by name.
    expect(tab('details')).not.toMatch(/Save Changes/);
    expect(tab('attachments')).toContain('<QuoteAttachmentsPanel');
    expect(tab('revisions')).toContain('<QuoteRevisionsPanel');
  });
});

describe('the Activity panel: what happened', () => {
  const activity = page.slice(page.indexOf('const sections: SidePanelSection[]'), page.indexOf('const detailSections'));

  it('the timeline, the revisions and the agents, in that order', () => {
    const order = ["id: 'timeline'", "id: 'revisions'", "id: 'agents'"].map((m) => activity.indexOf(m));
    expect(order.every((i) => i >= 0)).toBe(true);
    expect([...order].sort((a, b) => a - b)).toEqual(order);
    expect(activity).toContain('<QuoteTimeline quote={quote} />');
    expect(activity).toContain('<AgentWorkList scope={{ quoteId: quote.id }}');
  });

  it('is open by default, the details closed under their old key; one at a time below BOTH_FIT', () => {
    expect(page).toContain("useSidePanelState('quote-activity', 'timeline', true)");
    expect(page).toContain("useSidePanelState('quote', 'details')");
    expect(page).toContain('const BOTH_FIT = 1600;');
  });

  it('the agents it lists are found by an index', () => {
    expect(read('supabase/migrations/20261214210000_agentens-arbete-pa-en-offert.sql'))
      .toMatch(/CREATE INDEX IF NOT EXISTS agent_activity_input_quote_id_idx[\s\S]*\(input->>'quote_id'\)/);
  });
});

describe('the top bar', () => {
  const menu = bar.slice(bar.indexOf('<RecordTitleMenu'), bar.indexOf('</RecordTitleMenu>'));

  it('next step · Share · Activity · panel — no ··· any more', () => {
    const right = bar.slice(bar.indexOf('</nav>'));
    const order = ['{primary}', 'Share', "togglePanel('activity')", "togglePanel('details')"].map((m) => right.indexOf(m));
    expect(order.every((i) => i > 0)).toBe(true);
    expect([...order].sort((a, b) => a - b)).toEqual(order);
    expect(page).not.toMatch(/MoreHorizontal|More actions/);
  });

  it('the next step follows the quote: send, remind, then the follow-through', () => {
    const primary = page.slice(page.indexOf('const primary ='), page.indexOf('const togglePanel'));
    expect(primary).toMatch(/quote\.status === 'draft'[\s\S]*Send to Customer[\s\S]*Send Reminder[\s\S]*contractFirst[\s\S]*Draft contract[\s\S]*Create Invoice/);
  });

  it('the number is the menu: approval and the status steps, delete last after a separator', () => {
    expect(menu).toContain('name={quote.quote_number}');
    expect(menu).toContain('Request approval');
    expect(menu).toContain('actions.map');
    expect(menu.lastIndexOf('<DropdownMenuSeparator />')).toBeLessThan(menu.indexOf('Delete quote'));
    expect(bar).not.toMatch(/<Trash2/);
  });

  it('Ask hands off to FlowChat — no AI call of its own', () => {
    expect(page).toMatch(/const ask = isWriter \? \(\s*<AskTab/);
    expect(page).toContain('ask={ask}');
    expect(page).not.toMatch(/chat-completion/);
  });
});
