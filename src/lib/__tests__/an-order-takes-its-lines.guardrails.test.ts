import { describe, it, expect } from 'vitest';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

/**
 * The order takes what the sale already knows (2026-12-17).
 *
 * The first real order drafted from an accepted quote had its parties filled in
 * and 27 [brackets] besides: the service, the fees, the term, the interval and
 * the phone number were on the deal and the quote, and the seller was to type
 * them again. The battery (sign-to-serve) drafts such an order; this holds what
 * a later rewrite of the same functions would lose.
 */
const root = join(__dirname, '../../..');
const dir = join(root, 'supabase/migrations');
const files = readdirSync(dir).filter((f) => f.endsWith('.sql')).sort().reverse();

/** The newest definition of a function, comments stripped. */
const latest = (name: string) => {
  for (const f of files) {
    const sql = readFileSync(join(dir, f), 'utf-8');
    const at = sql.indexOf(`CREATE OR REPLACE FUNCTION public.${name}(`);
    if (at === -1) continue;
    const open = sql.indexOf('AS $', at);
    const tag = sql.slice(open + 3, sql.indexOf('$', open + 4) + 1);
    return sql.slice(at, sql.indexOf(tag, open + 3 + tag.length)).replace(/--[^\n]*/g, '');
  }
  throw new Error(`no migration defines ${name}`);
};

describe('the order takes what the sale already knows', () => {
  const render = latest('_render_contract_tokens');
  const rows = latest('_expand_contract_lines');
  // The fixed tokens are one list since 2026-12-30, read by the token check.
  const tokens = [...latest('_contract_fixed_tokens').matchAll(/"token":"([a-z_]+(?:\.[a-z_]+)?)"/g)].map((m) => m[1]);

  it('every token a template may use is filled by the renderer', () => {
    expect(tokens.length).toBeGreaterThan(30);
    const left = tokens.filter((t) => {
      const [prefix, field] = t.split('.');
      return prefix === 'line' || prefix === 'service' ? !rows.includes(`'.${field}}}'`) : !render.includes(`'{{${t}}}'`);
    });
    expect(left).toEqual([]);
  });

  it('a service row is the recurring lines, and an unknown value is a bracket', () => {
    expect(rows).toMatch(/v_services := v_row LIKE '%\{\{service\.%' AND v_any_recurring/);
    for (const b of ['[TJÄNST]', '[SERVICE]', '[BELOPP]', '[AMOUNT]']) expect(rows).toContain(b);
    for (const b of ['[LÖPTID]', '[TERM]', '[KUNDENS TELEFON]', '[CUSTOMER TELEPHONE]', '[OUR CONTACT PERSON]']) expect(render).toContain(b);
  });

  it('the agreement and its appendices are rendered from the same facts, in the same language', () => {
    const draft = latest('create_contract_from_template');
    const appendix = latest('_render_appendix_body');
    // Every fact the renderer reads is sent by both callers. The appendix lost
    // the language on 2026-12-17, and nothing said so.
    const read = [...new Set([...render.matchAll(/p_ctx->>?'([a-z_]+)'/g)].map((m) => m[1]))];
    expect(read).toContain('language');
    for (const [who, body] of [['the draft', draft], ['an appendix', appendix]] as const) {
      expect(read.filter((k) => !body.includes(`'${k}',`)), who).toEqual([]);
    }
  });
});
