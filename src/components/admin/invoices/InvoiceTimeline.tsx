import { useQuery } from '@tanstack/react-query';
import { formatDistanceToNow } from 'date-fns';
import { Bell, Eye, FileMinus, FileText, Send, Wallet, X, Banknote } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import { logger } from '@/lib/logger';
import { usePlatformFormat } from '@/hooks/usePlatformFormat';
import {
  invoiceTimeline, type CreditNoteRow, type InvoiceMoments, type PaymentRow, type ReminderRow,
} from '@/lib/invoice-timeline';

const ICONS = {
  created: FileText,
  sent: Send,
  viewed: Eye,
  reminded: Bell,
  payment: Banknote,
  paid: Wallet,
  credited: FileMinus,
  cancelled: X,
} as const;

/**
 * What happened with an invoice, newest first — the first section of its
 * Activity panel (Magnus 2026-12-14: the contact's pattern on every record).
 * Payments come from the audit log `record_invoice_payment` writes (admins
 * may read it; anyone else still sees the day it was paid), reminders from
 * `contract_invoice_reminders`. A read that is refused is an empty list,
 * never an error on the page.
 */
export function InvoiceTimeline({
  invoice,
  currency,
  creditNotes,
}: {
  invoice: InvoiceMoments & { id: string };
  currency?: string | null;
  creditNotes: CreditNoteRow[];
}) {
  const { formatDateTime, formatCurrency } = usePlatformFormat();

  const { data: payments = [] } = useQuery({
    queryKey: ['invoice-payments-log', invoice.id],
    staleTime: 60_000,
    queryFn: async (): Promise<PaymentRow[]> => {
      const { data, error } = await supabase
        .from('audit_logs')
        .select('created_at, metadata')
        .eq('entity_type', 'invoice')
        .eq('entity_id', invoice.id)
        .eq('action', 'invoice.payment_recorded')
        .order('created_at', { ascending: false });
      if (error) {
        logger.warn('[invoice-timeline] payments not read', error.message);
        return [];
      }
      return (data ?? []).map((r) => {
        const m = (r.metadata ?? {}) as { amount_cents?: number; method?: string; fully_paid?: boolean };
        return { created_at: r.created_at, amount_cents: Number(m.amount_cents ?? 0), method: m.method ?? null, fully_paid: !!m.fully_paid };
      });
    },
  });

  const { data: reminders = [] } = useQuery({
    queryKey: ['invoice-reminders', invoice.id],
    staleTime: 60_000,
    queryFn: async (): Promise<ReminderRow[]> => {
      const { data, error } = await supabase
        .from('contract_invoice_reminders')
        .select('sent_at, offset_days, recipient')
        .eq('invoice_id', invoice.id)
        // Claimed before the mail, settled after: only what went out is a moment.
        .eq('status', 'sent');
      if (error) {
        logger.warn('[invoice-timeline] reminders not read', error.message);
        return [];
      }
      return (data ?? []) as ReminderRow[];
    },
  });

  const events = invoiceTimeline(invoice, { payments, reminders, creditNotes });
  return (
    <ul className="space-y-3">
      {events.map((e) => {
        const Icon = ICONS[e.kind];
        return (
          <li key={`${e.kind}-${e.at}`} className="flex items-start gap-2.5 text-[13px]">
            <Icon className="mt-0.5 h-3.5 w-3.5 shrink-0 text-muted-foreground" />
            <div className="min-w-0 flex-1">
              <p className="flex items-baseline justify-between gap-2 leading-snug">
                <span>{e.label}</span>
                {e.amount_cents !== undefined && (
                  <span className="shrink-0 font-mono text-xs">{formatCurrency(e.amount_cents, currency ?? undefined)}</span>
                )}
              </p>
              {e.detail && <p className="mt-0.5 text-xs text-muted-foreground">{e.detail.replace(/_/g, ' ')}</p>}
              <p
                className="text-xs text-muted-foreground"
                title={formatDateTime(e.at, { year: 'numeric', month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })}
              >
                {formatDistanceToNow(new Date(e.at), { addSuffix: true })}
              </p>
            </div>
          </li>
        );
      })}
    </ul>
  );
}
