/**
 * What a polymorphic reference (`entity_type` + `entity_id`, on documents,
 * SLA breaches, messages, comments …) is CALLED — "INV-2026-00042 · Acme",
 * "Kitchen renovation", "#3f2a9c1e · Anna Berg" — so a list names the thing it
 * points at, never its uuid (2026-12-24). One query per type, never per row;
 * a row the reader may not see (RLS) or that is gone is simply absent, and the
 * caller falls back to the kind in words.
 */
import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { entityLink } from '@/lib/entity-link';
import { orderNumber } from '@/lib/order-labels';

export interface EntityRef {
  label: string;
  href?: string;
}
export type EntityPair = { type: string | null | undefined; id: string | null | undefined };
type Row = Record<string, unknown> & { id: string };

const s = (v: unknown) => (typeof v === 'string' && v.trim() ? v.trim() : null);
const join = (...parts: unknown[]) => parts.map(s).filter(Boolean).join(' · ');

/** Per type: the table, the columns, and how a row is called. */
const SOURCES: Record<string, { table: string; columns: string; label: (r: Row) => string; href?: (r: Row) => string | undefined }> = {
  lead: { table: 'leads', columns: 'id, name, email', label: (r) => s(r.name) ?? s(r.email) ?? 'Contact' },
  company: { table: 'companies', columns: 'id, name', label: (r) => s(r.name) ?? 'Company' },
  deal: { table: 'deals', columns: 'id, leads(name, email)', label: (r) => {
    const lead = r.leads as { name?: string; email?: string } | null;
    return `Deal${lead ? ` · ${s(lead.name) ?? s(lead.email) ?? ''}` : ''}`.replace(/ · $/, '');
  } },
  ticket: { table: 'tickets', columns: 'id, ticket_number, subject', label: (r) => join(r.ticket_number, r.subject) || 'Ticket' },
  contract: { table: 'contracts', columns: 'id, contract_number, title', label: (r) => join(r.contract_number, r.title) || 'Agreement' },
  booking: { table: 'bookings', columns: 'id, customer_name, customer_email', label: (r) => `Booking · ${s(r.customer_name) ?? s(r.customer_email) ?? ''}`.replace(/ · $/, '') },
  order: { table: 'orders', columns: 'id, customer_name, customer_email', label: (r) => join(orderNumber(r.id), s(r.customer_name) ?? s(r.customer_email)) },
  return: { table: 'returns', columns: 'id, rma_number', label: (r) => s(r.rma_number) ?? 'Return' },
  subscription: { table: 'subscriptions', columns: 'id, product_name, customer_name, customer_email', label: (r) => join(r.product_name ?? 'Subscription', s(r.customer_name) ?? s(r.customer_email)) },
  product: { table: 'products', columns: 'id, name', label: (r) => s(r.name) ?? 'Product' },
  service_order: { table: 'service_orders', columns: 'id, order_number, title', label: (r) => join(r.order_number, r.title) || 'Service order' },
  invoice: { table: 'invoices', columns: 'id, invoice_number, customer_name', label: (r) => join(r.invoice_number ?? 'Invoice', r.customer_name) },
  quote: { table: 'quotes', columns: 'id, quote_number, customer_name', label: (r) => join(r.quote_number ?? 'Quote', r.customer_name) },
  project: { table: 'projects', columns: 'id, name', label: (r) => s(r.name) ?? 'Project' },
  page: { table: 'pages', columns: 'id, title', label: (r) => s(r.title) ?? 'Page' },
  blog_post: { table: 'blog_posts', columns: 'id, title', label: (r) => s(r.title) ?? 'Post' },
  company_contact: {
    table: 'company_contacts', columns: 'id, contact_email, company_id, companies(name)',
    label: (r) => join(r.contact_email, (r.companies as { name?: string } | null)?.name),
    href: (r) => (s(r.company_id) ? `/admin/companies/${r.company_id}` : undefined),
  },
  person: { table: 'profiles', columns: 'id, full_name, email', label: (r) => s(r.full_name) ?? s(r.email) ?? 'A former user' },
  lead_email_blast: { table: 'lead_email_blasts', columns: 'id, subject', label: (r) => s(r.subject) ?? 'Email blast' },
};
// Aliases the platform writes for the same kinds.
const ALIAS: Record<string, string> = { contact: 'lead', leads: 'lead', post: 'blog_post', blog: 'blog_post', agreement: 'contract' };
const canonical = (t: string) => ALIAS[t] ?? t;

/** A kind in words, for when the record itself cannot be read. */
export function entityKindInWords(type: string | null | undefined): string {
  if (!type) return 'Record';
  const t = canonical(type);
  const words: Record<string, string> = { lead: 'Contact', contract: 'Agreement', blog_post: 'Blog post', service_order: 'Service order', company_contact: 'Company contact' };
  return words[t] ?? t.replace(/_/g, ' ').replace(/^./, (c) => c.toUpperCase());
}

export async function readEntityNames(pairs: EntityPair[]): Promise<Record<string, EntityRef>> {
  const byType = new Map<string, Set<string>>();
  for (const p of pairs) {
    if (!p.type || !p.id) continue;
    const t = canonical(p.type);
    if (!SOURCES[t]) continue;
    byType.set(t, (byType.get(t) ?? new Set()).add(p.id));
  }
  const out: Record<string, EntityRef> = {};
  await Promise.all([...byType.entries()].map(async ([type, ids]) => {
    const src = SOURCES[type];
    const { data, error } = await (supabase.from(src.table as never) as unknown as {
      select: (c: string) => { in: (k: string, v: string[]) => Promise<{ data: Row[] | null; error: unknown }> };
    }).select(src.columns).in('id', [...ids]);
    if (error) return;
    for (const r of data ?? []) {
      out[`${type}:${r.id}`] = { label: src.label(r), href: src.href ? src.href(r) : entityLink(type, r.id) ?? undefined };
    }
  }));
  return out;
}

/** The names of many references; look one up with `nameOf(map, type, id)`. */
export function useEntityNames(pairs: EntityPair[]) {
  const key = [...new Set(pairs.filter((p) => p.type && p.id).map((p) => `${canonical(p.type!)}:${p.id}`))].sort();
  return useQuery({
    queryKey: ['entity-names', key],
    enabled: key.length > 0,
    staleTime: 60_000,
    queryFn: () => readEntityNames(key.map((k) => { const i = k.indexOf(':'); return { type: k.slice(0, i), id: k.slice(i + 1) }; })),
  });
}

export function nameOf(map: Record<string, EntityRef> | undefined, type: string | null | undefined, id: string | null | undefined): EntityRef {
  const found = type && id ? map?.[`${canonical(type)}:${id}`] : undefined;
  return found ?? { label: entityKindInWords(type), href: entityLink(type ? canonical(type) : type, id) ?? undefined };
}
