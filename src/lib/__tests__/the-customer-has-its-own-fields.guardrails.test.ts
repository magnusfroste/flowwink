import { describe, expect, it } from 'vitest';
import { readdirSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import {
  customerFactProblem, customerFieldsProblem, settingFromFields, type CustomerField,
} from '@/lib/customer-fields';
import { SETTINGS_CATALOG } from '../../../supabase/functions/_shared/settings/catalog';

const root = resolve(__dirname, '../../..');
const read = (p: string) => readFileSync(resolve(root, p), 'utf-8');
const migrations = readdirSync(resolve(root, 'supabase/migrations')).filter((f) => f.endsWith('.sql')).sort();
const latestDefining = (fn: string) => [...migrations].reverse()
  .map((f) => read(`supabase/migrations/${f}`))
  .find((s) => s.includes(`CREATE OR REPLACE FUNCTION public.${fn}(`))!;
const body = (fn: string) => {
  const s = latestDefining(fn);
  const i = s.indexOf(`CREATE OR REPLACE FUNCTION public.${fn}(`);
  return s.slice(i, s.indexOf('\n$$;', i));
};

describe('the customer has its own fields, and each is a token', () => {
  it('the renderer fills {{counterparty.<key>}} from the company, by the one list', () => {
    const r = body('_render_contract_tokens');
    expect(r).toContain('public._customer_field_defs(');
    expect(r).toContain('c.customer_facts');
  });

  it('the template check knows every field the list carries', () => {
    expect(body('_contract_template_unrendered_tokens')).toContain('= ANY(public._customer_field_keys())');
  });

  it('a value is written through the one checked door', () => {
    const core = read('supabase/functions/_shared/execute/core.ts');
    expect(core).toContain("rpc('set_customer_facts'");
    expect(read('src/components/admin/companies/CompanyCustomerFields.tsx')).toContain("rpc('set_customer_facts'");
    // Nothing writes the column around it.
    for (const f of [core, read('src/hooks/useCompanies.ts')]) expect(f).not.toMatch(/\.(?:update|insert|upsert)\(\{[^}]*customer_facts/);
  });

  it('the setting is described for an agent', () => {
    expect(SETTINGS_CATALOG.customer_fields?.module).toBe('companies');
  });

  it('the browser refuses what the database refuses', () => {
    expect(customerFieldsProblem([{ label: 'Phone', type: 'text' }])).toMatch(/already on the company/);
    expect(customerFieldsProblem([{ label: 'VAT period', type: 'choice', options: [] }])).toMatch(/options/);
    expect(customerFieldsProblem([{ label: 'Fiscal year end', type: 'date' }])).toBeNull();
    expect(customerFactProblem({ label: 'Mail', type: 'email' }, 'not-mail')).toMatch(/email/);
    expect(customerFactProblem({ label: 'Day', type: 'date' }, '2027-01-31')).toBeNull();
  });

  it('only what the business changed is stored', () => {
    const f = (o: Partial<CustomerField>): CustomerField => ({ key: 'k', label: 'K', type: 'text', required: false, standard: false, ...o });
    expect(settingFromFields([
      f({ key: 'invoice_address', standard: true }),
      f({ key: 'security_contact', standard: true, required: true }),
      f({ key: 'vat_period', label: 'VAT period', type: 'choice', options: ['Monthly'] }),
    ])).toEqual([
      { key: 'security_contact', required: true },
      { key: 'vat_period', label: 'VAT period', type: 'choice', required: false, options: ['Monthly'] },
    ]);
  });
});
