/**
 * The deal page follows the contact's pattern
 * (docs/contributing/admin-surfaces.md, "Two panels on a record"; Magnus
 * 2026-12-14: "kör på den som en standard … kör på med affären"): the deal in
 * the middle, an Activity panel for what happens with it (open by default),
 * a side panel for what we know about it and Ask (closed), and the deal's
 * name in the breadcrumb as its menu.
 *
 * Before 2026-12-13: a back button, tags and followers above everything with
 * a red Delete beside them, a right column of cards. 2026-12-13: the details
 * in the side panel, the work in the middle, ··· at the far right.
 */
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const read = (p: string) => readFileSync(join(process.cwd(), p), 'utf-8');
const page = read('src/pages/admin/DealDetailPage.tsx');
const main = page.slice(page.indexOf('<main'), page.indexOf('</main>'));
const block = (from: string, to: string) => page.slice(page.indexOf(from), page.indexOf(to));
const activity = block('const sections: SidePanelSection[]', 'const detailSections');
const details = block('const detailSections: SidePanelSection[]', 'const ask =');
const section = (src: string, id: string) => {
  const start = src.indexOf(`id: '${id}'`);
  const next = src.indexOf("      id: '", start + 1);
  return src.slice(start, next > 0 ? next : undefined);
};

describe('the middle is the deal', () => {
  it('one line under the title — with whom, how much, by when, since when', () => {
    expect(main).toMatch(/<h1[^>]*>\{title\}<\/h1>/);
    expect(main).toMatch(/Created \{day\(deal\.created_at\)\}/);
    expect(main).not.toMatch(/<Badge\b/);
  });

  it('stage, notes, lost reason and quotes are the middle', () => {
    for (const marker of ['aria-label="Stage"', '{deal.notes}', 'lostReasonLabel', '<DealQuotesCard']) {
      expect(main, marker).toContain(marker);
    }
  });

  it('what happens and what we know are not in the middle', () => {
    for (const c of ['<CrmTasksCard', '<ActivityTimeline', '<EntityActivityTimeline', '<EntityTags', '<EntityFollowers', '<DealHistoryTimeline', '<SubjectReports', 'aria-label="Team"']) {
      expect(main, c).not.toContain(c);
    }
  });
});

describe('the Activity panel: what happens', () => {
  it('tasks, log, notes, agents and the change history, in that order, each fitted to the panel', () => {
    const order = ["id: 'tasks'", "id: 'log'", "id: 'notes'", "id: 'agents'", "id: 'history'"].map((m) => activity.indexOf(m));
    expect(order.every((i) => i >= 0)).toBe(true);
    expect([...order].sort((a, b) => a - b)).toEqual(order);
    expect(section(activity, 'tasks')).toContain('<CrmTasksCard dealId={deal.id} bare />');
    expect(section(activity, 'log')).toMatch(/<ActivityTimeline[\s\S]*bare/);
    expect(section(activity, 'notes')).toContain('<EntityActivityTimeline entityType="deal" entityId={deal.id} bare />');
    expect(section(activity, 'agents')).toContain('<AgentWorkList scope={{ dealId: deal.id }}');
    expect(section(activity, 'history')).toContain('<DealHistoryTimeline');
  });

  it('is open by default, the details closed; one at a time below BOTH_FIT', () => {
    expect(page).toContain("useSidePanelState('deal-activity', 'tasks', true)");
    expect(page).toContain("useSidePanelState('deal', 'info')");
    expect(page).toContain('const BOTH_FIT = 1600;');
    expect(page).toContain("onClick={() => togglePanel('activity')}");
    expect(page).toContain("onClick={() => togglePanel('details')}");
  });

  it('the agents it lists are found by an index, not a walk of the journal', () => {
    const sql = read('supabase/migrations/20261214160000_agentens-arbete-pa-en-affar.sql');
    expect(sql).toMatch(/CREATE INDEX IF NOT EXISTS agent_activity_input_deal_id_idx[\s\S]*\(input->>'deal_id'\)/);
  });
});

describe('the side panel: what we know, and Ask', () => {
  it('value and team, contact, tags, followers, reports', () => {
    expect(section(details, 'info')).toMatch(/aria-label="Team"/);
    expect(section(details, 'contact')).toMatch(/hidden: !lead/);
    expect(section(details, 'tags')).toContain('<EntityTags');
    expect(section(details, 'followers')).toContain('<EntityFollowers');
    expect(section(details, 'reports')).toContain('<SubjectReports subjectType="deal"');
  });

  it('Ask hands off to FlowChat through the shared tab — no AI call of its own', () => {
    expect(page).toMatch(/const ask = isWriter \? \(\s*<AskTab/);
    expect(page).toContain('ask={ask}');
    expect(page).not.toMatch(/functions\.invoke\('chat-completion'|functions\/v1\/chat-completion/);
  });
});

describe('the name is the menu', () => {
  const bar = page.slice(page.indexOf('aria-label="Breadcrumb"'), page.indexOf('<main'));
  const menu = bar.slice(bar.indexOf('<RecordTitleMenu'), bar.indexOf('</RecordTitleMenu>'));

  it('the breadcrumb ends in the deal’s name, which opens its actions — delete last, admins only', () => {
    expect(menu).toContain('name={title}');
    expect(menu).toContain('Change history');
    expect(menu).toContain('Copy link');
    expect(menu.indexOf('<DropdownMenuSeparator />')).toBeLessThan(menu.indexOf('Delete deal'));
    expect(menu).toMatch(/\{isAdmin && \(/);
  });

  it('top right: primary · Share · Activity · panel — no ··· any more', () => {
    const right = bar.slice(bar.indexOf('</nav>'));
    const order = ['Open contact', 'Share', "togglePanel('activity')", "togglePanel('details')"].map((m) => right.indexOf(m));
    expect(order.every((i) => i > 0)).toBe(true);
    expect([...order].sort((a, b) => a - b)).toEqual(order);
    expect(page).not.toMatch(/MoreHorizontal|More actions/);
    expect(bar).not.toMatch(/<Trash2/);
  });

  it('a lost deal still asks for its reason before it is lost', () => {
    expect(page).toMatch(/newStage === 'closed_lost' && deal\.stage !== 'closed_lost'[\s\S]*setShowLostDialog\(true\)/);
    expect(page).toMatch(/<LostReasonDialog/);
  });
});
