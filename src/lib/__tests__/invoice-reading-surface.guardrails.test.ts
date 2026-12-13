/**
 * An invoice is a page (/admin/invoices/:id), on the admin-surface rule
 * (docs/contributing/admin-surfaces.md, 2026-12-13): the invoice in the
 * middle under ONE line, credit notes and the e-invoice in a side panel that
 * stays closed until asked for, the next step top right.
 *
 * Before: a sheet over the list with eleven buttons in a row at its foot —
 * Save, PDF, Send, Link, Record Payment, Credit Note, the status steps and a
 * red Delete side by side. The nightly staff path clicks the invoice by name
 * (Description, Price, Save changes, Send, Record Payment), so those stay.
 */
import { describe, it, expect } from 'vitest';
import { readFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';

const read = (p: string) => readFileSync(join(process.cwd(), p), 'utf-8');
const page = read('src/pages/admin/InvoiceDetailPage.tsx');
const main = page.slice(page.indexOf('<main'), page.indexOf('</main>'));
const bar = page.slice(page.indexOf('aria-label="Breadcrumb"'), page.indexOf('<main'));
const tab = (id: string) => {
  const start = page.indexOf(`id: '${id}'`);
  const next = page.indexOf("      id: '", start + 1);
  return page.slice(start, next > 0 ? next : undefined);
};

describe('an invoice is a page', () => {
  it('has its own route, and the old deep link lands on it', () => {
    const app = read('src/App.tsx');
    expect(app).toContain('{ path: "/admin/invoices/:id", element: <InvoiceDetailPage /> }');
    const list = read('src/pages/admin/InvoicesPage.tsx');
    expect(list).toMatch(/searchParams\.get\('invoice'\)/);
    expect(list).toMatch(/<Navigate to=\{`\/admin\/invoices\/\$\{deepLinked\}`\} replace \/>/);
    expect(list).toMatch(/navigate\(`\/admin\/invoices\/\$\{inv\.id\}`\)/);
    expect(existsSync(join(process.cwd(), 'src/components/admin/invoices/InvoiceDetailSheet.tsx'))).toBe(false);
  });

  it('the links into it name the page', () => {
    expect(read('src/lib/entity-link.ts')).toContain('`/admin/invoices/${entityId}`');
    expect(read('src/lib/agent-work.ts')).toContain('`/admin/invoices/${id}`');
  });
});

describe('the middle is the invoice', () => {
  it('its number, then one line: to whom, where it stands, due, total', () => {
    expect(main).toMatch(/<h1[^>]*>\{invoice\.invoice_number\}<\/h1>/);
    expect(main).toMatch(/To \{customerName\}[\s\S]*STATUS_WORDS[\s\S]*Due \{formatDate[\s\S]*invoice\.total_cents/);
    expect(main).not.toMatch(/<Badge\b/);
    expect(main).toMatch(/<ReadingColumn width="record"/);
  });

  it('what the staff path writes stays here, by the same names', () => {
    for (const marker of ['placeholder="Description"', 'placeholder={`Price (${homeCurrency()})`}', 'Save Changes', 'id="inv-notes"', 'id="inv-buyer-ref"', 'id="inv-due"']) {
      expect(main, marker).toContain(marker);
    }
  });

  it('credit notes and the e-invoice are tabs of the panel, not the middle', () => {
    expect(main).not.toContain('<EinvoicePanel');
    expect(tab('einvoice')).toContain('<EinvoicePanel invoice={invoice} />');
    expect(tab('credit')).toContain('creditNotes.map');
  });
});

describe('the top bar', () => {
  it('next step · Share · panel · ··· — Send on a draft, Record Payment once it is out', () => {
    const order = ['Send', 'Record Payment', 'Share', 'panel.toggle', 'More actions'].map((m) => bar.indexOf(m));
    expect(order.every((i) => i > 0)).toBe(true);
    expect([...order].sort((a, b) => a - b)).toEqual(order);
    expect(bar).toMatch(/invoice\.status === 'draft' && !isCreditNote \?/);
    expect(bar).toMatch(/useSidePanelState|panel\.toggle/);
    expect(page).toMatch(/useSidePanelState\('invoice', 'credit'\)/);
  });

  it('sending reads the invoice again, so Record Payment is offered next', () => {
    expect(page).toMatch(/toast\.success\('Invoice sent'\);[\s\S]{0,200}invalidateQueries\(\{ queryKey: \['invoice', invoice\.id\] \}\)/);
  });

  it('delete is last in ···, after a separator, drafts only', () => {
    const menu = bar.slice(bar.indexOf('More actions'));
    expect(menu.indexOf('<DropdownMenuSeparator />')).toBeLessThan(menu.indexOf('Delete draft'));
    expect(menu).toMatch(/invoice\.status === 'draft' && \(/);
    expect(bar).not.toMatch(/<Trash2/);
  });

  it('Ask hands off to FlowChat — no AI call of its own', () => {
    expect(tab('ask')).toMatch(/<AskTab/);
    expect(tab('ask')).toMatch(/hidden: !isWriter/);
    expect(page).not.toMatch(/chat-completion/);
  });
});
