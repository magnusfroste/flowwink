/**
 * A note in a template is the template's (2026-12-27).
 *
 * `{{!-- … --}}` never reaches the agreement, its documents or the terms page,
 * and every reader of a template's text — in the database and in the browser —
 * reads it without them, by the same rule.
 */
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { notesForPreview, noteText, stripTemplateComments, hasUnclosedNote } from '@/lib/template-comments';
import { openBrackets, sectionProducts, unknownTokens } from '@/lib/contract-template-transfer';

const ROOT = resolve(__dirname, '../../..');
const SQL = readFileSync(join(ROOT, 'supabase/migrations/20261227090000_anteckningar-i-mallen.sql'), 'utf8');
const fn = (name: string) => {
  const i = SQL.indexOf(`CREATE OR REPLACE FUNCTION public.${name}(`);
  expect(i, name).toBeGreaterThan(-1);
  return SQL.slice(i, i + SQL.slice(i).search(/\n\$(function)?\$;/));
};

describe('the rule', () => {
  it('a note on its own line takes the line, so a table stays whole', () => {
    expect(stripTemplateComments('| A |\n|---|\n{{!-- rows --}}\n| 1 |')).toBe('| A |\n|---|\n| 1 |');
  });
  it('a note inside a line takes only itself', () => {
    expect(stripTemplateComments('Text {{!-- x --}}here.')).toBe('Text here.');
  });
  it('a note runs over lines', () => {
    expect(stripTemplateComments('# T\n\n{{!-- one\n  {{service.details}} [Label]\n--}}\n\nBody')).toBe('# T\n\n\nBody');
  });
  it('an unclosed note is left as written and named', () => {
    expect(stripTemplateComments('Open {{!-- never')).toBe('Open {{!-- never');
    expect(hasUnclosedNote('Open {{!-- never')).toBe(true);
    expect(unknownTokens('Open {{!-- never').some((t) => t.startsWith('!--'))).toBe(true);
  });
  it('what is inside a note is not read', () => {
    const body = '{{!-- {{nope}} [Decide] {{#product Ghost}} --}}\nText';
    expect(unknownTokens(body)).toEqual([]);
    expect(openBrackets(body)).toEqual([]);
    expect(sectionProducts(body)).toEqual([]);
  });
});

describe('the template page', () => {
  it('draws a note dimmed and keeps every line where it was', () => {
    const body = 'A\n{{!-- one\n\ntwo `x` --}}\nB';
    const shown = notesForPreview(body);
    expect(shown.split('\n').length).toBe(body.split('\n').length);
    const code = shown.match(/(`+) (.*?) \1/s)?.[2] ?? '';
    expect(noteText(code)).toBe('one two `x`');
    expect(noteText('plain code')).toBeNull();
  });
});

describe('every server reader asks the rule', () => {
  it('the renderer, the checks, the sections, the terms page and the draft asks', () => {
    expect(fn('_render_contract_tokens')).toContain('v_body := public._strip_template_comments(p_body);');
    for (const name of ['_contract_template_unrendered_tokens', '_contract_section_products',
      '_contract_template_open_brackets', '_public_terms_body', 'contract_draft_asks']) {
      expect(fn(name), name).toContain('_strip_template_comments(');
    }
  });
  it('the templates are read by staff', () => {
    expect(SQL).toMatch(/CREATE POLICY "Authenticated view contract templates"[\s\S]*?is_staff\(auth\.uid\(\)\)/);
  });
});
