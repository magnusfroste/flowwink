/**
 * Customer fields — what the business keeps on each customer beyond the
 * company's own columns (an invoice address, a technical contact, a fiscal
 * year). The platform brings the common ones; the business adds its own in
 * `site_settings.customer_fields`. `customer_field_defs` is the one list, the
 * values are `companies.customer_facts` (written by `set_customer_facts`), and
 * every field is a token `{{counterparty.<key>}}` in a contract template. The
 * database checks all of it; this is the browser's half of the same rules.
 */
import { fieldKey } from '@/lib/slugify';

export type CustomerFieldType = 'text' | 'email' | 'phone' | 'date' | 'number' | 'choice';
export const CUSTOMER_FIELD_TYPES: CustomerFieldType[] = ['text', 'email', 'phone', 'date', 'number', 'choice'];

export interface CustomerField {
  key: string;
  label: string;
  type: CustomerFieldType;
  options?: string[];
  required: boolean;
  /** One the platform brings; it can be made required or relabelled, not removed. */
  standard: boolean;
}

/** What the business stores: its own fields, and changes to the platform's. */
export interface CustomerFieldSetting {
  key: string;
  label?: string;
  type?: CustomerFieldType;
  options?: string[];
  required?: boolean;
}

/** The company already fills these: `{{counterparty.phone}}` is its phone. */
export const RESERVED_CUSTOMER_FIELD_KEYS = ['name', 'email', 'org_number', 'address', 'contact', 'phone'];

export const customerFieldKey = (label: string) => fieldKey(label, { maxLength: 40 });
export const customerFieldToken = (key: string) => `{{counterparty.${key}}}`;

export function readCustomerFields(raw: unknown): CustomerField[] {
  if (!Array.isArray(raw)) return [];
  return raw.filter((f): f is CustomerField => !!f && typeof f === 'object' && typeof (f as CustomerField).key === 'string');
}

export function readCustomerFacts(raw: unknown): Record<string, string> {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {};
  return Object.fromEntries(Object.entries(raw as Record<string, unknown>).filter(([, v]) => typeof v === 'string')) as Record<string, string>;
}

/** What is wrong with the business's list before it is saved, or null. The database says the same. */
export function customerFieldsProblem(fields: Array<{ key?: string; label: string; type: CustomerFieldType; options?: string[] }>): string | null {
  const seen = new Set<string>();
  for (const f of fields) {
    if (!f.label.trim()) return 'Every field needs a label.';
    const key = (f.key && f.key.trim()) || customerFieldKey(f.label);
    if (!/^[a-z][a-z0-9_]{0,39}$/.test(key)) return `"${f.label}" needs a label that starts with a letter.`;
    if (RESERVED_CUSTOMER_FIELD_KEYS.includes(key)) return `"${f.label}" is already on the company: ${customerFieldToken(key)} is filled.`;
    if (seen.has(key)) return `Two fields are called "${f.label}".`;
    seen.add(key);
    if (f.type === 'choice' && !(f.options ?? []).length) return `"${f.label}" is a choice and needs options.`;
  }
  return null;
}

/** A value checked as the database checks it: the problem, or null. */
export function customerFactProblem(field: Pick<CustomerField, 'label' | 'type' | 'options'>, value: string): string | null {
  const v = value.trim();
  if (!v) return null;
  if (field.type === 'email' && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(v)) return `${field.label}: not an email address.`;
  if (field.type === 'phone' && !/^\+?[0-9][0-9 ()-]{4,}$/.test(v)) return `${field.label}: not a telephone number.`;
  if (field.type === 'number' && !/^-?[0-9]+([.,][0-9]+)?$/.test(v)) return `${field.label}: not a number.`;
  if (field.type === 'date' && !/^\d{4}-\d{2}-\d{2}$/.test(v)) return `${field.label}: a date is YYYY-MM-DD.`;
  if (field.type === 'choice' && !(field.options ?? []).includes(v)) return `${field.label}: choose one of the options.`;
  return null;
}

/**
 * The business's stored list from the full one: its own fields whole, and a
 * platform field only when it is made required (the platform's are optional).
 * A platform field's label stays the platform's, in the reader's language.
 */
export function settingFromFields(fields: CustomerField[]): CustomerFieldSetting[] {
  return fields.flatMap((f): CustomerFieldSetting[] => {
    if (f.standard) return f.required ? [{ key: f.key, required: true }] : [];
    return [{ key: f.key || customerFieldKey(f.label), label: f.label.trim(), type: f.type, required: f.required,
      ...(f.type === 'choice' ? { options: f.options ?? [] } : {}) }];
  });
}
