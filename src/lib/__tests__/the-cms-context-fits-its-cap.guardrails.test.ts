/**
 * The heartbeat's CMS context is cut at MAX_CMS_SCHEMA_CHARS. It used to carry
 * the whole block reference (~30 KB): every run read the header, half a table
 * and "[truncated]", never the Tiptap rule at its end (2026-12-12). It is now
 * the site in a few lines and a pointer to describe_blocks, where the
 * vocabulary is served on demand.
 */
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';

const ctx = readFileSync('supabase/functions/_shared/domains/cms-context.ts', 'utf8');
const compiler = readFileSync('supabase/functions/_shared/pilot/prompt-compiler.ts', 'utf8');

function cmsTemplate(): string {
  const from = ctx.indexOf('return `\\n\\nCMS SCHEMA AWARENESS:');
  const to = ctx.indexOf('`;', from);
  expect(from).toBeGreaterThan(0);
  return ctx.slice(from, to);
}

describe('the CMS context fits the cap it is cut at', () => {
  it('does not carry the block reference', () => {
    expect(ctx).not.toMatch(/BLOCK_TYPES_SCHEMA/);
    expect(cmsTemplate()).not.toMatch(/COMPLEX BLOCK EXAMPLES/);
  });

  it('points at describe_blocks and states the Tiptap rule', () => {
    const t = cmsTemplate();
    expect(t).toMatch(/describe_blocks/);
    expect(t).toMatch(/Tiptap JSON/);
    expect(t).toMatch(/block types/);
  });

  it('the fixed text leaves room for the module list under the cap', () => {
    const cap = Number(compiler.match(/MAX_CMS_SCHEMA_CHARS = ([\d_]+)/)![1].replace(/_/g, ''));
    // Every interpolation can be a few hundred characters (68 module names ≈ 700).
    const fixed = cmsTemplate().replace(/\$\{[^}]*\}/g, '');
    expect(fixed.length).toBeLessThan(cap / 2);
  });
});
