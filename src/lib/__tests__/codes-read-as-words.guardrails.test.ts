/**
 * A stored code is shown in words (2026-12-24): a status, stage, priority,
 * severity or kind printed bare showed "in_progress" and "pending_approval".
 * Discovered: any admin surface that prints one as `>{x.status}<` fails —
 * wrap it in codeInWords() or a label table of the page's own.
 */
import { describe, it, expect } from 'vitest';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { codeInWords } from '@/lib/code-in-words';

const root = join(__dirname, '..', '..', '..');
function walk(dir: string): string[] {
  return readdirSync(dir).flatMap((n) => {
    const p = join(dir, n);
    return statSync(p).isDirectory() ? (n === '__tests__' ? [] : walk(p)) : p.endsWith('.tsx') ? [p] : [];
  });
}

describe('codes read as words', () => {
  it('turns a code into words', () => {
    expect(codeInWords('in_progress')).toBe('In progress');
    expect(codeInWords('pending-approval')).toBe('Pending approval');
    expect(codeInWords('high')).toBe('High');
    expect(codeInWords(null)).toBe('');
    expect(codeInWords(3)).toBe('3');
  });

  it('no admin surface prints a bare status, stage, priority, severity or kind', () => {
    const offenders = [...walk(join(root, 'src/pages/admin')), ...walk(join(root, 'src/components/admin'))]
      .filter((f) => />\{[a-zA-Z_?.]+\.(status|state|stage|kind|priority|severity)\}</.test(readFileSync(f, 'utf8')))
      .map((f) => relative(root, f));
    expect(offenders).toEqual([]);
  });
});
