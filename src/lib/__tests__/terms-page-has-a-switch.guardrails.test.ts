/**
 * What the terms page shows is decided by contract_templates.is_public. Until
 * 2026-12-15 neither the admin nor the skill could set it, so an organisation
 * that replaced its terms had no way to publish the new ones (optic).
 */
import { describe, it, expect } from 'vitest';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { openBrackets } from '@/lib/contract-template-transfer';

const read = (p: string) => readFileSync(join(process.cwd(), p), 'utf-8');
const latest = (fn: string) => {
  const dir = 'supabase/migrations';
  const f = readdirSync(join(process.cwd(), dir)).filter((n) => n.endsWith('.sql')).sort()
    .filter((n) => read(`${dir}/${n}`).includes(`FUNCTION public.${fn}(`)).pop()!;
  const sql = read(`${dir}/${f}`);
  return sql.slice(sql.lastIndexOf(`CREATE OR REPLACE FUNCTION public.${fn}(`)).split('\n$$;')[0];
};

describe('a document can be put on the terms page and taken off it', () => {
  it('in the admin: the switch is in the settings, saved, and told under the name', () => {
    const page = read('src/pages/admin/ContractTemplatesPage.tsx');
    expect(read('src/components/admin/contracts/templates/TemplateParts.tsx')).toMatch(/set\('is_public', v\)/);
    expect(read('src/hooks/useContractTemplates.ts')).toMatch(/is_public: !!tpl\.is_public/);
    expect(page).toContain('On the terms page');
  });

  it('by an agent: declared, taken by the function, answered and listed', () => {
    expect(read('src/lib/modules/contracts-module.ts')).toMatch(/is_public: \{ type: 'boolean'/);
    const fn = latest('manage_contract_template');
    expect(fn).toMatch(/p_is_public boolean DEFAULT NULL/);
    expect(fn).toMatch(/is_public = COALESCE\(p_is_public, is_public\)/);
    expect(read('supabase/functions/_shared/execute/core.ts')).toMatch(/is_default, is_public\b/);
  });

  it('an agent cannot publish a text with undecided values, on create or update', () => {
    expect(latest('manage_contract_template').match(/_contract_template_open_brackets\(/g)).toHaveLength(2);
  });

  it('the description is internal: the public read never carries it', () => {
    const fn = latest('get_public_terms');
    expect(fn).not.toMatch(/t\.description/);
    expect(read('src/components/public/blocks/TermsBlock.tsx')).not.toMatch(/term\.description/);
  });
});

describe('openBrackets', () => {
  it('finds what a person has to decide', () => {
    expect(openBrackets('Inom [X dagar] eller [12 timmar], igen [X dagar].')).toEqual(['[X dagar]', '[12 timmar]']);
  });
  it('leaves links, checkboxes, footnotes and the parent number alone', () => {
    expect(openBrackets('[Villkor](https://a.se) [ ] [x] [^1] [HUVUDAVTALETS NUMMER]')).toEqual([]);
  });
});
