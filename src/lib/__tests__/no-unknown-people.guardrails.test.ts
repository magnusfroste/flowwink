/**
 * Nobody is "Unknown" (2026-12-29). An order without a name read "Unknown"
 * above the customer's own e-mail; a user without a name was "Unknown" in the
 * user list; a deleted product was "Unknown" in the stock list. A person or a
 * thing is called by what we know (the e-mail), or by what happened to it
 * ("A removed product", "A former user", "No customer given").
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

describe('nobody is "Unknown"', () => {
  it('the admin and the portal never fall back to "Unknown"', () => {
    const hits: string[] = [];
    for (const d of ['src/pages/admin', 'src/components/admin', 'src/pages/account', 'src/components/account']) {
      for (const f of walk(join(root, d))) {
        readFileSync(f, 'utf8').split('\n').forEach((line, i) => {
          if (/(\|\||\?\?) 'Unknown'/.test(line)) hits.push(`${f.slice(root.length + 1)}:${i + 1}`);
        });
      }
    }
    expect(hits).toEqual([]);
  });
});
