/**
 * Leveransuppgifter (Optic, 2026-12-20): a product says what each delivery of
 * it carries (an assigned IP, a gateway, a hand-over point); each customer's
 * service holds the values. One path for a person and an agent: the product's
 * schema is a column manage_product writes, the values go through
 * set_service_delivery_facts, and a required field left empty keeps the
 * service from being delivered — the row's rule, whoever delivers.
 */
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { deliveryFieldKey, deliveryFieldsProblem, deliveryFieldTraits, readDeliveryFields } from '@/lib/delivery-fields';

const read = (p: string) => readFileSync(join(process.cwd(), p), 'utf-8');
const sql = read('supabase/migrations/20261220170000_leveransuppgifter.sql');

describe('delivery fields: the browser half of the rules', () => {
  it('a key is the label, folded the way the database folds it', () => {
    expect(deliveryFieldKey('IP address')).toBe('ip_address');
    expect(deliveryFieldKey('Överlämningspunkt')).toBe('overlamningspunkt');
    expect(deliveryFieldKey(' DNS (primär) ')).toBe('dns_primar');
  });

  it('refuses what the database refuses', () => {
    expect(deliveryFieldsProblem([{ label: 'IP address', type: 'ip' }])).toBeNull();
    expect(deliveryFieldsProblem([{ label: '', type: 'text' }])).toMatch(/label/);
    expect(deliveryFieldsProblem([{ label: 'A', type: 'text' }, { label: 'a', type: 'text' }])).toMatch(/Two fields/);
    expect(deliveryFieldsProblem([{ label: 'Access', type: 'choice', options: [] }])).toMatch(/options/);
    expect(deliveryFieldsProblem([{ label: '123', type: 'text' }])).toMatch(/letter/);
  });

  it('reads an older product with no fields as none', () => {
    expect(readDeliveryFields(null)).toEqual([]);
    expect(readDeliveryFields([{ key: 'ip', label: 'IP' }, 'junk'])).toHaveLength(1);
    expect(deliveryFieldTraits({ known_at: 'order', required: true, customer_visible: true }))
      .toBe('Known when sold · required · shown to the customer');
  });
});

describe('delivery fields: the database keeps them', () => {
  it('the product schema is checked on every write', () => {
    expect(sql).toMatch(/BEFORE INSERT OR UPDATE OF delivery_fields ON public\.products/);
    expect(sql).toMatch(/type is text, number, date, ip or choice/);
  });

  it('a service with an empty required field is not delivered, whoever marks it', () => {
    expect(sql).toMatch(/BEFORE UPDATE OF status ON public\.subscriptions/);
    expect(sql).toMatch(/OLD\.status::text = 'provisioning'/);
  });

  it('the customer sees only the fields marked for them, only on their own services', () => {
    const fn = sql.slice(sql.indexOf('FUNCTION public.my_service_facts'));
    expect(fn).toMatch(/customer_visible/);
    expect(fn).toMatch(/lower\(btrim\(s\.customer_email\)\) = public\.portal_email\(\)/);
    // The values table is staff's; the portal reads through the function.
    expect(sql).toMatch(/ON public\.service_delivery_facts\s+FOR ALL TO authenticated\s+USING \(public\.can_access_module\(auth\.uid\(\), 'subscriptions'\)\)/);
  });
});

describe('delivery fields: one path for a person and an agent', () => {
  it('the skills name the functions and their parameters exactly', () => {
    const mod = read('src/lib/modules/subscriptions-module.ts');
    expect(mod).toContain("handler: 'rpc:set_service_delivery_facts'");
    expect(mod).toContain("handler: 'rpc:service_delivery_facts'");
    expect(sql).toMatch(/set_service_delivery_facts\(p_subscription_id uuid, p_facts jsonb\)/);
    expect(sql).toMatch(/service_delivery_facts\(p_subscription_id uuid\)/);
    expect(read('src/lib/modules/products-module.ts')).toMatch(/delivery_fields: \{\s*type: 'array'/);
    expect(read('supabase/functions/_shared/execute/core.ts')).toMatch(/insertData\.delivery_fields = delivery_fields/);
  });

  it('the delivery dialog saves the details before it marks the service delivered', () => {
    const dlg = read('src/components/admin/subscriptions/DeliverServiceDialog.tsx');
    expect(dlg.indexOf('saveServiceDelivery(service.id')).toBeGreaterThan(-1);
    expect(dlg.indexOf('saveServiceDelivery(service.id')).toBeLessThan(dlg.indexOf("rpc('mark_service_delivered'"));
  });

  it('the product page, the service page and the portal show them', () => {
    expect(read('src/pages/admin/ProductRecordPage.tsx')).toContain('<ProductDeliveryFields');
    expect(read('src/pages/admin/ServiceDetailPage.tsx')).toContain('<ServiceDeliveryDetails');
    expect(read('src/pages/account/MyServicesPage.tsx')).toContain("rpc('my_service_facts'");
  });
});
