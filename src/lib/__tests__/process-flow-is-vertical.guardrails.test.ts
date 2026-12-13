/**
 * The contact's process lives in the side panel (320 px). As a row of chips
 * it wrapped onto three lines, its arrows pointed at nothing and "Full cycle
 * complete" was cut off (2026-12-13). In a narrow panel the steps are a
 * vertical list, one per line, the next step carrying its action under it.
 */
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

const src = readFileSync(resolve(__dirname, '../../components/admin/crm/LeadProcessFlow.tsx'), 'utf-8');

describe('the process in the side panel is a vertical list', () => {
  it('is an ordered list, not a wrapped row of chips', () => {
    expect(src).toMatch(/<ol\b/);
    expect(src).not.toMatch(/ChevronRight/);
    expect(src).not.toMatch(/md:flex-row/);
  });

  it('draws no card of its own inside the panel', () => {
    expect(src).not.toMatch(/<Card\b/);
  });

  it('the next step says what it is and carries the action', () => {
    expect(src).toMatch(/isNext && \(/);
    expect(src).toMatch(/Next step\. \{step\.help\}/);
  });
});
