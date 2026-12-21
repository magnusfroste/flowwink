/**
 * An appendix names its main agreement with a token, {{contract.number}}, not
 * with a bracket (2026-12-21). {{…}} is the platform's, […] a person's — the
 * old [HUVUDAVTALETS NUMMER] was the one bracket the platform filled in itself.
 */
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const read = (p: string) => readFileSync(join(process.cwd(), p), 'utf-8');

describe('an appendix names its agreement with {{contract.number}}', () => {
  it('the terms page leaves out the line that names it, for the token as for the old bracket', () => {
    const sql = read('supabase/migrations/20261221090000_bilagan-namner-avtalet-med-token.sql');
    expect(sql).toMatch(/\\\{\\\{\\s\*contract\\\.number\\s\*\\\}\\\}\[\*_\.\) \\t\\r\]\*\$/);
    expect(sql).toMatch(/\\\[HUVUDAVTALETS NUMMER\\\]/);
  });

  it('the authoring guide teaches the token, and keeps the bracket only as the older form', () => {
    const mod = read('src/lib/modules/contracts-module.ts');
    expect(mod).toContain('references its main agreement as {{contract.number}}');
    expect(mod).toContain('the older [HUVUDAVTALETS NUMMER] still works but is not written in new texts');
  });

  it('the template page tells the author', () => {
    expect(read('src/components/admin/contracts/templates/TemplateParts.tsx')).toMatch(/is the main agreement's number/);
  });
});
