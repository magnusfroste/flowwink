/**
 * The contact page follows the admin-surface rule
 * (docs/contributing/admin-surfaces.md, Magnus 2026-12-12): the work in the
 * middle, what the page knows ABOUT the contact in a side panel that stays
 * closed until asked for, and the same actions in the same place.
 *
 * Before: a two-column grid of twelve cards — the process flow, a status card
 * with score, three buttons and a red trash can next to Email, contact info,
 * source, predictive score and consent beside the work, the email and visitor
 * drill-downs under it.
 *
 * 2026-12-13: the panel is SECTIONS, not tabs (Claude's activity panel:
 * every part named and shown at once, each folded by a click). Tasks and deals
 * moved from the middle into it; the middle is the story — where we stand and
 * the conversation.
 */
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const read = (p: string) => readFileSync(join(process.cwd(), p), 'utf-8');
const page = read('src/pages/admin/LeadDetailPage.tsx');
const main = page.slice(page.indexOf('<main'), page.indexOf('</main>'));
const tab = (id: string) => {
  const start = page.indexOf(`id: '${id}'`);
  const next = page.indexOf("      id: '", start + 1);
  return page.slice(start, next > 0 ? next : undefined);
};

describe('the middle is the work', () => {
  it('one line under the name — company, how to reach them, since when', () => {
    expect(main).toMatch(/<h1[^>]*>\{displayName\}<\/h1>/);
    expect(main).toMatch(/Added \{day\(lead\.created_at\)\}/);
  });

  it('where we stand and the conversation are the middle', () => {
    for (const marker of ['Where we stand', '<RecordDiscussPanel']) {
      expect(main, marker).toContain(marker);
    }
  });

  it('the working parts and the details are sections of the side panel, not cards in the middle', () => {
    for (const c of ['<CrmTasksCard', '<DealSection', '<LeadPredictiveScoreCard', '<LeadConsentCard', '<LeadCommunicationsCard', '<VisitorTimelineWidget', '<LeadProcessFlow', 'points']) {
      expect(main, c).not.toContain(c);
    }
    expect(tab('tasks')).toMatch(/<CrmTasksCard leadId=\{lead\.id\} bare \/>/);
    expect(tab('deals')).toMatch(/id="lead-deals"[\s\S]*<DealSection leadId=\{lead\.id\} variant="panel" \/>/);
    expect(tab('details')).toMatch(/<LeadPredictiveScoreCard[\s\S]*<LeadConsentCard/);
    expect(tab('process')).toContain('<LeadProcessFlow');
    expect(tab('emails')).toContain('<LeadCommunicationsCard');
    expect(tab('visits')).toContain('<VisitorTimelineWidget');
    // Order: the work first, then what the page knows; drill-downs folded.
    const order = ['tasks', 'deals', 'process', 'details', 'emails', 'visits'].map((id) => page.indexOf(`id: '${id}'`));
    expect([...order].sort((a, b) => a - b)).toEqual(order);
    expect(tab('emails')).toMatch(/collapsed: true/);
    expect(tab('visits')).toMatch(/collapsed: true/);
  });

  it('the score keeps saying it is counting, not judging', () => {
    expect(tab('details')).toMatch(/not an AI judgement/);
  });
});

describe('the panel and the actions', () => {
  it('uses the platform panel as sections, open on a wide screen, remembered as the contact surface', () => {
    expect(page).toMatch(/from '@\/components\/admin\/side-panel\/SidePanel'/);
    expect(page).toMatch(/useSidePanelState\('contact', 'details', true\)/);
    expect(page).toMatch(/sections=\{sections\}/);
    expect(page).toMatch(/onClick=\{panel\.toggle\}/);
  });

  it('top right: primary · Share · panel · ··· — delete last, after a separator, never beside Email', () => {
    const bar = page.slice(page.indexOf('aria-label="Breadcrumb"'), page.indexOf('<main'));
    const order = ['>Email<', 'Share', 'panel.toggle', 'More actions'].map((m) => bar.indexOf(m));
    expect(order.every((i) => i > 0)).toBe(true);
    expect([...order].sort((a, b) => a - b)).toEqual(order);
    const menu = bar.slice(bar.indexOf('More actions'));
    expect(menu.indexOf('<DropdownMenuSeparator />')).toBeLessThan(menu.indexOf('Delete contact'));
    expect(bar).not.toMatch(/<Trash2/);
  });

  it('Ask hands off to FlowChat through the shared tab — no AI call of its own', () => {
    expect(page).toMatch(/const ask = isWriter \? \(\s*<AskTab/);
    expect(page).toMatch(/ask=\{ask\}/);
    expect(page).not.toMatch(/functions\.invoke\('chat-completion'|functions\/v1\/chat-completion/);
  });
});
