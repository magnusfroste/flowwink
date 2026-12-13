/**
 * The reader picks the text size of every content page (Magnus 2026-12-13):
 * default the admin's own size, smaller for those who read a lot, larger for
 * those who want it. One store, one class, one menu row — a platform choice.
 */
import { describe, it, expect, beforeEach } from 'vitest';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { act, renderHook } from '@testing-library/react';
import { DEFAULT_READING_SIZE, READING_SIZES, useReadingTextSize } from '@/hooks/useReadingTextSize';

const store = new Map<string, string>();
beforeEach(() => {
  store.clear();
  Object.defineProperty(window, 'localStorage', {
    configurable: true,
    value: {
      getItem: (k: string) => store.get(k) ?? null,
      setItem: (k: string, v: string) => { store.set(k, v); },
      removeItem: (k: string) => { store.delete(k); },
    },
  });
});

describe('useReadingTextSize', () => {
  it('starts at the admin size and steps within the range', () => {
    const { result } = renderHook(() => useReadingTextSize());
    expect(result.current.size).toBe(DEFAULT_READING_SIZE);
    act(() => result.current.larger());
    expect(result.current.size).toBe(17);
    act(() => result.current.larger());
    act(() => result.current.larger());
    expect(result.current.size).toBe(19);
    expect(result.current.canLarger).toBe(false);
    act(() => result.current.reset());
    expect(result.current.size).toBe(16);
    expect(store.has('reading-text-size')).toBe(false); // the default is not stored
    for (let i = 0; i < 5; i++) act(() => result.current.smaller());
    expect(result.current.size).toBe(READING_SIZES[0]);
  });

  it('every reader on the page shares the choice', () => {
    const a = renderHook(() => useReadingTextSize());
    const b = renderHook(() => useReadingTextSize());
    act(() => a.result.current.smaller());
    expect(b.result.current.size).toBe(15);
  });

  it('a stored value out of range reads as the default', () => {
    store.set('reading-text-size', '42');
    const { result } = renderHook(() => useReadingTextSize());
    expect(result.current.size).toBe(DEFAULT_READING_SIZE);
  });
});

describe('one rule for the running text', () => {
  const ROOT = process.cwd();
  const walk = (dir: string): string[] =>
    readdirSync(dir).flatMap((n) => {
      const p = join(dir, n);
      if (statSync(p).isDirectory()) return n === '__tests__' ? [] : walk(p);
      return p.endsWith('.tsx') ? [p] : [];
    });
  const read = (p: string) => readFileSync(join(ROOT, p), 'utf-8');

  it('the column publishes the size, and the wiki and the reports take it', () => {
    expect(read('src/components/admin/side-panel/ReadingColumn.tsx')).toMatch(/'--reading-size': `\$\{size\}px`/);
    expect(read('src/pages/admin/WikiPage.tsx').match(/className=\{READING_TEXT\}/g)?.length).toBe(3);
    expect(read('src/components/admin/reports/ReportBody.tsx')).not.toMatch(/prose-sm/);
  });

  it('every surface with a reading column offers the choice in its ··· menu', () => {
    const surfaces = walk(join(ROOT, 'src'))
      .map((p) => ({ file: relative(ROOT, p), text: readFileSync(p, 'utf-8') }))
      .filter(({ text }) => /<ReadingColumn\b[^>]*as="article"/.test(text));
    expect(surfaces.length).toBeGreaterThanOrEqual(2);
    expect(surfaces.filter(({ text }) => !/<ReadingTextSize \/>/.test(text)).map((s) => s.file)).toEqual([]);
  });

  it('no running text in a document column keeps a fixed size of its own', () => {
    expect(read('src/pages/admin/WikiPage.tsx')).not.toMatch(/text-\[17px\] leading-\[1\.65\]/);
  });
});
