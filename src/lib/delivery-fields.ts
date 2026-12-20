/**
 * Delivery fields — what each delivery of a product carries (an assigned IP,
 * a gateway, a hand-over point). The product manager defines the fields on the
 * product (`products.delivery_fields`); each customer's service holds the
 * values (`service_delivery_facts`, written by `set_service_delivery_facts`).
 * The database checks both; this is the browser's half of the same rules.
 */
import { fieldKey } from '@/lib/slugify';
import { productsInLanguage } from '../../supabase/functions/_shared/i18n/product-language';
import type { OverlayRow } from '../../supabase/functions/_shared/i18n/resolve-page';

export type DeliveryFieldType = 'text' | 'number' | 'date' | 'ip' | 'choice';
export type DeliveryFieldKnownAt = 'order' | 'delivery';

export interface DeliveryField {
  key: string;
  label: string;
  type: DeliveryFieldType;
  options?: string[];
  known_at: DeliveryFieldKnownAt;
  required: boolean;
  customer_visible: boolean;
}

/** A field of a service, with its value (service_delivery_facts). */
export interface DeliveryFieldValue extends DeliveryField {
  value: string | null;
}

export interface ServiceDelivery {
  subscription_id: string;
  product_id: string | null;
  product_name: string | null;
  fields: DeliveryFieldValue[];
  missing_for_delivery: string[];
  no_longer_on_product: Record<string, string>;
  updated_at: string | null;
}

export const DELIVERY_FIELD_TYPES: Array<{ value: DeliveryFieldType; label: string }> = [
  { value: 'text', label: 'Text' },
  { value: 'ip', label: 'IP address or network' },
  { value: 'number', label: 'Number' },
  { value: 'date', label: 'Date' },
  { value: 'choice', label: 'Choice' },
];

/** The key a label gets when none is given ("IP address" → ip_address). Sent with the field, so the database's own fallback is not needed. */
export function deliveryFieldKey(label: string): string {
  return fieldKey(label, { maxLength: 40 });
}

/** A product's fields as stored, read defensively (an older row has none). */
export function readDeliveryFields(raw: unknown): DeliveryField[] {
  if (!Array.isArray(raw)) return [];
  return raw.filter((f): f is DeliveryField => !!f && typeof f === 'object' && typeof (f as DeliveryField).key === 'string');
}

/** What is wrong with a schema before it is saved, or null. The database says the same. */
export function deliveryFieldsProblem(fields: Array<Pick<DeliveryField, 'label' | 'type' | 'options'> & { key?: string }>): string | null {
  const seen = new Set<string>();
  for (const f of fields) {
    if (!f.label.trim()) return 'Every field needs a label.';
    const key = (f.key && f.key.trim()) || deliveryFieldKey(f.label);
    if (!/^[a-z][a-z0-9_]{0,39}$/.test(key)) return `"${f.label}" needs a label that starts with a letter.`;
    if (seen.has(key)) return `Two fields are called "${f.label}".`;
    seen.add(key);
    if (f.type === 'choice' && !(f.options ?? []).some((o) => o.trim())) return `"${f.label}" is a choice and needs options.`;
  }
  return null;
}

/** "Known at order · required · shown to the customer" — one line under a field. */
export function deliveryFieldTraits(f: Pick<DeliveryField, 'known_at' | 'required' | 'customer_visible'>): string {
  return [
    f.known_at === 'order' ? 'Known when sold' : 'Set at delivery',
    f.required ? 'required' : null,
    f.customer_visible ? 'shown to the customer' : null,
  ].filter(Boolean).join(' · ');
}

/** One delivery detail as the customer portal shows it (my_service_facts). */
export interface CustomerDeliveryFact {
  key: string;
  label: string;
  type: string;
  value: string;
  options?: string[];
}

/** A service's details as my_service_facts answers them: written in the product's language. */
export interface CustomerServiceFacts {
  subscription_id: string;
  product_id: string;
  product_locale: string | null;
  fields: CustomerDeliveryFact[];
}

/**
 * The customer's details in their language: each label (and the chosen value
 * of a choice field) from the product's published overlay, the text as written
 * where a unit is not translated — the product rule (page-translations.md §10).
 * Keys and the values typed in (an IP address) are facts and are never touched.
 */
export function customerFactsInLanguage(
  rows: CustomerServiceFacts[],
  lang: string | null,
  overlays: Array<OverlayRow & { entity_id: string }>,
  defaultLanguage: string,
): Map<string, CustomerDeliveryFact[]> {
  const out = new Map<string, CustomerDeliveryFact[]>();
  for (const r of rows) {
    const source = { id: r.product_id, locale: r.product_locale, delivery_fields: r.fields.map((f) => ({ key: f.key, label: f.label, options: f.options })) };
    const [shown] = productsInLanguage([source], lang, overlays, defaultLanguage);
    const translated = shown?.product.delivery_fields ?? source.delivery_fields;
    out.set(r.subscription_id, r.fields.map((f, i) => {
      const t = translated[i];
      const at = f.type === 'choice' && Array.isArray(f.options) ? f.options.indexOf(f.value) : -1;
      const value = at >= 0 && Array.isArray(t?.options) && typeof t.options[at] === 'string' ? t.options[at] : f.value;
      return { ...f, label: t?.label || f.label, value };
    }));
  }
  return out;
}
