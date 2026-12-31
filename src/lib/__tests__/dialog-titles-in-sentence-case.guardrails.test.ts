/**
 * A dialog's title is a sentence (2026-12-29). 121 admin dialogs read
 * "Delete contact?" and 48 read "New Journal Entry" / "Delete Newsletter?".
 * Sentence case everywhere: "New journal entry", "Delete newsletter?".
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

describe('dialog titles are sentences', () => {
  it('no admin dialog title is in Title Case', () => {
    const hits: string[] = [];
    for (const d of ['src/pages/admin', 'src/components/admin']) {
      for (const f of walk(join(root, d))) {
        readFileSync(f, 'utf8').split('\n').forEach((line, i) => {
          const m = line.match(/(?:AlertDialogTitle|DialogTitle|SheetTitle)>([A-Z][a-z]+(?: [A-Z][a-z]+)+\??)</);
          if (m) hits.push(`${f.slice(root.length + 1)}:${i + 1} ${m[1]}`);
        });
      }
    }
    expect(hits).toEqual([]);
  });
});
