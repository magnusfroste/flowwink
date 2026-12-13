/**
 * The page's title is its heading (Magnus 2026-12-13, optic): agents opened
 * content_md with "# <title>", and the wiki — which draws the title above the
 * body — showed it twice, on 30 of 91 pages. The fix is the agents' context
 * (Law 2), not a renderer that hides headings: the skill says it where an
 * agent reads before writing — the content_md parameter and the instructions.
 */
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const mod = readFileSync(join(process.cwd(), 'src/lib/modules/wiki-module.ts'), 'utf-8');

describe('the wiki skill says the title is the heading', () => {
  it('in the content_md parameter', () => {
    expect(mod).toMatch(/do NOT start content_md with a heading that repeats it/);
  });

  it('in the instructions', () => {
    expect(mod).toMatch(/\*\*The title is the page's heading\*\*/);
  });
});
