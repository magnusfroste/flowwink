/**
 * Switching a Tiptap editor between read and write is not an edit.
 *
 * `editor.setEditable(x)` emits an update event by default, and every editor
 * here hands `onUpdate` straight to its owner's onChange. In the blog editor
 * that was the editor's still-empty document, written over the post while it
 * loaded (2026-12-13, seen in a browser: the post opened blank, and Save was
 * ready to store it so). Every call passes `false` as its second argument.
 *
 * Discovers every call under src/ rather than listing the files that bit.
 */
import { describe, it, expect } from 'vitest';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';

function* files(dir: string): Generator<string> {
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) { if (name !== '__tests__' && name !== 'node_modules') yield* files(p); }
    else if (/\.tsx?$/.test(name)) yield p;
  }
}

describe('setEditable never emits an update', () => {
  it('every editor.setEditable(...) call passes false as its second argument', () => {
    const root = join(process.cwd(), 'src');
    const loud: string[] = [];
    let calls = 0;
    for (const f of files(root)) {
      const src = readFileSync(f, 'utf-8');
      for (const m of src.matchAll(/\.setEditable\(([^()]*(?:\([^()]*\)[^()]*)*)\)/g)) {
        calls++;
        if (!/,\s*false\s*$/.test(m[1])) loud.push(`${relative(process.cwd(), f)}: setEditable(${m[1]})`);
      }
    }
    expect(calls).toBeGreaterThan(0);
    expect(loud).toEqual([]);
  });
});
