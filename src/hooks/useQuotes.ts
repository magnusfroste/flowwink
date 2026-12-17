import { refreshDealViews } from '@/hooks/useDeals';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { toast } from 'sonner';
import { useAuth } from '@/hooks/useAuth';
import { computeInvoiceTotals, type InvoiceLineItem, type InvoiceLead } from '@/hooks/useInvoices';
import { applyPricelistToLineItems } from '@/lib/pricelist-resolver';
import {
  canConvertQuoteToInvoice,
  resolveQuoteLines,
  type QuoteItemRow,
} from '@/lib/quote-lines';

export type QuoteStatus = 'draft' | 'sent' | 'accepted' | 'rejected' | 'expired';

export interface Quote {
  id: string;
  quote_number: string;
  lead_id: string | null;
  deal_id: string | null;
  invoice_id: string | null;
  status: QuoteStatus;
  line_items: InvoiceLineItem[];
  subtotal_cents: number;
  tax_rate: number;
  tax_cents: number;
  total_cents: number;
  currency: string;
  valid_until: string | null;
  /** Recurring-value model: default binding term (months) for recurring lines
   *  that don't set their own — "this offer is for 3 years" in one place, from
   *  which each recurring line's TCV is derived. */
  default_term_months?: number | null;
  /** Prepayment percentage (1-100) for sign-and-pay: public Pay-now charges only this share. NULL = full amount. */
  prepayment_pct?: number | null;
  /** Stamped when the quote's invoice received its first online payment (sign-and-pay). */
  paid_at?: string | null;
  notes: string | null;
  sent_at: string | null;
  accepted_at: string | null;
  rejected_at: string | null;
  created_by: string | null;
  owner_id?: string | null;
  created_at: string;
  updated_at: string;
  /** The quote's own customer — what an agent or the API writes when there is no lead (manage_quote customer_name). */
  customer_name?: string | null;
  customer_email?: string | null;
  customer_company?: string | null;
  title?: string | null;
  /** A few words above the lines, and the terms the customer accepts — both drawn on the public quote page. */
  intro_text?: string | null;
  terms_text?: string | null;
  leads: InvoiceLead | null;
  /** The company the quote belongs to (quotes.company_id) — the one its agreement takes org number and address from. */
  company?: { name: string } | null;
}

// The lead when there is one, else the quote's own customer columns: a quote
// made by an agent or the API with customer_name and no lead used to read "—"
// in the list (found by qa:process-views, 2026-11-09).
export function getQuoteCustomerName(q: Quote): string {
  return q.leads?.name || q.customer_name || '—';
}

export function getQuoteCustomerEmail(q: Quote): string {
  return q.leads?.email || q.customer_email || '';
}

export function getQuoteCompanyName(q: Quote): string | null {
  return q.company?.name || q.leads?.companies?.name || q.customer_company || null;
}

/**
 * Who an agreement drafted from the quote is with: the company when the
 * customer is one, else the person. The agreement's org number and address are
 * the company's, so the contact's name beside them named the wrong party
 * (optic's order, 2026-12-15).
 */
export function getQuoteCounterparty(q: Quote): { name: string; email: string } {
  return {
    name: getQuoteCompanyName(q) || q.leads?.name || q.customer_name || '',
    email: getQuoteCustomerEmail(q),
  };
}

const QUOTE_SELECT = '*, leads(id, name, email, company_id, companies(name)), company:companies!quotes_company_id_fkey(name)';

export function useQuotes(statusFilter?: QuoteStatus) {
  return useQuery({
    queryKey: ['quotes', statusFilter],
    queryFn: async () => {
      let query = supabase
        .from('quotes')
        .select(QUOTE_SELECT)
        .order('created_at', { ascending: false });

      if (statusFilter) {
        query = query.eq('status', statusFilter);
      }

      const { data, error } = await query;
      if (error) throw error;
      return (data || []) as unknown as Quote[];
    },
  });
}

export function useQuote(id: string | undefined) {
  return useQuery({
    queryKey: ['quote', id],
    queryFn: async () => {
      if (!id) return null;
      const { data, error } = await supabase
        .from('quotes')
        .select(QUOTE_SELECT)
        .eq('id', id)
        .single();
      if (error) throw error;
      return data as unknown as Quote;
    },
    enabled: !!id,
  });
}

/**
 * The OTHER place a quote's lines can live: the `quote_items` table, which the
 * MCP/agent path writes and the `recalc_quote_totals` trigger totals from. The
 * admin sheet must read this before it dares recompute anything — see
 * `src/lib/quote-lines.ts` for the incident this exists for.
 */
export function useQuoteItems(quoteId: string | undefined) {
  return useQuery({
    queryKey: ['quote-items', quoteId],
    queryFn: async () => {
      if (!quoteId) return [] as QuoteItemRow[];
      const { data, error } = await supabase
        .from('quote_items')
        .select('id, description, quantity, unit_price_cents, discount_pct, product_id, variant_id, position, is_optional, selected_by_customer, products(type, billing_interval)')
        .eq('quote_id', quoteId)
        .order('position');
      // A failed read must NOT look like "this quote has no lines" — throw so
      // the caller sees `unknown`, not an empty array.
      if (error) throw error;
      return (data || []) as unknown as QuoteItemRow[];
    },
    enabled: !!quoteId,
  });
}

