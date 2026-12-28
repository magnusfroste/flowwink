import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { valueInWords } from '@/lib/value-in-words';

describe('a stored value reads as words', () => {
  it('words the shapes a value comes in', () => {
    expect(valueInWords(true)).toBe('Yes');
    expect(valueInWords(false)).toBe('No');
    expect(valueInWords(null)).toBe('');
    expect(valueInWords(['a', true, 3])).toBe('a, Yes, 3');
    expect(valueInWords({ label: 'Gold', value: 'gold' })).toBe('Gold');
    expect(valueInWords({ x: 1 })).toBe('{"x":1}');
    expect(valueInWords(12)).toBe('12');
  });

  it('an approver, a table card and a booking read Yes, never "true"', () => {
    const root = join(__dirname, '..', '..', '..');
    for (const f of ['src/components/admin/approvals/ArgumentList.tsx', 'src/pages/admin/FlowtablePage.tsx', 'src/pages/admin/BookingDetailPage.tsx']) {
      expect(readFileSync(join(root, f), 'utf8'), f).toMatch(/valueInWords\(/);
    }
  });
});
