/**
 * A count is right for one (2026-12-26). A hundred admin places printed
 * "{rows.length} rows", which reads "1 rows" the day a list holds one. A
 * count goes through `countOf(n, 'row')` ("1 row", "2 rows").
 *
 * A line that words its own count by hand (`n === 1 ? 'row' : 'rows'`) is
 * fine; the shape this guard reads is the one that cannot be right for one.
 */
import { describe, it, expect } from 'vitest';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { countOf, pluralOf } from '@/lib/count-words';

const root = join(__dirname, '..', '..', '..');
function walk(dir: string): string[] {
  return readdirSync(dir).flatMap((n) => {
    const p = join(dir, n);
    return statSync(p).isDirectory() ? (n === '__tests__' ? [] : walk(p)) : p.endsWith('.tsx') ? [p] : [];
  });
}

const RAW = /\$?\{[a-zA-Z_][\w.?()]*(?:\.length|count|Count|total|_count|Total)\}\s+[a-z]{2,}s\b/;

describe('one and many', () => {
  it('words a count for one and for many', () => {
    expect(countOf(1, 'deal')).toBe('1 deal');
    expect(countOf(3, 'deal')).toBe('3 deals');
    expect(countOf(0, 'category')).toBe('0 categories');
    expect(countOf(1, 'entry')).toBe('1 entry');
    expect(countOf(2, 'person')).toBe('2 people');
    expect(pluralOf('box')).toBe('boxes');
    expect(pluralOf('key')).toBe('keys');
  });

  it('the admin prints no raw "{n} nouns"', () => {
    const hits: string[] = [];
    for (const f of [...walk(join(root, 'src/pages/admin')), ...walk(join(root, 'src/components/admin'))]) {
      readFileSync(f, 'utf8').split('\n').forEach((line, i) => {
        if (RAW.test(line) && !/[=!]== 1\b|> 1\b/.test(line)) hits.push(`${f.slice(root.length + 1)}:${i + 1}`);
      });
    }
    expect(hits).toEqual([]);
  });
});
