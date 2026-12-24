/**
 * The admin fits a phone (2026-12-24): on a 390 px screen the page header's
 * actions ran off the right edge (the primary "New …" button among them) and
 * a row of tabs was cut off. Measured in a browser across ~60 admin pages;
 * these pin the two shared pieces that fixed most of them.
 */
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const root = join(__dirname, '..', '..', '..');
const read = (p: string) => readFileSync(join(root, p), 'utf8');

describe('the admin fits a phone', () => {
  it("the page header's actions wrap below sm, nested groups too", () => {
    const h = read('src/components/admin/AdminPageHeader.tsx');
    expect(h).toMatch(/flex flex-wrap items-center gap-2 sm:shrink-0 sm:flex-nowrap \[&>div\]:flex-wrap/);
  });

  it('a row of tabs scrolls sideways instead of running off the screen', () => {
    const t = read('src/components/ui/tabs.tsx');
    const list = t.match(/"inline-flex h-10[^"]*"/)?.[0] ?? '';
    for (const c of ['max-w-full', 'overflow-x-auto', 'justify-start', 'sm:justify-center', 'scrollbar-none']) expect(list).toContain(c);
    expect(read('src/index.css')).toMatch(/\.scrollbar-none/);
  });
});
