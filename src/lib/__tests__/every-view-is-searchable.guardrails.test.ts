import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { ACCOUNTING_VIEWS, HR_VIEWS, SEARCHABLE_VIEWS } from '../page-views';

/**
 * Accounting (23 views) and HR (15) draw their tabs from src/lib/page-views.ts,
 * and ⌘K offers every entry. Read from the pages, not from a list here: a view
 * a page shows is a view the search finds.
 */
const hr = readFileSync('src/pages/admin/HRPage.tsx', 'utf8');
const acc = readFileSync('src/pages/admin/AccountingPage.tsx', 'utf8');
const search = readFileSync('src/components/admin/AdminSearchCommand.tsx', 'utf8');

describe('every view is searchable', () => {
  it('every HR tab the page draws content for is a listed view, and the other way round', () => {
    const contents = [...hr.matchAll(/<TabsContent value="([a-z_]+)"/g)].map((m) => m[1]).sort();
    expect(contents).toEqual(HR_VIEWS.map((v) => v.id).sort());
  });
  it('the pages read the shared lists, not their own copies', () => {
    expect(hr).toContain('HR_VIEWS.map(');
    expect(hr).not.toMatch(/<TabsTrigger value="[a-z_]+">/);
    expect(acc).toContain('const PRIMARY = ACCOUNTING_PRIMARY;');
    expect(acc).toContain('const MORE = ACCOUNTING_MORE;');
    expect(acc).not.toMatch(/\{ id: '[a-z_]+', label: '/);
  });
  it('every accounting view the page renders is listed', () => {
    const block = acc.slice(acc.indexOf('const views: Record<TabId, ReactNode> = {'));
    const keys = [...block.slice(0, block.indexOf('};')).matchAll(/^\s+([a-z_]+): </gm)].map((m) => m[1]).sort();
    expect(keys).toEqual(ACCOUNTING_VIEWS.map((v) => v.id).sort());
  });
  it('the search offers each view once, with its address and module', () => {
    expect(SEARCHABLE_VIEWS).toHaveLength(ACCOUNTING_VIEWS.length + HR_VIEWS.length);
    expect(new Set(SEARCHABLE_VIEWS.map((v) => v.href)).size).toBe(SEARCHABLE_VIEWS.length);
    expect(SEARCHABLE_VIEWS.find((v) => v.keywords.includes('momsdeklaration'))?.href).toBe('/admin/accounting?tab=momsdekl');
    expect(search).toContain('SEARCHABLE_VIEWS.filter(');
    expect(search).toMatch(/canAccess\(v\.moduleId\)/);
  });
});
