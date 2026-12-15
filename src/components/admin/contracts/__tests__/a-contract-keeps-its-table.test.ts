import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { Editor } from '@tiptap/core';
import { contractEditorExtensions, contractHtml, contractMarkdown } from '@/components/admin/contracts/contract-markdown';

// The editor saves the whole text at the first change, and it had no tables:
// correcting one word of a draft saved the price list as one run-on line, and
// that is the text the customer signs (2026-12-15).
const order = `# Order AGR-0005

Example AB beställer tjänsterna nedan.

## Avgifter

Enligt accepterad offert **QUO-0012**:

| Post | Antal | À-pris | Summa exkl. moms |
|---|---|---|---|
| Internet – Dedicated | 1 | 12 500,00 per månad | 12 500,00 per månad |
| Installation \\| hus A | 2 | 5 000,00, 10 % rabatt | 9 000,00 |

**Summa exkl. moms:** 12 500,00 SEK per månad

## Villkor

- Fel avhjälps inom 5 dagar.
- Se [villkoren](https://example.test/villkor).`;

const open = (md: string) => new Editor({ element: document.createElement('div'), extensions: contractEditorExtensions(), content: contractHtml(md) });
const text = (editor: Editor) => contractMarkdown(editor.getHTML());
const rows = (md: string) => md.split('\n').filter((l) => l.startsWith('|')).map((l) => l.replace(/\s+/g, ' ').replace(/-{3,}/g, '---'));

describe('an agreement keeps its price list in the admin editor', () => {
  it('the table is drawn as a table', () => {
    const editor = open(order);
    expect(editor.getHTML().match(/<tr>/g)).toHaveLength(3);
    expect(editor.getHTML()).toContain('<th');
    editor.destroy();
  });

  it('changing one word elsewhere leaves every row as it was', () => {
    const editor = open(order);
    editor.commands.insertContentAt(1, 'Ny ');
    const saved = text(editor);
    expect(saved).toContain('# Ny Order AGR-0005');
    expect(rows(saved)).toEqual(rows(order).map((r) => (/^\|---/.test(r) ? '| --- | --- | --- | --- |' : r)));
    expect(saved).toContain('**Summa exkl. moms:** 12 500,00 SEK per månad');
    expect(saved).toContain('[villkoren](https://example.test/villkor)');
    editor.destroy();
  });

  it('a saved text opened and saved again does not drift', () => {
    const first = open(order);
    const once = text(first);
    const second = open(once);
    expect(text(second)).toBe(once);
    first.destroy();
    second.destroy();
  });

  it('alignment, pictures, struck text and deep headings stay', () => {
    const md = '#### Bilaga\n\n| A | B |\n|:---|---:|\n| 1 | 2 |\n\n~~utgår~~ ![karta](https://example.test/k.png)';
    const editor = open(md);
    const saved = text(editor);
    expect(saved).toContain('#### Bilaga');
    expect(saved).toContain('| :--- | ---: |');
    expect(saved).toContain('~~utgår~~');
    expect(saved).toContain('![karta](https://example.test/k.png)');
    editor.destroy();
  });

  it('a line break inside a cell does not break the row', () => {
    expect(contractMarkdown('<table><tbody><tr><th>A</th><th>B</th></tr><tr><td><p>en</p><p>två</p></td><td>3</td></tr></tbody></table>'))
      .toBe('| A | B |\n| --- | --- |\n| en två | 3 |');
  });

  it('the editor uses this conversion and no other', () => {
    const src = readFileSync(join(__dirname, '../ContractMarkdownEditor.tsx'), 'utf8');
    expect(src).toContain('...contractEditorExtensions()');
    expect(src).not.toMatch(/turndown|marked\.parse|StarterKit/);
  });
});
