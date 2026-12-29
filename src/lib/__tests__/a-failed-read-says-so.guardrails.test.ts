/**
 * A failed read says so (2026-12-29). The accounting dashboard's cards drew
 * "No data yet." both when there was nothing and when the read FAILED — a
 * "Needs attention" card that could not be read looked like a clean bill.
 * An error is `<CouldNotRead />`; an empty card says what will appear there.
 */
import { describe, it, expect } from 'vitest';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

const dir = join(__dirname, '..', '..', 'components/admin/accounting/dashboard');

describe('a failed read says so', () => {
  const cards = readdirSync(dir).filter((f) => f.endsWith('Card.tsx'));
  it.each(cards)('%s', (f) => {
    const s = readFileSync(join(dir, f), 'utf8');
    expect(s).not.toMatch(/no data yet/i);
    expect(s).not.toMatch(/isError \|\| !data \? \(/);
  });

  it('the archive card too', () => {
    const s = readFileSync(join(dir, '..', 'ArchiveIntegrityCard.tsx'), 'utf8');
    expect(s).not.toMatch(/No data yet/);
  });
});
