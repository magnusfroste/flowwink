/**
 * The agreement's text between its markdown (the truth) and the admin's editor.
 *
 * The editor saves the WHOLE text at the first change, so whatever it cannot
 * hold is gone from the agreement the customer signs. It had no tables: a
 * price list from {{quote.lines}} was drawn as one run-on line, and correcting
 * one word anywhere saved it like that (2026-12-15).
 */
import { marked } from 'marked';
import TurndownService from 'turndown';
import StarterKit from '@tiptap/starter-kit';
import Image from '@tiptap/extension-image';
import Link from '@tiptap/extension-link';
import { TableKit } from '@tiptap/extension-table';

/** What an agreement can contain. A node missing here is lost at the first edit. */
export const contractEditorExtensions = () => [
  StarterKit.configure({ heading: { levels: [1, 2, 3, 4, 5, 6] }, link: false }),
  Link.configure({ openOnClick: false, HTMLAttributes: { class: 'text-primary underline' } }),
  Image.configure({ inline: true }),
  TableKit.configure({ table: { resizable: false } }),
];

const turndown = new TurndownService({
  headingStyle: 'atx',
  codeBlockStyle: 'fenced',
  bulletListMarker: '-',
});

const ALIGN: Record<string, string> = { left: ':---', center: ':---:', right: '---:' };

turndown.addRule('strikethrough', { filter: ['s', 'del'], replacement: (content) => `~~${content}~~` });

turndown.addRule('table', {
  filter: 'table',
  replacement: (_content, node) => {
    const rows = [...(node as HTMLTableElement).rows].map((row) => [...row.cells]);
    if (!rows.length) return '';
    const width = Math.max(...rows.map((cells) => cells.length));
    // A markdown cell is one line, and a bar in its text ends it.
    const text = (cell?: HTMLTableCellElement) =>
      cell ? turndown.turndown(cell.innerHTML).replace(/\s*\n\s*/g, ' ').replace(/\|/g, '\\|').trim() : '';
    const line = (values: string[]) => `| ${values.join(' | ')} |`;
    const columns = Array.from({ length: width }, (_, i) => i);
    const align = columns.map((i) => ALIGN[rows[0][i]?.style.textAlign || rows[0][i]?.getAttribute('align') || ''] ?? '---');
    const [head, ...rest] = rows.map((cells) => line(columns.map((i) => text(cells[i]))));
    return `\n\n${[head, line(align), ...rest].join('\n')}\n\n`;
  },
});

export const contractHtml = (markdown: string): string => (markdown ? (marked.parse(markdown) as string) : '');

export const contractMarkdown = (html: string): string => turndown.turndown(html);
