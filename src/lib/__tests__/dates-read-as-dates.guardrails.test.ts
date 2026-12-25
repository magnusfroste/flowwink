/**
 * A date reads as a date (2026-12-25). Fourteen admin places printed a stored
 * date as the database keeps it — "Due 2026-12-31", "starts 2027-01-15" —
 * beside screens that write "31 dec. 2026". A date-only value goes through
 * `formatDate` (usePlatformFormat: the site's locale, never shifted a day).
 * The books keep ISO dates on purpose (a verification's date is printed the
 * way it is filed), set in `font-mono`; those stay.
 */
import { describe, it, expect } from 'vitest';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';

const root = join(__dirname, '..', '..', '..');
function walk(dir: string): string[] {
  return readdirSync(dir).flatMap((n) => {
    const p = join(dir, n);
    return statSync(p).isDirectory() ? (n === '__tests__' ? [] : walk(p)) : p.endsWith('.tsx') ? [p] : [];
  });
}

// `{row.issue_date}` or `${row.due_date}` printed as it is stored.
const RAW = /(?<![=\w])(?:\{|\$\{)[a-zA-Z_.?]+\.(?:\w+_date|\w+_on|date)\}/g;
// Counts, not dates; and a block's own text, typed by its author.
const NOT_A_DATE = /no_date|step\.date/;

describe('a date reads as a date', () => {
  it('the admin prints no stored date raw, except the books’ own ISO column', () => {
    const raw: string[] = [];
    for (const f of [...walk(join(root, 'src/pages/admin')), ...walk(join(root, 'src/components/admin'))]) {
      readFileSync(f, 'utf8').split('\n').forEach((line, i) => {
        for (const m of line.matchAll(RAW)) {
          // A date joined to a time to make an instant is data, not text.
          const joinedToTime = line.slice((m.index ?? 0) + m[0].length).startsWith('T');
          if (NOT_A_DATE.test(m[0]) || /font-mono/.test(line) || joinedToTime) continue;
          raw.push(`${f.slice(root.length + 1)}:${i + 1} ${m[0]}`);
        }
      });
    }
    expect(raw).toEqual([]);
  });
});
