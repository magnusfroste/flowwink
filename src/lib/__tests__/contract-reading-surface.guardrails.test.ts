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

  it('signing, versions and documents are tabs of the side panel, not the middle', () => {
    expect(main).not.toContain('<DocumentsPanel');
    expect(tab('signing')).toContain('signatures.map');
    expect(tab('versions')).toContain('versions.map');
    expect(tab('documents')).toContain('<DocumentsPanel');
  });
});

describe('the panel and the actions', () => {
  it('uses the platform panel, closed by default, remembered as the contract surface', () => {
    expect(page).toMatch(/from '@\/components\/admin\/side-panel\/SidePanel'/);
    expect(page).toMatch(/useSidePanelState\('contract', 'signing'\)/);
    expect(page).toMatch(/onClick=\{panel\.toggle\}/);
  });

  it('top right: send · Share · panel · ··· — and send is not a filled button', () => {
    const order = ['Send for signature', 'Share', 'panel.toggle', 'More actions'].map((m) => bar.indexOf(m));
    expect(order.every((i) => i > 0)).toBe(true);
    expect([...order].sort((a, b) => a - b)).toEqual(order);
    expect(bar).toMatch(/<Button variant="ghost" size="sm" onClick=\{handleSend\}/);
  });

  it('every link the old buttons gave is in Share: signing link, signing page, certificate when signed', () => {
    const share = bar.slice(bar.indexOf('Share'), bar.indexOf('panel.toggle'));
    for (const m of ['Copy link', 'Copy signing link', 'Open signing page', '/certificate']) expect(share, m).toContain(m);
    expect(share).toMatch(/\{isLocked && \([\s\S]*\/certificate/);
  });

  it('Ask hands off to FlowChat through the shared tab — no AI call of its own', () => {
    expect(tab('ask')).toMatch(/<AskTab/);
    expect(tab('ask')).toMatch(/hidden: !isWriter/);
    expect(page).not.toMatch(/functions\.invoke\('chat-completion'|functions\/v1\/chat-completion/);
  });
});