export function useCreateQuote() {
  const queryClient = useQueryClient();
  const { user } = useAuth();

  return useMutation({
    mutationFn: async (input: {
      lead_id: string;
      line_items?: InvoiceLineItem[];
      tax_rate?: number;
      currency?: string;
      valid_until?: string;
      deal_id?: string;
      notes?: string;
    }) => {
      const taxRate = input.tax_rate ?? 0.25;

      // Fetch lead for customer info auto-fill + pricelist context
      const { data: lead } = await supabase
        .from('leads')
        .select('name, email, company_id, companies(name)')
        .eq('id', input.lead_id)
        .maybeSingle();

      // If a deal is linked and no explicit line items, seed line item from deal
      let seededItems = input.line_items;
      let currency = input.currency || undefined;
      let dealNotes: string | null = null;
      let defaultTerm: number | null = null;
      if (!seededItems && input.deal_id) {
        const { data: deal } = await supabase
          .from('deals')
          .select('value_cents, currency, notes, line_items, term_months')
          .eq('id', input.deal_id)
          .maybeSingle();
        if (deal) {
          currency = deal.currency || currency;
          dealNotes = deal.notes;
          // The quote starts as the deal: every line with its period, and the
          // contract term. Until 2026-12-16 a deal held one product and one
          // figure, so the quote got one line and the product's usual term —
          // whatever the seller had agreed on the way. A price on the deal is
          // this customer's price, not a list's; a line not priced yet (0) is
          // still open to the price list and the variant chosen on the quote.
          const dealLines = (Array.isArray(deal.line_items) ? deal.line_items : []) as unknown as InvoiceLineItem[];
          if (dealLines.length > 0) {
            seededItems = dealLines.map((line) => ({ ...line, unit_price_locked: line.unit_price_cents > 0 }));
            defaultTerm = deal.term_months ?? null;
          } else if (deal.value_cents > 0) {
            // A deal that is only an estimate: one line to rewrite, at the figure.
            seededItems = [{ description: 'Deal item', qty: 1, unit_price_cents: deal.value_cents, unit_price_locked: true }];
          }
        }
      }

      const baseItems = seededItems || [{ description: '', qty: 1, unit_price_cents: 0 }];
      const lineItems = await applyPricelistToLineItems(baseItems, {
        lead_id: input.lead_id,
        company_id: (lead as any)?.company_id ?? null,
        currency,
      });
      const totals = computeInvoiceTotals(lineItems, taxRate);

      // Gapless, race-safe quote number (atomic counter).
      const { data: quote_number, error: numErr } = await supabase
        .rpc('next_document_number', { p_kind: 'quote', p_prefix: 'QUO' });
      if (numErr || !quote_number) throw numErr ?? new Error('Could not allocate quote number');

      const { data, error } = await supabase
        .from('quotes')
        .insert({
          quote_number,
          lead_id: input.lead_id,
          line_items: lineItems as any,
          tax_rate: taxRate,
          ...totals,
          currency,
          valid_until: input.valid_until || null,
          deal_id: input.deal_id || null,
          ...(defaultTerm ? { default_term_months: defaultTerm } : {}),
          notes: input.notes || dealNotes || null,
          customer_name: lead?.name || null,
          customer_email: lead?.email || null,
          customer_company: (lead as any)?.companies?.name || null,
          created_by: user?.id || null,
        } as any)
        .select(QUOTE_SELECT)
        .single();

      if (error) throw error;
      return data as unknown as Quote;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['quotes'] });
      toast.success('Quote created');
    },
    onError: (err: Error) => toast.error(err.message),
  });
}

