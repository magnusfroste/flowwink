import { useQuery } from '@tanstack/react-query';
import { formatDistanceToNow } from 'date-fns';
import { Check, Eye, FileText, Receipt, Send, Bell, X, Wallet } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import { logger } from '@/lib/logger';
import { usePlatformFormat } from '@/hooks/usePlatformFormat';
import { quoteTimeline, type QuoteMoments, type SignatureRow } from '@/lib/quote-timeline';

const ICONS = {
  created: FileText,
  sent: Send,
  viewed: Eye,
  reminded: Bell,
  accepted: Check,
  rejected: X,
  converted: Receipt,
  paid: Wallet,
} as const;

/**
 * What happened with a quote, newest first — the first section of its
 * Activity panel (Magnus 2026-12-14: the contact's pattern on every record).
 * The moments are the quote's own stamps (sent, viewed, accepted …); who
 * signed and what they wrote come from quote_signatures, the evidence the
 * public page records.
 */
export function QuoteTimeline({ quote }: { quote: QuoteMoments & { id: string } }) {
  const { formatDateTime } = usePlatformFormat();
  const { data: signatures = [] } = useQuery({
    queryKey: ['quote-signatures', quote.id],
    staleTime: 60_000,
    queryFn: async (): Promise<SignatureRow[]> => {
      const { data, error } = await supabase
        .from('quote_signatures')
        .select('action, signer_name, signer_email, comment, created_at')
        .eq('quote_id', quote.id)
        .order('created_at', { ascending: false });
      if (error) {
        logger.warn('[quote-timeline] signatures not read', error.message);
        return [];
      }
      return (data ?? []) as SignatureRow[];
    },
  });

  const events = quoteTimeline(quote, signatures);
  return (
    <ul className="space-y-3">
      {events.map((e) => {
        const Icon = ICONS[e.kind];
        return (
          <li key={`${e.kind}-${e.at}`} className="flex items-start gap-2.5 text-[13px]">
            <Icon className="mt-0.5 h-3.5 w-3.5 shrink-0 text-muted-foreground" />
            <div className="min-w-0">
              <p className="leading-snug">{e.label}</p>
              {e.detail && <p className="mt-0.5 text-xs text-muted-foreground">“{e.detail}”</p>}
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
