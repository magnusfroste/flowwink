/**
 * The list on the left of a record page reads like a mail client's message
 * list (2026-12-21, Magnus: "man kan inte läsa vad avtalen heter"): it can be
 * dragged wider and its names wrap.
 */
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const read = (p: string) => readFileSync(join(process.cwd(), p), 'utf-8');

describe('the list column', () => {
  it('is dragged by its right edge, within bounds, and remembered per surface', () => {
    const hook = read('src/hooks/useListWidth.ts');
    expect(hook).toMatch(/list-width:\$\{surface\}/);
    expect(hook).toMatch(/LIST_WIDTH = \{ start: 288, min: 224, max: 520 \}/);
    expect(read('src/components/admin/side-panel/ListColumn.tsx')).toMatch(/role="separator"/);
  });

  it('the contract templates list uses it, and each name wraps', () => {
    const page = read('src/pages/admin/ContractTemplatesPage.tsx');
    expect(page).toMatch(/<ListColumn surface="contract-templates"/);
    expect(page).toMatch(/block break-words text-sm/);
    // Two templates of one name in two languages are told apart by the list itself.
    expect(page).toMatch(/ · \{t\.language\.toUpperCase\(\)\}/);
  });

  it('Edit writes the template where it is read, as on a wiki page', () => {
    const page = read('src/pages/admin/ContractTemplatesPage.tsx');
    expect(page).toMatch(/<WikiSourceEditor/);
    expect(page).toMatch(/rehypePlugins=\{\[rehypeSourceLines\]\}/);
    expect(page).toMatch(/onDoubleClick=/);
  });
});
