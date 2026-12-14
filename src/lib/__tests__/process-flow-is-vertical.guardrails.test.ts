/**
 * The contact's process (in the side panel 2026-12-13, in the middle since
 * 2026-12-14). As a row of chips in the 320 px panel
 * it wrapped onto three lines, its arrows pointed at nothing and "Full cycle
 * complete" was cut off (2026-12-13). In a narrow panel the steps are a
 * vertical list, one per line, the next step carrying its action under it.
 */
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

const src = readFileSync(resolve(__dirname, '../../components/admin/crm/LeadProcessFlow.tsx'), 'utf-8');

describe('the process is a vertical list', () => {
  it('is an ordered list, not a wrapped row of chips', () => {
    expect(src).toMatch(/<ol\b/);
    expect(src).not.toMatch(/ChevronRight/);
    expect(src).not.toMatch(/md:flex-row/);
  });

  it('draws no card of its own', () => {
    expect(src).not.toMatch(/<Card\b/);
  });

  it('the next step says what it is and carries the action', () => {
    expect(src).toMatch(/isNext && \(/);
    expect(src).toMatch(/Next step\. \{step\.help\}/);
  });
});
