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
 *
 * 2026-12-14: the panel is the ACTIVITY (Magnus: "är inte det aktiviteter som
 * skall ligga på den — den är väl default synlig"): tasks, the log, emails,
 * visits. The record itself — where we stand, the deals, the process, the
 * details — is the middle again.
 *
 * 2026-12-14 (afternoon): two panels, as Claude has two toggles — Activity
 * (what happens: tasks, log, agents, emails, visits; open by default) and the
 * side panel (what we know: contact, source, score, consent, Ask; closed).
 * The details left the middle for it. The record's menu moved from ··· at the
 * far right to the record's name in the breadcrumb (RecordTitleMenu).
 */
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const read = (p: string) => readFileSync(join(process.cwd(), p), 'utf-8');
const page = read('src/pages/admin/LeadDetailPage.tsx');
const main = page.slice(page.indexOf('<main'), page.indexOf('</main>'));
const details = page.slice(page.indexOf('const detailSections: SidePanelSection[]'), page.indexOf('const sections: SidePanelSection[]'));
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

  it('the middle is the record: where we stand, the deals, the process — in that order', () => {
    const order = ['Where we stand', 'id="lead-deals"', '<DealSection leadId={lead.id}', 'id="lead-process"', '<LeadProcessFlow']
      .map((m) => main.indexOf(m));
    expect(order.every((i) => i > 0), JSON.stringify(order)).toBe(true);
    expect([...order].sort((a, b) => a - b)).toEqual(order);
    for (const c of ['<LeadPredictiveScoreCard', '<LeadConsentCard', 'points']) expect(main, c).not.toContain(c);
  });

  it('what we know is the side panel: contact, source, score, consent', () => {
    for (const id of ['details', 'source', 'score', 'consent']) expect(details).toContain(`id: '${id}'`);
    expect(details).toMatch(/<LeadPredictiveScoreCard[\s\S]*<LeadConsentCard/);
    expect(details).toContain('{companyPicker}');
  });

  it('the activity is the side panel, not the middle', () => {
    for (const c of ['<CrmTasksCard', '<RecordDiscussPanel', '<LeadCommunicationsCard', '<VisitorTimelineWidget']) {
      expect(main, c).not.toContain(c);
    }
    expect(tab('tasks')).toMatch(/<CrmTasksCard leadId=\{lead\.id\} bare \/>/);
    expect(tab('log')).toMatch(/<RecordDiscussPanel leadId=\{lead\.id\} email=\{lead\.email\} bare \/>/);
    expect(tab('agents')).toContain('<RecordAgentWork leadId={lead.id} />');
    expect(tab('emails')).toContain('<LeadCommunicationsCard');
    expect(tab('visits')).toContain('<VisitorTimelineWidget');
    // Order: what is ahead, what happened; the drill-downs folded.
    const order = ['tasks', 'log', 'agents', 'emails', 'visits'].map((id) => page.indexOf(`id: '${id}'`));
    expect([...order].sort((a, b) => a - b)).toEqual(order);
    expect(tab('emails')).toMatch(/collapsed: true/);
    expect(tab('visits')).toMatch(/collapsed: true/);
  });

  it('the score keeps saying it is counting, not judging', () => {
    expect(details).toMatch(/not an AI judgement/);
  });
});

describe('the panel and the actions', () => {
  it('two panels: Activity open on a wide screen, the side panel closed, one at a time below BOTH_FIT', () => {
    expect(page).toMatch(/from '@\/components\/admin\/side-panel\/SidePanel'/);
    expect(page).toMatch(/useSidePanelState\('contact', 'log', true\)/);
    expect(page).toMatch(/useSidePanelState\('contact-details', 'details'\)/);
    expect(page).toMatch(/sections=\{sections\}/);
    expect(page).toMatch(/sections=\{detailSections\}/);
    expect(page).toMatch(/const BOTH_FIT = 1600/);
    expect(page).toMatch(/if \(!mine\.open && other\.open && window\.innerWidth < BOTH_FIT\) other\.setOpen\(false\)/);
    // Ask is a question about the contact: the side panel's.
    const detailsPanel = page.slice(page.indexOf('label="Contact details"'));
    expect(detailsPanel.slice(0, 400)).toContain('ask={ask}');
    const activityPanel = page.slice(page.indexOf('label="Contact activity"'), page.indexOf('label="Contact details"'));
    expect(activityPanel).not.toContain('ask=');
  });

  it('top right: primary · Share · Activity · side panel — the record menu is the name in the breadcrumb, delete last', () => {
    const bar = page.slice(page.indexOf('aria-label="Breadcrumb"'), page.indexOf('<main'));
    const order = ['<RecordTitleMenu', '>Email<', 'Share', "togglePanel('activity')", "togglePanel('details')"].map((m) => bar.indexOf(m));
    expect(order.every((i) => i > 0), JSON.stringify(order)).toBe(true);
    expect([...order].sort((a, b) => a - b)).toEqual(order);
    const menu = bar.slice(bar.indexOf('<RecordTitleMenu'), bar.indexOf('</RecordTitleMenu>'));
    expect(menu.indexOf('<DropdownMenuSeparator />')).toBeLessThan(menu.indexOf('Delete contact'));
    expect(bar).not.toMatch(/More actions|MoreHorizontal|<Trash2/);
  });

  it('Ask hands off to FlowChat through the shared tab — no AI call of its own', () => {
    expect(page).toMatch(/const ask = isWriter \? \(\s*<AskTab/);
    expect(page).toMatch(/ask=\{ask\}/);
    expect(page).not.toMatch(/functions\.invoke\('chat-completion'|functions\/v1\/chat-completion/);
  });
});
