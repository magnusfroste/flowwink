/**
 * Ask in the site's own dialog (2026-12-25). The admin asked "are you sure?"
 * with the browser's `confirm()` — a grey system box headed "localhost says",
 * with OK / Cancel for every question — and twenty buttons deleted a saved
 * record with no question at all. `confirmAction` (lib/confirm-action)
 * is the one way to ask; its button says what will happen.
 */
import { describe, it, expect } from 'vitest';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { confirmOptionsFrom } from '@/lib/confirm-action';

const root = join(__dirname, '..', '..', '..');
function walk(dir: string): string[] {
  return readdirSync(dir).flatMap((n) => {
    const p = join(dir, n);
    return statSync(p).isDirectory() ? (n === '__tests__' ? [] : walk(p)) : /\.tsx?$/.test(p) ? [p] : [];
  });
}

describe('ask in the site’s own dialog', () => {
  it('the admin never asks with the browser’s confirm()', () => {
    const offenders = [...walk(join(root, 'src/pages/admin')), ...walk(join(root, 'src/components/admin'))]
      .filter((f) => /(^|[^\w.])(window\.)?confirm\(/m.test(readFileSync(f, 'utf8')))
      .map((f) => f.slice(root.length + 1));
    expect(offenders).toEqual([]);
  });

  it('the button says what will happen, and what follows the question is its description', () => {
    expect(confirmOptionsFrom('Delete "Fibre"? This cannot be undone.')).toEqual({
      title: 'Delete "Fibre"?',
      description: 'This cannot be undone.',
      confirmLabel: 'Delete',
      destructive: true,
    });
    expect(confirmOptionsFrom('Send invoice INV-1 to a@b.se?')).toMatchObject({ confirmLabel: 'Send', destructive: false });
    expect(confirmOptionsFrom('Proceed with the import?')).toMatchObject({ confirmLabel: 'Continue' });
    expect(confirmOptionsFrom({ title: 'Cancel early?', confirmLabel: 'Cancel early', destructive: true })).toMatchObject({
      confirmLabel: 'Cancel early',
      destructive: true,
    });
  });
});