export function useUpdateQuote() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async ({ id, ...updates }: Partial<Quote> & { id: string }) => {
      const { leads, ...dbUpdates } = updates as any;

      let computed = {};
      if (dbUpdates.line_items || dbUpdates.tax_rate !== undefined) {
        // A tax-only update MUST recompute from the EXISTING line items — never
        // default to [] or the quote total silently zeroes (and then flows into
        // any invoice converted from it).
        const { data: current } = await supabase
          .from('quotes')
          .select('lead_id, currency, tax_rate, line_items, subtotal_cents, total_cents, leads(company_id)')
          .eq('id', id)
          .maybeSingle();

        // Last line of defence, one layer below the panel: if this quote's lines
        // live in `quote_items`, recomputing totals from the (empty) JSONB
        // column zeroes a real quote. Refuse — loudly. Fixing the caller beats
        // silently rewriting money.
        const { count: itemCount, error: itemCountErr } = await supabase
          .from('quote_items')
          .select('id', { count: 'exact', head: true })
          .eq('quote_id', id);
        if (itemCountErr) {
          throw new Error(
            `Could not read this quote's line items (${itemCountErr.message}) — nothing was saved.`
          );
        }
        if ((itemCount ?? 0) > 0) {
          throw new Error(
            "This quote's line items are stored on the quote itself (written by the agent/API path). " +
              'Edit them there — saving lines or tax rate from here would overwrite the totals with zeroes.'
          );
        }

        let lineItems = dbUpdates.line_items ?? (current as any)?.line_items ?? [];

        // No lines anywhere, but the quote claims money: that is an
        // inconsistency to investigate, not a zero to write.
        if (
          !Array.isArray(dbUpdates.line_items) &&
          (!Array.isArray(lineItems) || lineItems.length === 0) &&
          Number((current as { total_cents?: number | null } | null)?.total_cents ?? 0) !== 0
        ) {
          throw new Error(
            'This quote shows a total but has no line items to recompute from — nothing was saved.'
          );
        }
        if (dbUpdates.line_items) {
          lineItems = await applyPricelistToLineItems(lineItems, {
            lead_id: (current as any)?.lead_id ?? null,
            company_id: (current as any)?.leads?.company_id ?? null,
            currency: dbUpdates.currency || (current as any)?.currency || undefined,
          });
          dbUpdates.line_items = lineItems;
        }
        const taxRate = dbUpdates.tax_rate ?? (current as any)?.tax_rate ?? 0.25;
        computed = computeInvoiceTotals(lineItems, taxRate);
      }

      const { data, error } = await supabase
        .from('quotes')
        .update({ ...dbUpdates, ...computed } as any)
        .eq('id', id)
        .select(QUOTE_SELECT)
        .single();

      if (error) throw error;
      return data as unknown as Quote;
    },
    onSuccess: (data) => {
      queryClient.invalidateQueries({ queryKey: ['quotes'] });
      queryClient.invalidateQueries({ queryKey: ['quote', data.id] });
      if (data.deal_id) refreshDealViews(queryClient);  // its status moves the deal
      toast.success('Quote updated');
    },
    onError: (err: Error) => toast.error(err.message),
  });
}

export function useDeleteQuote() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (id: string) => {
      // RLS-denied deletes return success with 0 rows — count them or lie.
      const { data, error } = await supabase.from('quotes').delete().eq('id', id).select('id');
      if (error) throw error;
      if (!data?.length) throw new Error('Nothing was deleted — you may not have permission, or it is already gone.');
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['quotes'] });
      toast.success('Quote deleted');
    },
    onError: (err: Error) => toast.error(err.message),
  });
}

/** Convert an accepted quote into an invoice */
export function useConvertQuoteToInvoice() {
  const queryClient = useQueryClient();
  const { user } = useAuth();

  return useMutation({
    mutationFn: async (quote: Quote) => {
      // The lines may live in `quote_items` (agent/API path) instead of the
      // quotes.line_items JSONB. Copying the JSONB blindly produced an invoice
      // with NO lines and the quote's total — an empty document whose own Save
      // would then zero it. Read both, refuse when neither can be read.
      const { data: itemRows, error: itemsErr } = await supabase
        .from('quote_items')
        .select('id, description, quantity, unit_price_cents, discount_pct, product_id, position')
        .eq('quote_id', quote.id)
        .order('position');
      const resolved = resolveQuoteLines({
        itemsLoaded: !itemsErr,
        itemRows: (itemRows || []) as unknown as QuoteItemRow[],
        jsonbLines: quote.line_items,
      });
      const gate = canConvertQuoteToInvoice({
        origin: resolved.origin,
        resolvedLineCount: resolved.items.length,
        totalCents: quote.total_cents,
      });
      if (!gate.ok) throw new Error(gate.reason);
      const invoiceLines = resolved.items;

      // Gapless, race-safe invoice number (same allocator as direct invoices).
      const { data: invoice_number, error: numErr } = await supabase
        .rpc('next_document_number', { p_kind: 'invoice', p_prefix: 'INV' });
      if (numErr || !invoice_number) throw numErr ?? new Error('Could not allocate invoice number');

      // Create invoice from quote
      const { data: invoice, error: invError } = await supabase
        .from('invoices')
        .insert({
          invoice_number,
          lead_id: quote.lead_id,
          deal_id: quote.deal_id,
          customer_email: '',
          customer_name: '',
          line_items: invoiceLines as any,
          tax_rate: quote.tax_rate,
          subtotal_cents: quote.subtotal_cents,
          tax_cents: quote.tax_cents,
          total_cents: quote.total_cents,
          currency: quote.currency,
          notes: quote.notes,
          created_by: user?.id || null,
        })
        .select()
        .single();

      if (invError) throw invError;

      // Link invoice back to quote. A denied update answers 200 with 0 rows, so
      // count them — the invoice exists either way and the message must say so.
      const { data: linkedRows, error: linkError } = await supabase
        .from('quotes')
        .update({ invoice_id: invoice.id } as any)
        .eq('id', quote.id)
        .select('id');

      if (linkError) throw linkError;
      if (!linkedRows?.length) {
        throw new Error(
          `Invoice ${invoice.invoice_number} was created, but it could not be linked back to the quote — you may not have permission to update this quote.`
        );
      }

      return invoice;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['quotes'] });
      queryClient.invalidateQueries({ queryKey: ['invoices'] });
      toast.success('Invoice created from quote');
    },
    onError: (err: Error) => toast.error(err.message),
  });
}
