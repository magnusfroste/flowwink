/**
 * FlowTable is the table (Magnus 2026-12-13: "less clutter, but effective").
 * The sheet is the attraction, so the chrome around it stays quiet:
 * - one row for the base and its tables (it was three bars: a header with the
 *   base's badge again, a tinted tab strip, then the toolbar);
 * - the toolbar is small ghost controls — import and export are one menu, no
 *   filled button competes with the table;
 * - a column says its type with a small mark, not "TEXT" in capitals;
 * - a select cell draws no arrow on every row;
 * - deleting the table lives in ··· beside the tables, not in red in the footer;
 * - the table goes edge to edge (the admin padding is escaped), and on a phone
 *   the list of bases is put away behind a switcher.
 */
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const page = readFileSync(join(process.cwd(), 'src/pages/admin/FlowtablePage.tsx'), 'utf-8');
const main = page.slice(page.indexOf('export default function FlowtablePage'), page.indexOf('// ---------- Grid view ----------'));

describe('FlowTable keeps its chrome quiet', () => {
  it('one row for the base and its tables, no second badge', () => {
    expect(main).toContain('aria-label="Base name"');
    expect(main).toContain('<nav aria-label="Tables"');
    expect(main).not.toMatch(/{\/\* Base header \*\/}/);
    expect(main).not.toMatch(/{\/\* Tables tabs \*\/}/);
  });

  it('the toolbar is ghost controls; import and export are one menu', () => {
    const bar = main.slice(main.indexOf('{/* Toolbar */}'), main.indexOf('{/* View */}'));
    expect(bar).toContain('Import / export');
    expect(bar).toContain('Import CSV or TSV…');
    expect(bar).not.toMatch(/variant="outline"/);
    expect(bar).not.toMatch(/<Button\s+size="sm"\s+onClick/);
    expect(bar).toMatch(/overflow-x-auto/);
  });

  it('deleting the table is in ···, not a red link in the footer', () => {
    const footer = main.slice(main.indexOf('{/* Footer'));
    expect(footer.slice(0, 400)).not.toContain('Delete');
    expect(main).toMatch(/Delete table "\{activeTable\.name\}"/);
  });

  it('a column marks its type with an icon, and a select cell draws no arrow per row', () => {
    expect(page).not.toMatch(/text-\[10px\] uppercase opacity-60">\{f\.type\}/);
    expect(page).toMatch(/FIELD_TYPE_ICON\[f\.type\]/);
    expect(page).toMatch(/className=\{`\$\{common\} cursor-pointer appearance-none`\}/);
  });

  it('the table goes edge to edge, and on a phone the bases are a switcher', () => {
    expect(main).toMatch(/className="-m-8 flex h-\[calc\(100vh-/);
    expect(main).toMatch(/hidden md:flex border-r/);
    expect(main).toContain('aria-label="Switch base"');
    expect(main).not.toMatch(/bg-muted\/30 flex flex-col/);
    expect(main).not.toMatch(/shadow-sm/);
  });
});
