/**
 * The contract page follows the admin-surface rule
 * (docs/contributing/admin-surfaces.md, 2026-12-13): the agreement in the
 * middle with what is set up on it (appendices, obligations, billing — forms
 * too wide for a 20rem panel), what the page knows ABOUT it (signing
 * activity, versions, linked documents) in a side panel closed until asked
 * for, and the same actions in the same place.
 *
 * Before: a back button, a status badge, four outline buttons and a filled
 * "Send for signature" above seven tabs, so the agreement was one tab of
 * seven and its signing activity another.
 */
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const page = readFileSync(join(process.cwd(), 'src/pages/admin/ContractEditorPage.tsx'), 'utf-8');
const main = page.slice(page.indexOf('<main'), page.indexOf('</main>'));
const bar = page.slice(page.indexOf('aria-label="Breadcrumb"'), page.indexOf('<main'));
const tab = (id: string) => {
  const start = page.indexOf(`id: '${id}'`);
  const next = page.indexOf("      id: '", start + 1);
  return page.slice(start, next > 0 ? next : undefined);
};

describe('the middle is the agreement', () => {
  it('the title is the shared TitleField — heading-sized, and it wraps a long title instead of cutting it off', () => {
    expect(main).toMatch(/<TitleField(?:(?!\/>)[\s\S])*aria-label="(Contract title|Title)"/);
    expect(main).not.toMatch(/<Input\b[^>]*aria-label="(Contract title|Title)"/);
    const field = readFileSync(join(process.cwd(), 'src/components/admin/TitleField.tsx'), 'utf-8');
    expect(field).toMatch(/<textarea/);
    expect(field).toMatch(/text-3xl/);
  });

  it('the title, then ONE line — with whom, where it stands, which version', () => {
    expect(main).toMatch(/aria-label="Contract title"/);
    expect(main).toMatch(/With \{contract\.counterparty_name\}/);
    expect(main).toMatch(/Version \{contract\.version\}/);
    expect(main).not.toMatch(/<Badge\b|<Tabs\b/);
  });

  it('the text, the lock and what is set up on it stay in the middle', () => {
    for (const marker of ['<ContractMarkdownEditor', 'the agreement text is locked', '<ContractAppendicesPanel', '<ContractObligationsPanel', '<ContractBillingPanel']) {
      expect(main, marker).toContain(marker);
    }
  });

  it('the timeline, versions and documents are in the panels, not the middle', () => {
    expect(main).not.toContain('<DocumentsPanel');
    expect(tab('timeline')).toContain('<ContractTimeline');
    expect(tab('versions')).toContain('versions.map');
    expect(tab('documents')).toContain('<DocumentsPanel');
  });
});

/*
 * Two panels, as a contact (Magnus 2026-12-14: "vi kör på den som en standard
 * för andra sidor"). Activity is what happened with the agreement; the
 * details what we keep beside it. The ··· at the far right is gone: the
 * agreement's name in the breadcrumb is its menu.
 */
describe('the two panels', () => {
  const activity = page.slice(page.indexOf('const sections: SidePanelSection[]'), page.indexOf('const detailSections'));
  const details = page.slice(page.indexOf('const detailSections'), page.indexOf('const ask ='));

  it('Activity: the timeline, versions and what agents changed — open by default', () => {
    expect(page).toMatch(/from '@\/components\/admin\/side-panel\/SidePanel'/);
    expect(page).toMatch(/useSidePanelState\('contract-activity', 'timeline', true\)/);
    expect(activity).toMatch(/<ContractTimeline/);
    expect(activity).toMatch(/id: 'versions'/);
    expect(activity).toMatch(/<AgentWorkList scope=\{\{ contractId: contract\.id \}\}/);
  });

  it('details: linked documents, with Ask in the head — closed, on the old key', () => {
    expect(page).toMatch(/useSidePanelState\('contract', 'documents'\)/);
    expect(details).toMatch(/<DocumentsPanel/);
    expect(page).toMatch(/sections=\{detailSections\}\s*ask=\{ask\}/);
    expect(page).not.toMatch(/SidePanelTab|tabs=\{/);
  });

  it('below BOTH_FIT one panel at a time', () => {
    expect(page).toMatch(/const BOTH_FIT = 1600;/);
    expect(page).toMatch(/other\.open && window\.innerWidth < BOTH_FIT\) other\.setOpen\(false\)/);
  });

  it('an agent’s work on an agreement is found by its own index', () => {
    const sql = readFileSync(join(process.cwd(), 'supabase/migrations/20261214230000_agentens-arbete-pa-ett-avtal.sql'), 'utf-8');
    expect(sql).toMatch(/CREATE INDEX IF NOT EXISTS agent_activity_input_contract_id_idx[\s\S]*\(input->>'contract_id'\)/);
    expect(readFileSync(join(process.cwd(), 'src/components/admin/crm/RecordAgentWork.tsx'), 'utf-8')).toMatch(/\['contract_id', scope\.contractId\]/);
  });
});

describe('the actions', () => {
  it('top right: send · Share · Activity · details — and send is not a filled button', () => {
    const order = ['Send for signature', 'Share', "togglePanel('activity')", "togglePanel('details')"].map((m) => bar.indexOf(m));
    expect(order.every((i) => i > 0)).toBe(true);
    expect([...order].sort((a, b) => a - b)).toEqual(order);
    expect(bar).toMatch(/<Button\s+variant="ghost"\s+size="sm"\s+onClick=\{handleSend\}/);
    expect(page).not.toMatch(/MoreHorizontal|More actions/);
  });

  it('every link the old buttons gave is in Share: signing link, signing page, certificate when signed', () => {
    const share = bar.slice(bar.indexOf('<Share'), bar.indexOf("togglePanel('activity')"));
    for (const m of ['Copy link', 'Copy signing link', 'Open signing page', '/certificate']) expect(share, m).toContain(m);
    expect(share).toMatch(/\{isLocked && \([\s\S]*\/certificate/);
  });

  it('the name is the menu; delete is last, after a separator, drafts only', () => {
    const menu = page.slice(page.indexOf('<RecordTitleMenu name={contract.title}'), page.indexOf('</RecordTitleMenu>'));
    expect(menu).toMatch(/showActivity\('timeline'\)/);
    expect(menu).toMatch(/showActivity\('versions'\)/);
    expect(menu.lastIndexOf('<DropdownMenuSeparator />')).toBeLessThan(menu.indexOf('Delete draft'));
    expect(menu).toMatch(/contract\.status === 'draft' && \(/);
  });

  it('Ask hands off to FlowChat through the shared tab — no AI call of its own', () => {
    expect(page.slice(page.indexOf('const ask ='))).toMatch(/isWriter \? \(\s*<AskTab/);
    expect(page).not.toMatch(/functions\.invoke\('chat-completion'|functions\/v1\/chat-completion/);
  });
});
