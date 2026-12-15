/**
 * A document is a page, on the admin-surface rule
 * (docs/contributing/admin-surfaces.md, 2026-12-13): /admin/documents/:id,
 * what the document holds in the middle under its title and ONE line, its
 * versions, share links and signature requests as tabs of the side panel.
 *
 * Before: a sheet over the list with three cards (versions with the extracted
 * text inside, share links, signatures) and no address to send a colleague.
 */
import { describe, it, expect } from 'vitest';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

const read = (p: string) => readFileSync(join(process.cwd(), p), 'utf-8');
const page = read('src/pages/admin/DocumentDetailPage.tsx');
const parts = read('src/components/admin/documents/DocumentParts.tsx');
const main = page.slice(page.indexOf('<main'), page.indexOf('</main>'));
const bar = page.slice(page.indexOf('aria-label="Breadcrumb"'), page.indexOf('<main'));

describe('a document has an address', () => {
  it('/admin/documents/:id is a route, and a row of the list opens it', () => {
    expect(read('src/App.tsx')).toMatch(/path: "\/admin\/documents\/:id", element: <DocumentDetailPage \/>/);
    expect(read('src/pages/admin/DocumentsPage.tsx')).toMatch(/navigate\(`\/admin\/documents\/\$\{doc\.id\}`\)/);
    expect(existsSync(join(process.cwd(), 'src/components/admin/documents/DocumentDetailSheet.tsx'))).toBe(false);
  });
});

describe('the middle is the document', () => {
  it('title, ONE line, then what the document holds', () => {
    expect(main).toMatch(/<h1[^>]*>\{doc\.title\}<\/h1>/);
    expect(main).toMatch(/Version \{version\}/);
    expect(main).toContain('<DocumentContent doc={doc} />');
    for (const c of ['<DocumentVersions', '<DocumentShares', '<DocumentSignatures']) expect(main, c).not.toContain(c);
  });

  it('two panels, as a contact: Activity holds versions and signatures, Details the share links — every feature of the sheet kept', () => {
    expect(page).toMatch(/useSidePanelState\('document', 'shares'\)/);
    expect(page).toMatch(/useSidePanelState\('document-activity', 'versions'\)/);
    expect(page).toMatch(/const BOTH_FIT = \d+/);
    const activity = page.slice(page.indexOf('const activitySections'), page.indexOf('const sections'));
    const details = page.slice(page.indexOf('const sections'), page.indexOf('const ask'));
    for (const [id, c] of [['versions', 'DocumentVersions'], ['signatures', 'DocumentSignatures']]) {
      expect(activity).toMatch(new RegExp(`id: '${id}'[^\\n]*<${c} doc=\\{doc\\} />`));
    }
    expect(details).toMatch(/id: 'shares'[^\n]*<DocumentShares doc=\{doc\} \/>/);
    for (const feature of ['useReplaceDocumentFile', 'useRestoreDocumentVersion', 'useCreateDocumentShareLink', 'useRevokeDocumentShareLink', 'useCreateDocumentSignatureRequest', 'useCancelDocumentSignatureRequest']) {
      expect(parts, feature).toContain(feature);
    }
    expect(parts).not.toMatch(/<Card\b/);
  });
});

describe('the actions', () => {
  it('top right: Open file · Share · Activity · Details — the name is the menu, delete last, after a separator, behind a confirmation', () => {
    const order = ['Open file', 'Share', "togglePanel('activity')", "togglePanel('details')"].map((m) => bar.indexOf(m));
    expect(order.every((i) => i > 0)).toBe(true);
    expect([...order].sort((a, b) => a - b)).toEqual(order);
    const menu = bar.slice(bar.indexOf('<RecordTitleMenu'), bar.indexOf('</RecordTitleMenu>'));
    expect(menu.lastIndexOf('<DropdownMenuSeparator />')).toBeLessThan(menu.indexOf('Delete document'));
    expect(menu.indexOf('Delete document')).toBeGreaterThan(menu.indexOf('<ReadingTextSize'));
    expect(page).toMatch(/<AlertDialog open=\{confirmDelete\}/);
    expect(bar).not.toMatch(/More actions|MoreHorizontal/);
    expect(bar).not.toMatch(/<Button(?![^>]*variant=)[^>]*>/);
  });

  it('Ask hands off to FlowChat through the Details panel — no AI call of its own', () => {
    expect(page).toMatch(/const ask = isWriter[^\n]*\?[\s\S]{0,40}<AskTab/);
    expect(page).toMatch(/ask=\{ask\}/);
    expect(page).not.toMatch(/functions\.invoke\('chat-completion'|functions\/v1\/chat-completion/);
  });
});
