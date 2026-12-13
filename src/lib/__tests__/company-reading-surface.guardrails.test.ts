/**
 * The company page follows the admin-surface rule
 * (docs/contributing/admin-surfaces.md): the people, the notes and what we
 * found out in the middle; what the page knows ABOUT the company in a side
 * panel that stays closed until asked for; the same actions in the same place.
 *
 * Before: a fact card beside a contacts table, research under both, the portal
 * access section loose at the bottom, and a filled red Delete button beside
 * Edit and Enrich.
 */
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const read = (p: string) => readFileSync(join(process.cwd(), p), 'utf-8');
const page = read('src/pages/admin/CompanyDetailPage.tsx');
const main = page.slice(page.indexOf('<main'), page.indexOf('</main>'));
const reading = main.slice(main.indexOf('<header>'));
const tab = (id: string) => {
  const start = page.indexOf(`id: '${id}'`);
  const next = page.indexOf("      id: '", start + 1);
  return page.slice(start, next > 0 ? next : undefined);
};

describe('the middle is the company', () => {
  it('one line under the name, and a missing org number is said there', () => {
    expect(reading).toMatch(/<h1[^>]*>\{company\.name\}<\/h1>/);
    expect(reading).toMatch(/Added \{day\(company\.created_at\)\}/);
    expect(reading).toMatch(/!company\.org_number && [\s\S]*No org number/);
  });

  it('contacts, notes and research stay in the middle', () => {
    for (const marker of ['Contacts', 'company.notes', '<SubjectReports subjectType="company"', '<CompanyResearchHistory']) {
      expect(reading, marker).toContain(marker);
    }
  });

  it('details are tabs of the side panel, not the middle', () => {
    for (const c of ['company.website', 'company.vat_number', 'web_summary', '<CompanyContactsSection']) {
      expect(reading, c).not.toContain(c);
    }
    expect(tab('info')).toMatch(/Registered identity[\s\S]*missing/);
    expect(tab('info')).toMatch(/What we read on their site/);
    expect(tab('portal')).toContain('<CompanyContactsSection');
  });

  it('editing takes the middle and the panel steps aside', () => {
    expect(main).toMatch(/isEditing \? \(/);
    expect(main).toMatch(/editForm\.org_number/);
    expect(page).toMatch(/\{!isEditing && \(\s*<SidePanel/);
  });
});

describe('the panel and the actions', () => {
  it('uses the platform panel, closed by default, remembered as the company surface', () => {
    expect(page).toMatch(/useSidePanelState\('company', 'info'\)/);
    expect(page).toMatch(/onClick=\{panel\.toggle\}/);
  });

  it('top right: Edit · Share · panel · ··· — delete last, after a separator', () => {
    const bar = page.slice(page.indexOf('aria-label="Breadcrumb"'), page.indexOf('<main'));
    const order = ['>Edit<', 'Share', 'panel.toggle', 'More actions'].map((m) => bar.indexOf(m));
    expect(order.every((i) => i > 0)).toBe(true);
    expect([...order].sort((a, b) => a - b)).toEqual(order);
    const menu = bar.slice(bar.indexOf('More actions'));
    expect(menu.indexOf('<DropdownMenuSeparator />')).toBeLessThan(menu.indexOf('Delete company'));
    expect(bar).not.toMatch(/variant="destructive"/);
  });

  it('Ask hands off to FlowChat through the shared tab', () => {
    expect(tab('ask')).toMatch(/<AskTab/);
  });
});
