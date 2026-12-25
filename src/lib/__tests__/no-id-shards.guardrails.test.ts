/**
 * A person, a product or a record is named, never shown as the first eight
 * characters of its id (2026-12-25). "sale 3fa8b2c1" on a restaurant table,
 * "by 9c1e0d42…" in the manufacturing feed, an order as "a1b2c3d4" beside a
 * page that calls it "#a1b2c3d4". Name it, number it (`orderNumber`), or say
 * what it is in words. Audit trails (`font-mono` id columns), React keys and
 * aria labels are not text a person reads as a name and stay.
 *
 * Ratchet: the count may only shrink. Most of what is left is a fallback
 * behind a name (`name ?? id.slice`) for a row whose name could not be read.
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

const SHARD = /\b(?:id|\w+_id)\??\.slice\(0,\s?\d+\)/;
const BASELINE = 27;

describe('no id shards', () => {
  it('the admin names things instead of printing the start of an id', () => {
    const hits: string[] = [];
    for (const f of [...walk(join(root, 'src/pages/admin')), ...walk(join(root, 'src/components/admin'))]) {
      readFileSync(f, 'utf8').split('\n').forEach((line, i) => {
        if (!SHARD.test(line) || /key=|aria-label|font-mono/.test(line)) return;
        hits.push(`${f.slice(root.length + 1)}:${i + 1}`);
      });
    }
    expect(hits.length, hits.join('\n')).toBeLessThanOrEqual(BASELINE);
  });

  it('the surfaces fixed on 2026-12-25 stay named', () => {
    const read = (p: string) => readFileSync(join(root, p), 'utf8');
    expect(read('src/components/admin/pos/TablesTab.tsx')).not.toMatch(/current_sale_id\.slice/);
    expect(read('src/components/admin/manufacturing/MoActivityFeed.tsx')).not.toMatch(/user_id\.slice|uid\.slice/);
    expect(read('src/pages/admin/ShippingPage.tsx')).toMatch(/orderNumber\(s\.order_id\)/);
    expect(read('src/pages/admin/ReturnsPage.tsx')).toMatch(/orderNumber\(r\.order_id\)/);
  });
});
