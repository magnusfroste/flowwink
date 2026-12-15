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

  it('details are sections of the side panel, not the middle', () => {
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
    expect(page.match(/\{!isEditing && \(\s*<SidePanel/g)).toHaveLength(2);
  });
});

describe('two panels and a name menu, as a contact', () => {
  const bar = page.slice(page.indexOf('aria-label="Breadcrumb"'), page.indexOf('<main'));

  it('Activity is open by default and tells what happens; the side panel is what we know, closed', () => {
    expect(page).toMatch(/useSidePanelState\('company-activity', 'timeline', true\)/);
    expect(page).toMatch(/useSidePanelState\('company', 'info'\)/);
    const activity = page.slice(page.indexOf('const activitySections'), page.indexOf('const sections'));
    expect(activity).toContain('<CompanyTimeline company={company} />');
    expect(activity).toMatch(/<AgentWorkList scope=\{\{ companyId: company\.id \}\}/);
    expect(page).toMatch(/const BOTH_FIT = \d+/);
  });

  it('the timeline tells what the company holds moving, each module only when it is on', () => {
    const c = read('src/components/admin/companies/CompanyTimeline.tsx');
    for (const m of ["moduleShown('quotes'", "moduleShown('invoicing'", "moduleShown('contracts'"]) expect(c, m).toContain(m);
    expect(c).toMatch(/\.eq\('company_id', companyId\)/);
  });

  it('an agent’s work on the company is found by its company_id, with an index of its own', () => {
    const sql = read('supabase/migrations/20261215010000_agentens-arbete-pa-ett-foretag.sql');
    expect(sql).toMatch(/CREATE INDEX IF NOT EXISTS agent_activity_input_company_id_idx[\s\S]*\(input->>'company_id'\)/);
    expect(read('src/components/admin/crm/RecordAgentWork.tsx')).toMatch(/\['company_id', scope\.companyId\]/);
  });

  it('top right: Edit · Share · Activity · Details — the name is the menu, delete last after a separator', () => {
    const order = ['>Edit<', 'Share', "togglePanel('activity')", "togglePanel('details')"].map((m) => bar.indexOf(m));
    expect(order.every((i) => i > 0)).toBe(true);
    expect([...order].sort((a, b) => a - b)).toEqual(order);
    const menu = bar.slice(bar.indexOf('<RecordTitleMenu'), bar.indexOf('</RecordTitleMenu>'));
    for (const m of ['Copy link', 'Add contact', 'Enrich', 'Portal access']) expect(menu, m).toContain(m);
    expect(menu.lastIndexOf('<DropdownMenuSeparator />')).toBeLessThan(menu.indexOf('Delete company'));
    expect(bar).not.toMatch(/More actions|MoreHorizontal|variant="destructive"/);
    expect(page).toMatch(/<AlertDialog open=\{confirmDelete\}/);
  });

  it('Ask hands off to FlowChat through the side panel’s head', () => {
    expect(page).toMatch(/const ask = isWriter \? \(\s*<AskTab/);
    expect(page).toMatch(/ask=\{ask\}/);
  });
});
