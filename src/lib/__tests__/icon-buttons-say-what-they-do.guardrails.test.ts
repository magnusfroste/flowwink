/**
 * An icon button says what it does (2026-12-25): 221 admin buttons were an
 * icon alone — a bin, a pencil, an X — with no word a screen reader could read
 * and no tooltip for a person unsure what the X does. Each now carries
 * `aria-label` + `title`. Ratchet: the admin's icon-only buttons without
 * either may only get fewer.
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

/** The open tags of <Button …> — braces counted, so `() =>` inside a prop is not the tag's end. */
function buttonOpenTags(s: string): string[] {
  const out: string[] = [];
  const re = /<Button\b/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(s))) {
    let i = m.index + 7, depth = 0, quote: string | null = null;
    for (; i < s.length; i++) {
      const ch = s[i];
      if (quote) { if (ch === quote) quote = null; continue; }
      if (ch === '"' || ((ch === "'" || ch === '`') && depth > 0)) { quote = ch; continue; }
      if (ch === '{') depth++;
      else if (ch === '}') depth--;
      else if (ch === '>' && depth === 0) break;
    }
    out.push(s.slice(m.index, i + 1));
  }
  return out;
}

const UNLABELLED_BASELINE = 8;

describe('icon buttons say what they do', () => {
  it('the admin has no more unlabelled icon buttons than before', () => {
    let n = 0;
    for (const f of [...walk(join(root, 'src/pages/admin')), ...walk(join(root, 'src/components/admin'))]) {
      for (const tag of buttonOpenTags(readFileSync(f, 'utf8'))) {
        if (/size=["']icon["']/.test(tag) && !/aria-label|title=|asChild/.test(tag)) n++;
      }
    }
    expect(n).toBeLessThanOrEqual(UNLABELLED_BASELINE);
  });
});
