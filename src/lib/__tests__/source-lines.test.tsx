import { describe, it, expect } from 'vitest';
import { render } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { WikiMarkdown } from '@/components/admin/wiki/WikiMarkdown';
import { lineAt, lineStartOffset } from '@/lib/source-lines';

/** The thread between a rendered paragraph and its markdown line (wiki edit, 2026-12-13). */
describe('source lines', () => {
  const md = [
    '# Title',          // 1
    '',                 // 2
    'Intro with OtherPage and [[HomePage]].', // 3
    '',                 // 4
    '- one',            // 5
    '- two',            // 6
    '',                 // 7
    '```',              // 8
    'code',             // 9
    '```',              // 10
    '',                 // 11
    '## Second',        // 12
    'Last paragraph.',  // 13
  ].join('\n');

  it('every block carries the line it starts on — wiki links do not shift them', () => {
    const { container } = render(
      <MemoryRouter><WikiMarkdown content={md} knownSlugs={new Set()} /></MemoryRouter>,
    );
    const line = (sel: string) => container.querySelector(sel)?.getAttribute('data-source-line');
    expect(line('h1')).toBe('1');
    expect(line('p')).toBe('3');
    expect([...container.querySelectorAll('li')].map((li) => li.getAttribute('data-source-line'))).toEqual(['5', '6']);
    expect(line('pre')).toBe('8');
    expect(line('h2')).toBe('12');
    expect([...container.querySelectorAll('p')].pop()?.getAttribute('data-source-line')).toBe('13');
  });

  it('a line becomes an offset and back', () => {
    const text = 'a\nbb\n\nccc';
    expect(lineStartOffset(text, 1)).toBe(0);
    expect(lineStartOffset(text, 2)).toBe(2);
    expect(lineStartOffset(text, 4)).toBe(6);
    expect(lineStartOffset(text, 9)).toBe(text.length);
    expect(lineAt(text, 0)).toBe(1);
    expect(lineAt(text, 3)).toBe(2);
    expect(lineAt(text, 6)).toBe(4);
  });
});
