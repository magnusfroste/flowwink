/**
 * The machine's names stay with the machine (2026-12-22): a record's uuid and
 * a payment provider's references are folded under "Technical details", for
 * admins only; a paused skill is told to the admin in words; the role matrix
 * names modules, not their keys; "needs attention" lists what the reader can
 * act on.
 *
 * Discovered: every admin page or component that prints a record id as text in
 * monospace (`font-mono">{x.id}`) or a `stripe_*` value fails here.
 */
import { describe, it, expect } from 'vitest';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';

const root = join(__dirname, '..', '..', '..');
const read = (p: string) => readFileSync(join(root, p), 'utf8');
function walk(dir: string): string[] {
  return readdirSync(dir).flatMap((n) => {
    const p = join(dir, n);
    return statSync(p).isDirectory() ? (n === '__tests__' ? [] : walk(p)) : p.endsWith('.tsx') ? [p] : [];
  });
}
// A pack's id IS its readable key (the locale pack the admin picks), not a uuid.
const READABLE_IDS = new Set(['src/pages/admin/LocalePacksPage.tsx']);
const files = [...walk(join(root, 'src/pages/admin')), ...walk(join(root, 'src/components/admin'))];

describe('technical details are the admin\'s', () => {
  it('no admin surface prints a record id or a Stripe reference in the open', () => {
    const offenders = files
      .filter((f) => !f.endsWith('TechnicalDetails.tsx') && !READABLE_IDS.has(relative(root, f)))
      .filter((f) => {
        const s = readFileSync(f, 'utf8');
        return /font-mono[^"]*">\{[a-zA-Z_?.]+\.id\}/.test(s) || /\{[a-zA-Z_?.]+\.stripe_[a-z_]+\}/.test(s);
      })
      .map((f) => relative(root, f));
    expect(offenders).toEqual([]);
  });

  it('the fold is shown to admins only', () => {
    const c = read('src/components/admin/side-panel/TechnicalDetails.tsx');
    expect(c).toMatch(/if \(!isAdmin \|\| shown\.length === 0\) return null/);
  });

  it('a paused skill is told to the admin, in words', () => {
    const a = read('src/components/admin/skills/SelfHealingAlert.tsx');
    expect(a).toMatch(/!isAdmin \|\| disabledSkills\.length === 0/);
    expect(a).not.toMatch(/Self-Healing Alert/);
    expect(a).toMatch(/skillInWords\(s\.name\)/);
  });

  it('the role matrix names a module, not its key', () => {
    expect(read('src/pages/admin/RolePermissionsPage.tsx')).not.toMatch(/>\{mod\.id\}</);
  });

  it('needs attention lists only what the reader can act on', () => {
    const d = read('src/pages/admin/AdminDashboard.tsx');
    expect(d).toMatch(/canAccess\('pages'\) && \{/);
    expect(d).toMatch(/canAccess\('leads'\) && \{/);
    expect(d).toMatch(/canAccess\('liveSupport'\) && \{/);
  });

  it('a reference names what it points at, never its id (useEntityNames)', () => {
    const offenders = files
      .filter((f) => /\b(related_entity_id|entity_id|post_id)\.slice\(/.test(readFileSync(f, 'utf8')))
      .map((f) => relative(root, f));
    expect(offenders).toEqual([]);
  });
});
