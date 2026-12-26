import { describe, it, expect } from 'vitest';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { sectionProducts } from '@/lib/contract-template-transfer';
import { contractsModule } from '@/lib/modules/contracts-module';

/**
 * The order follows its products (2026-12-17).
 *
 * Optic sells fibre and a private AI service on one order. The order asked an
 * AI customer for a route, and each service's product specification was a
 * document the seller had to remember. The battery (sign-to-serve) drafts one
 * order for both kinds and one for a single kind; this holds what a later
 * rewrite of the same functions would lose.
 */
const dir = join(__dirname, '../../../supabase/migrations');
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

describe('the order follows its products', () => {
  it('a part is kept or dropped by the products of the agreed lines, and its rows are theirs', () => {
    const rows = latest('_expand_contract_lines');
    expect(rows).toContain('([#^])\\s*product');
    expect(rows).toMatch(/\/\\s\*product/);
    expect(rows).toContain("e.li->>'p'");
  });

  it('every line the renderer hands on carries its product, and a template with parts is expanded', () => {
    const render = latest('_render_contract_tokens');
    // Since 2026-12-25 the product is joined (its order fields ride along too).
    expect(render).toMatch(/'p', p\.name/);
    expect(render).toContain('LEFT JOIN public.products p ON p.id = l.product_id');
    expect(render).toContain("v_body ~* '\\{\\{\\s*[#^]\\s*product'");
  });

  it('a part marker is not reported as a token the platform does not fill', () => {
    expect(latest('_contract_template_unrendered_tokens')).toContain("t[1] !~* '^\\s*[#^/]\\s*product'");
  });

  it("an agreement is born with its products' documents as well as its template's", () => {
    const born = latest('contract_brings_its_documents');
    expect(born).toContain('v_tpl.attached_template_ids');
    expect(born).toContain('ANY(t.product_ids)');
    expect(born).toContain('_contract_agreed_lines(NEW.id)');
  });

  it('an agent can say which products a document comes with', () => {
    expect(latest('manage_contract_template')).toContain('p_products text[]');
    const seed = contractsModule.skillSeeds?.find((x) => x.name === 'manage_contract_template');
    const params = (seed?.tool_definition as { function: { parameters: { properties: Record<string, unknown> } } }).function.parameters.properties;
    expect(params).toHaveProperty('products');
    expect(seed?.instructions).toContain('{{#product');
  });

  it('the editor reads the names a part asks for as the database does', () => {
    expect(sectionProducts('a\n{{#product Dedicated Fiber, Managed Dedicated Fiber}}\nx\n{{/product}}\n{{^product Privat AI | Colocation }}\n{{#product Dedicated Fiber}}'))
      .toEqual(['Dedicated Fiber', 'Managed Dedicated Fiber', 'Privat AI', 'Colocation']);
    expect(sectionProducts('{{counterparty.name}} {{/product}}')).toEqual([]);
  });
});
