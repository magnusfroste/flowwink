/**
 * Guardrail: the order's facts can be changed on a draft (2026-12-26).
 *
 * The text is written when the draft is made; a value decided a day later
 * reached neither the Order nor the service. set_contract_line_facts changes
 * them on a draft and writes the texts again — from the template text as it
 * stood when the draft was made, and only where nobody edited the text since.
 */
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';

const ROOT = resolve(__dirname, '../../..');
const read = (p: string) => readFileSync(join(ROOT, p), 'utf8');
const SQL = read('supabase/migrations/20261226100000_uppgifter-pa-ett-utkast.sql');
const fn = (name: string) => {
  const i = SQL.indexOf(`CREATE OR REPLACE FUNCTION public.${name}(`);
  expect(i, name).toBeGreaterThan(-1);
  return SQL.slice(i, i + SQL.slice(i).search(/\n\$(function)?\$;/));
};

describe('set_contract_line_facts', () => {
  const f = fn('set_contract_line_facts');
  it('changes a draft only', () => {
    expect(f).toContain("c.status::text <> 'draft'");
  });
  it('checks each value by the one rule, and an empty value clears', () => {
    expect(f).toContain('_delivery_fact_checked(f, v)');
    expect(f).toContain('v_facts - k');
  });
  it('renders from the template text as it stood when the draft was made', () => {
    expect(f).toContain('_template_text_at(c.template_id, c.created_at)');
    expect(f).toContain('_template_text_at(d.template_id, c.created_at)');
  });
  it('rewrites a text only when it is exactly what the old facts render to', () => {
    expect(f).toMatch(/v_rendered_old IS NOT DISTINCT FROM c\.body_markdown/);
    expect(f).toMatch(/v_rendered_old IS NOT DISTINCT FROM d\.body_markdown/);
    expect(f).toContain("'left_as_written'");
  });
  it('the renderer writes the draft\'s own day for {{today}}', () => {
    expect(fn('_render_contract_tokens')).toContain("current_setting('app.contract_today', true)");
    expect(fn('set_contract_line_facts')).toContain("set_config('app.contract_today',");
  });
});

describe('it is reachable', () => {
  it('as skills', () => {
    const m = read('src/lib/modules/contracts-module.ts');
    expect(m).toContain("handler: 'rpc:set_contract_line_facts'");
    expect(m).toContain("handler: 'rpc:contract_order_facts'");
  });
  it('on the agreement page, and the text is drawn again after a rewrite', () => {
    const p = read('src/pages/admin/ContractEditorPage.tsx');
    expect(p).toContain('<ContractOrderFactsPanel');
    expect(p).toContain("key={contract.body_updated_at ?? 'body'}");
  });
});
