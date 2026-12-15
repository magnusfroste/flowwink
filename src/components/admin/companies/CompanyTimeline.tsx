import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { formatDistanceToNow } from 'date-fns';
import { Building2, Sparkles, UserPlus, Microscope, Target, Send, Check, X, Receipt, Banknote, FileSignature, Ban } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import { logger } from '@/lib/logger';
import { usePlatformFormat } from '@/hooks/usePlatformFormat';
import { useCompanyLeads } from '@/hooks/useCompanies';
import { useCompanyResearch } from '@/hooks/useEntityActivities';
import { useActiveModules, moduleShown } from '@/lib/module-visibility';
import {
  companyTimeline,
  type CompanyMoments,
  type CompanyQuoteRow,
  type CompanyInvoiceRow,
  type CompanyContractRow,
} from '@/lib/company-timeline';

const ICONS = {
  created: Building2,
  enriched: Sparkles,
  contact: UserPlus,
  research: Microscope,
  fit: Target,
  quote_sent: Send,
  quote_accepted: Check,
  quote_declined: X,
  invoice_sent: Receipt,
  invoice_paid: Banknote,
  contract_sent: FileSignature,
  contract_signed: Check,
  contract_terminated: Ban,
} as const;

/** One module's rows for the company — none when the module is off or the reader may not see them. */
function useHeld<T>(table: 'quotes' | 'invoices' | 'contracts', columns: string, companyId: string, on: boolean) {
  return useQuery({
    queryKey: ['company-timeline', table, companyId],
    enabled: on,
    staleTime: 60_000,
    queryFn: async (): Promise<T[]> => {
      const { data, error } = await supabase
        .from(table)
        .select(columns)
        .eq('company_id', companyId)
        .order('created_at', { ascending: false })
        .limit(20);
      if (error) {
        logger.warn(`[company-timeline] ${table} not read`, error.message);
        return [];
      }
      return (data ?? []) as unknown as T[];
    },
  });
}

/**
 * What happened with a company, newest first — the first section of its
 * Activity panel (the contact's pattern on every record, Magnus 2026-12-14).
 * The people and the research are the page's own queries (same keys, no
 * second fetch); quotes, invoices and agreements are read here, each only
 * when its module is on.
 */
export function CompanyTimeline({ company }: { company: CompanyMoments & { id: string } }) {
  const { formatDateTime } = usePlatformFormat();
  const active = useActiveModules();
  const { data: contacts = [] } = useCompanyLeads(company.id);
  const { data: research = [] } = useCompanyResearch(company.id);
  const quotesOn = moduleShown('quotes', active);
  const invoicesOn = moduleShown('invoicing', active);
  const contractsOn = moduleShown('contracts', active);
  const { data: quotes = [] } = useHeld<CompanyQuoteRow>('quotes', 'id, quote_number, title, sent_at, accepted_at, rejected_at', company.id, quotesOn);
  const { data: invoices = [] } = useHeld<CompanyInvoiceRow>('invoices', 'id, invoice_number, sent_at, paid_at', company.id, invoicesOn);
  const { data: contracts = [] } = useHeld<CompanyContractRow>('contracts', 'id, title, sent_at, signed_at, terminated_at', company.id, contractsOn);

  const events = companyTimeline(company, {
    contacts,
    research,
    quotes: quotesOn ? quotes : [],
    invoices: invoicesOn ? invoices : [],
    contracts: contractsOn ? contracts : [],
  });

  return (
    <ul className="space-y-3">
      {events.map((e, i) => {
        const Icon = ICONS[e.kind];
        return (
          <li key={`${e.kind}-${e.at}-${i}`} className="flex items-start gap-2.5 text-[13px]">
            <Icon className="mt-0.5 h-3.5 w-3.5 shrink-0 text-muted-foreground" />
            <div className="min-w-0">
              {e.href ? (
                <Link to={e.href} className="leading-snug hover:underline">{e.label}</Link>
              ) : (
                <p className="leading-snug">{e.label}</p>
              )}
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
