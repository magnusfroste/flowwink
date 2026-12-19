/**
 * The contact board holds a business's every contact (Magnus on Optic,
 * 2026-12-19: "how does it look when we get many lost and many contacts?").
 * Until then the board read the contacts in one request (PostgREST stops at
 * 1000 rows without a word), drew every card of a column on one page with no
 * height, and a folded stage (Lost) was a 140 px column still holding every
 * card.
 */
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { readAllRows } from '@/lib/read-all-rows';

const read = (p: string) => readFileSync(join(process.cwd(), p), 'utf-8');
const board = read('src/components/admin/leads/LeadKanban.tsx');

describe('the contact board scales', () => {
  it('reads every contact, page by page', async () => {
    const all = Array.from({ length: 2345 }, (_, i) => i);
    const calls: Array<[number, number]> = [];
    const rows = await readAllRows(async (from, to) => {
      calls.push([from, to]);
      return { data: all.slice(from, to + 1), error: null };
    });
    expect(rows).toHaveLength(2345);
    expect(calls).toEqual([[0, 999], [1000, 1999], [2000, 2999]]);
    expect(read('src/hooks/useLeads.ts')).toMatch(/readAllRows\([\s\S]*\.range\(from, to\)/);
  });

  it('a folded stage is a strip with its count, opened by a click and still a drop target', () => {
    expect(board).toMatch(/if \(stage\.fold && !unfolded\)[\s\S]*ref=\{setNodeRef\}[\s\S]*leads\.length/);
    expect(board).not.toContain("max-w-[140px] min-w-[140px]");
  });

  it('a column has a height and draws its cards a page at a time', () => {
    expect(board).toContain('max-h-[calc(100vh-14rem)]');
    expect(board).toContain('leads.slice(0, shown)');
    expect(board).toMatch(/Show \{Math\.min\(COLUMN_PAGE/);
  });
});
