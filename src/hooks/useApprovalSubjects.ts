/**
 * The facts an approver needs to know WHICH record a request is about: its
 * number and who it concerns, read per type in one query each. A read the
 * approver may not make (RLS) or a record that is gone leaves the request
 * with its kind in words — never a uuid. See src/lib/approval-subject.ts.
 */
import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import type { SubjectFacts } from '@/lib/approval-subject';

type Req = { entity_type: string; entity_id: string };
type Facts = Record<string, SubjectFacts>;

async function rows<T>(table: string, columns: string, ids: string[]): Promise<T[]> {
  if (ids.length === 0) return [];
  // The table name is one of the literals below; the client's types do not
  // follow a variable, hence the cast.
  const { data, error } = await (supabase.from(table as never) as unknown as {
    select: (c: string) => { in: (k: string, v: string[]) => Promise<{ data: T[] | null; error: unknown }> };
  })
    .select(columns)
    .in('id', ids);
  return error ? [] : (data ?? []);
}

async function names(table: 'vendors' | 'profiles', column: 'name' | 'full_name', ids: string[]) {
  const found = await rows<Record<string, string | null>>(table, `id, ${column}`, [...new Set(ids.filter(Boolean))]);
  return new Map(found.map((r) => [r.id as string, r[column] ?? null]));
}

export async function readApprovalSubjects(requests: Req[]): Promise<Facts> {
  const idsOf = (type: string) => [...new Set(requests.filter((r) => r.entity_type === type).map((r) => r.entity_id))];
  const facts: Facts = {};

  const [pos, bills, expenses, vouchers, invoices, quotes, contracts] = await Promise.all([
    rows<{ id: string; po_number: string; vendor_id: string }>('purchase_orders', 'id, po_number, vendor_id', idsOf('purchase_order')),
    rows<{ id: string; invoice_number: string; vendor_id: string }>('vendor_invoices', 'id, invoice_number, vendor_id', idsOf('vendor_invoice')),
    rows<{ id: string; period: string; user_id: string }>('expense_reports', 'id, period, user_id', idsOf('expense_report')),
    rows<{ id: string; voucher_number: number | null; description: string }>('journal_entries', 'id, voucher_number, description', idsOf('journal_entry')),
    rows<{ id: string; invoice_number: string; customer_name: string | null }>('invoices', 'id, invoice_number, customer_name', idsOf('invoice')),
    rows<{ id: string; quote_number: string; customer_name: string | null }>('quotes', 'id, quote_number, customer_name', idsOf('quote')),
    rows<{ id: string; title: string; counterparty_name: string }>('contracts', 'id, title, counterparty_name', idsOf('contract')),
  ]);

  const [vendors, people] = await Promise.all([
    names('vendors', 'name', [...pos, ...bills].map((r) => r.vendor_id)),
    names('profiles', 'full_name', expenses.map((r) => r.user_id)),
  ]);

  for (const r of pos) facts[r.id] = { number: r.po_number, party: vendors.get(r.vendor_id) };
  for (const r of bills) facts[r.id] = { number: r.invoice_number, party: vendors.get(r.vendor_id) };
  for (const r of expenses) facts[r.id] = { number: r.period, party: people.get(r.user_id) };
  for (const r of vouchers) facts[r.id] = { number: r.voucher_number, title: r.description, party: r.voucher_number != null ? r.description : null };
  for (const r of invoices) facts[r.id] = { number: r.invoice_number, party: r.customer_name };
  for (const r of quotes) facts[r.id] = { number: r.quote_number, party: r.customer_name };
  for (const r of contracts) facts[r.id] = { title: r.title, party: r.counterparty_name };
  return facts;
}

export function useApprovalSubjects(requests: Req[] | undefined) {
  const key = (requests ?? []).map((r) => `${r.entity_type}:${r.entity_id}`).sort().join(',');
  return useQuery({
    queryKey: ['approvals', 'subjects', key],
    enabled: !!requests && requests.length > 0,
    queryFn: () => readApprovalSubjects(requests ?? []),
    staleTime: 60_000,
  });
}
