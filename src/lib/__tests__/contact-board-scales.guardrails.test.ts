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

  // 2026-12-20: the case and deal boards had the same half-done fold — a
  // 160 px column of every closed case, and a folded deal stage that hid its
  // drop target so a deal could not be dropped on Won or Lost at all. One
  // set of parts for every board now.
  const boards: Array<[string, string, string]> = [
    ['contacts', 'src/components/admin/leads/LeadKanban.tsx', 'leads'],
    ['cases', 'src/components/admin/tickets/TicketsKanban.tsx', 'tickets'],
    ['deals', 'src/components/admin/DealKanban.tsx', 'deals'],
  ];

  for (const [what, file, list] of boards) {
    const src = read(file);
    it(`${what}: a folded stage is a strip with its count, still a drop target`, () => {
      expect(src).toMatch(new RegExp(`if \\(stage\\.fold && !unfolded\\)[\\s\\S]*<FoldedStage[^>]*count=\\{${list}\\.length\\}[^>]*dropRef=\\{setNodeRef\\}`));
      expect(src).not.toMatch(/(min|max)-w-\[140px\]|w-\[160px\]/);
      expect(src).not.toContain('startCollapsed');
    });

    it(`${what}: a column has a height and draws its cards a page at a time`, () => {
      expect(src).toContain('COLUMN_HEIGHT');
      expect(src).toContain(`${list}.slice(0, shown)`);
      expect(src).toMatch(new RegExp(`<ShowMore total=\\{${list}\\.length\\}`));
    });
  }

  it('the case and deal lists are read page by page too', () => {
    expect(read('src/hooks/useTickets.ts')).toMatch(/readAllRows\([\s\S]*\.range\(from, to\)/);
    expect(read('src/hooks/useDeals.ts')).toMatch(/readAllRows\([\s\S]*\.range\(from, to\)/);
  });

  it('every board remembers an opened stage under its own name', () => {
    const parts = read('src/hooks/useBoardColumn.ts');
    expect(parts).toContain('`${board}:unfolded:${stageId}`');
    expect(read('src/components/admin/leads/LeadKanban.tsx')).toContain("useUnfolded('lead-board'");
  });
});
