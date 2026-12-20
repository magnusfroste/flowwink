import { describe, expect, it } from 'vitest';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { collectProductUnits, unitHash } from '../../../supabase/functions/_shared/i18n/translation-units';
import { customerFactsInLanguage, type CustomerServiceFacts } from '@/lib/delivery-fields';

/**
 * A delivery field's label and choices are the product's text: written once in
 * the product's language, translated into its overlay, shown to the customer
 * in theirs. Keys and typed-in values are facts and stay as they are.
 */

const fields = [
  { key: 'ip_address', label: 'IP-adress', type: 'ip' },
  { key: 'access', label: 'Anslutning', type: 'choice', options: ['Fiber', 'Koppar'] },
];

describe('delivery fields are translation units of their product', () => {
  it('each label and choice is a unit keyed by the field key', () => {
    const units = collectProductUnits({ name: 'Internet', description: null, delivery_fields: fields });
    expect(units.map((u) => u.unit)).toEqual([
      'product.name',
      'product.delivery_field.ip_address',
      'product.delivery_field.access',
      'product.delivery_field.access.option.0',
      'product.delivery_field.access.option.1',
    ]);
    expect(units.find((u) => u.unit === 'product.delivery_field.access.option.1')?.path).toEqual(['delivery_fields', 1, 'options', 1]);
  });

  it('a category carries none', () => {
    const units = collectProductUnits({ name: 'Net', delivery_fields: fields }, 'category');
    expect(units.map((u) => u.unit)).toEqual(['category.name']);
  });

  it('every reader of a product as a translation source loads its delivery fields', () => {
    const root = join(__dirname, '../../../supabase/functions/_shared/handlers');
    expect(readFileSync(join(root, 'content-overlay.ts'), 'utf8')).toMatch(/product: 'id, name, description, delivery_fields,/);
    expect(readFileSync(join(root, 'page-translations.ts'), 'utf8')).toMatch(/'id, name, description, delivery_fields, locale'/);
    const panel = readFileSync(join(__dirname, '../../components/admin/products/ProductTranslationsPanel.tsx'), 'utf8');
    expect(panel).toMatch(/delivery_fields: deliveryFields/);
  });

  it('a changed field re-translates the product like a changed name', () => {
    const core = readFileSync(join(__dirname, '../../../supabase/functions/_shared/execute/core.ts'), 'utf8');
    expect(core).toMatch(/'description' in updateData \|\| 'delivery_fields' in updateData/);
  });
});

describe('the customer reads their delivery in their language', () => {
  const rows: CustomerServiceFacts[] = [{
    subscription_id: 's1',
    product_id: 'p1',
    product_locale: 'sv',
    fields: [
      { key: 'ip_address', label: 'IP-adress', type: 'ip', value: '10.0.0.1' },
      { key: 'access', label: 'Anslutning', type: 'choice', value: 'Koppar', options: ['Fiber', 'Koppar'] },
    ],
  }];
  const entry = (text: string, source: string) => ({ text, source_hash: unitHash(source) });
  const overlay = {
    entity_id: 'p1', locale: 'en', status: 'published', slug: null,
    strings: {
      'product.delivery_field.ip_address': entry('IP address', 'IP-adress'),
      'product.delivery_field.access.option.1': entry('Copper', 'Koppar'),
    },
  };

  it('labels and a chosen option come from the overlay; a typed value stays', () => {
    const [ip, access] = customerFactsInLanguage(rows, 'en', [overlay], 'sv').get('s1')!;
    expect(ip).toMatchObject({ label: 'IP address', value: '10.0.0.1' });
    // The label was not translated: shown as written.
    expect(access).toMatchObject({ label: 'Anslutning', value: 'Copper' });
  });

  it("in the product's own language nothing changes", () => {
    const [ip, access] = customerFactsInLanguage(rows, 'sv', [overlay], 'sv').get('s1')!;
    expect(ip.label).toBe('IP-adress');
    expect(access.value).toBe('Koppar');
  });

  it('without an overlay the text is shown as written', () => {
    const [ip] = customerFactsInLanguage(rows, 'en', [], 'sv').get('s1')!;
    expect(ip.label).toBe('IP-adress');
  });
});

describe('a key from a label keeps its first letter', () => {
  it('the latest definition lower-cases before mapping å/ä/ö', () => {
    const dir = join(__dirname, '../../../supabase/migrations');
    const files = readdirSync(dir).filter((f) => f.endsWith('.sql')).sort();
    const last = [...files].reverse().find((f) => readFileSync(join(dir, f), 'utf8').includes('FUNCTION public._normalize_delivery_fields'))!;
    const sql = readFileSync(join(dir, last), 'utf8');
    expect(sql).toContain("translate(lower(f->>'label'), 'åäöéü', 'aaoeu')");
  });
});
