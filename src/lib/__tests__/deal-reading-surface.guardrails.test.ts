/**
 * The deal page follows the admin-surface rule
 * (docs/contributing/admin-surfaces.md, Magnus 2026-12-12): the work in the
 * middle, what the page knows ABOUT the deal in a side panel that stays closed
 * until asked for, and the same actions in the same place.
 *
 * Before: a back button, a header, tags and followers above everything with a
 * red Delete beside them, a stage card full of badges, and a right column of
 * cards (deal information, reports, the linked contact) beside the work.
 */
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const read = (p: string) => readFileSync(join(process.cwd(), p), 'utf-8');
const page = read('src/pages/admin/DealDetailPage.tsx');
const main = page.slice(page.indexOf('<main'), page.indexOf('</main>'));
const tab = (id: string) => {
  const start = page.indexOf(`id: '${id}'`);
  const next = page.indexOf("      id: '", start + 1);
  return page.slice(start, next > 0 ? next : undefined);
};

describe('the middle is the work', () => {
  it('one line under the title — with whom, how much, by when, since when', () => {
    expect(main).toMatch(/<h1[^>]*>\{title\}<\/h1>/);
    expect(main).toMatch(/Created \{day\(deal\.created_at\)\}/);
    expect(main).not.toMatch(/<Badge\b/);
  });

  it('stage, lost reason, quotes, tasks and activity stay in the middle', () => {
    for (const marker of ['aria-label="Stage"', 'lostReasonLabel', '<DealQuotesCard', '<CrmTasksCard', '<ActivityTimeline', '<EntityActivityTimeline']) {
      expect(main, marker).toContain(marker);
    }
  });

  it('details are not in the middle — they are tabs of the side panel', () => {
    for (const c of ['<EntityTags', '<EntityFollowers', '<DealHistoryTimeline', '<SubjectReports', 'aria-label="Team"']) {
      expect(main, c).not.toContain(c);
    }
    expect(tab('info')).toMatch(/aria-label="Team"[\s\S]*<EntityTags[\s\S]*<EntityFollowers/);
    expect(tab('history')).toContain('<DealHistoryTimeline');
    expect(tab('reports')).toContain('<SubjectReports subjectType="deal"');
  });
});

describe('the panel and the actions', () => {
  it('uses the platform panel, closed by default, remembered as the deal surface', () => {
    expect(page).toMatch(/from '@\/components\/admin\/side-panel\/SidePanel'/);
    expect(page).toMatch(/useSidePanelState\('deal', 'info'\)/);
    expect(page).toMatch(/onClick=\{panel\.toggle\}/);
  });

  it('top right: primary · Share · panel · ··· — delete last, after a separator, admins only', () => {
    const bar = page.slice(page.indexOf('aria-label="Breadcrumb"'), page.indexOf('<main'));
    const order = ['Open contact', 'Share', 'panel.toggle', 'More actions'].map((m) => bar.indexOf(m));
    expect(order.every((i) => i > 0)).toBe(true);
    expect([...order].sort((a, b) => a - b)).toEqual(order);
    const menu = bar.slice(bar.indexOf('More actions'));
    expect(menu.indexOf('<DropdownMenuSeparator />')).toBeLessThan(menu.indexOf('Delete deal'));
    expect(menu).toMatch(/\{isAdmin && \(/);
    expect(bar).not.toMatch(/<Trash2/);
  });

  it('a lost deal still asks for its reason before it is lost', () => {
    expect(page).toMatch(/newStage === 'closed_lost' && deal\.stage !== 'closed_lost'[\s\S]*setShowLostDialog\(true\)/);
    expect(page).toMatch(/<LostReasonDialog/);
  });

  it('Ask hands off to FlowChat through the shared tab — no AI call of its own', () => {
    expect(tab('ask')).toMatch(/<AskTab/);
    expect(tab('ask')).toMatch(/hidden: !isWriter/);
    expect(page).not.toMatch(/functions\.invoke\('chat-completion'|functions\/v1\/chat-completion/);
  });
});
