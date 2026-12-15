/**
 * Reports are built like a contact and a wiki page (2026-12-15,
 * docs/contributing/admin-surfaces.md): the report in the middle; two panels
 * — Activity holds its versions, Details what it is with Ask in the head —
 * both closed until opened, since a report is read first; the report's name
 * in the breadcrumb is its menu, archive last. Before: one panel with Info,
 * History and Ask as tabs, and a ··· menu beside it.
 */
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const page = readFileSync(join(process.cwd(), 'src/pages/admin/ReportsPage.tsx'), 'utf-8');
const bar = page.slice(page.indexOf('aria-label="Breadcrumb"'), page.indexOf('<main'));

describe('a report has two panels and a name menu', () => {
  it('Activity holds the versions, Details the info — both closed until asked for', () => {
    expect(page).toMatch(/useSidePanelState\('reports', 'info'\)/);
    expect(page).toMatch(/useSidePanelState\('reports-activity', 'history'\)/);
    const activity = page.slice(page.indexOf('const activitySections'), page.indexOf('const sections'));
    expect(activity).toContain('<ReportHistory');
    expect(page.slice(page.indexOf('const sections'), page.indexOf('const ask'))).toContain('<ReportInfo');
    expect(page).toMatch(/const BOTH_FIT = \d+/);
    expect(page.match(/<SidePanel\b/g)).toHaveLength(2);
  });

  it('top right: Share · Activity · Details — the name is the menu, archive last, no ···', () => {
    const order = ['Share', "togglePanel('activity')", "togglePanel('details')"].map((m) => bar.indexOf(m));
    expect(order.every((i) => i > 0)).toBe(true);
    expect([...order].sort((a, b) => a - b)).toEqual(order);
    const menu = bar.slice(bar.indexOf('<RecordTitleMenu'), bar.indexOf('</RecordTitleMenu>'));
    for (const m of ['Copy link', 'Copy as Markdown', 'Edit details', 'Version history', '<ReadingTextSize', 'Create the overview dashboard']) {
      expect(menu, m).toContain(m);
    }
    expect(menu.lastIndexOf('<DropdownMenuSeparator />')).toBeLessThan(menu.indexOf('Archive report'));
    expect(bar).not.toMatch(/More actions|MoreHorizontal/);
  });

  it('an admin with no overview yet can still create it with nothing picked', () => {
    expect(bar).toMatch(/!current && canCreateOverview && \(/);
  });

  it('Ask hands off to FlowChat through the Details panel’s head — no AI call of its own', () => {
    expect(page).toMatch(/const ask = current \? \(\s*<AskTab/);
    expect(page).toMatch(/ask=\{ask\}/);
    expect(page).not.toMatch(/functions\.invoke\('chat-completion'|functions\/v1\/chat-completion/);
  });
});
