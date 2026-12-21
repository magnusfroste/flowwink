/**
 * The reading column is one rule for the whole platform (Magnus 2026-12-13):
 * "vi behåller som en global regel … ingen specifik sidjustering för wiki …
 * vi skall tänka plattform — även om vi ser att fler och fler sidor blir
 * innehållssidor".
 *
 * Centred in the space beside the list, as Claude does; a narrower window
 * moves it left with its margins. Every surface that follows the
 * admin-surface rule (it mounts SidePanel) draws its column with
 * ReadingColumn — never its own `mx-auto max-w-…` — so a change of width or
 * position is one edit, and no page drifts from the others.
 *
 * Discovers the surfaces: a new one is held the moment it imports SidePanel.
 */
import { describe, it, expect } from 'vitest';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';

const ROOT = process.cwd();
const walk = (dir: string): string[] =>
  readdirSync(dir).flatMap((name) => {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) return name === '__tests__' ? [] : walk(p);
    return p.endsWith('.tsx') ? [p] : [];
  });

const surfaces = walk(join(ROOT, 'src'))
  // A chat is not a reading surface: it runs edge to edge, and its panel
  // (ChatSidePanel) is the same SidePanel docked at the page's edge.
  // Nor is FlowPilot's cockpit: a dashboard of cards and tabs at the
  // dashboard's width, whose Activity panel (2026-12-14) sits beside it.
  .filter((p) => !p.includes('side-panel/') && !p.endsWith('chat/ChatSidePanel.tsx') && !p.endsWith('admin/CopilotPage.tsx'))
  .map((p) => ({ file: relative(ROOT, p), text: readFileSync(p, 'utf-8') }))
  .filter(({ text }) => /from '@\/components\/admin\/side-panel\/SidePanel'/.test(text));

describe('the reading column is one rule', () => {
  it('finds the surfaces (the wiki, the contact, the company and the reports at least)', () => {
    const files = surfaces.map((s) => s.file);
    for (const f of ['WikiPage.tsx', 'LeadDetailPage.tsx', 'CompanyDetailPage.tsx', 'ReportsPage.tsx']) {
      expect(files.some((x) => x.endsWith(f)), f).toBe(true);
    }
  });

  it('every surface draws its column with ReadingColumn, never its own width', () => {
    const own = /mx-auto[^"'`]*\bmax-w-|\bmax-w-\[(680|720|794)px\]/;
    const offenders = surfaces
      .filter(({ text }) => !/<ReadingColumn\b/.test(text) || own.test(text))
      .map(({ file }) => file);
    expect(offenders, 'use <ReadingColumn width="document|record|full"> from side-panel/ReadingColumn').toEqual([]);
  });

  it('the column is centred, and its widths live in one place', () => {
    const col = readFileSync(join(ROOT, 'src/components/admin/side-panel/ReadingColumn.tsx'), 'utf-8');
    expect(col).toMatch(/'mx-auto w-full min-w-0'/);
    // A classic document is an A4 sheet wide (2026-12-21).
    expect(col).toMatch(/document: 'max-w-\[794px\]'/);
    expect(col).toMatch(/record: 'max-w-3xl'/);
  });
});
