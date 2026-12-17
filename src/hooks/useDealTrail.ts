import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';

/** The step the facts say is next on a deal. */
export type DealNextStep =
  | 'create_quote' | 'send_quote' | 'await_answer' | 'draft_agreement'
  | 'send_agreement' | 'await_signature' | 'deliver' | 'invoicing' | 'none';

export interface DealTrailNext {
  step: DealNextStep;
  /** Why there is no step: lost, won, signed, accepted, invoiced. */
  because?: string;
  /** The quote before this one ended as: rejected | expired. */
  after?: string;
  /** With `create_quote`: the deal has lines, so the agreement can be drafted straight from it. */
  has_lines?: boolean;
  quote_id?: string;
  contract_id?: string;
  number?: string | null;
  since?: string | null;
  valid_until?: string | null;
  opened?: boolean;
  waiting?: number;
  next_invoice?: string | null;
}

export interface DealTrail {
  found: boolean;
  next: DealTrailNext;
  agreements: Array<{ id: string; number: string | null; title: string; status: string; signed_at: string | null; sent_at: string | null }>;
  services: Array<{ id: string; name: string | null; status: string; unit_amount_cents: number; interval: string | null; currency: string }>;
  invoices: Array<{ id: string; number: string; status: string; total_cents: number; currency: string; due_date: string | null; paid_at: string | null }>;
}

/**
 * A deal's chain — its agreements (on a quote, or straight from the deal), the services they
 * started, the invoices — and the next step. One read (`deal_trail`), the same
 * an agent gets; each part is listed for a role that has its module.
 */
export function useDealTrail(dealId: string | undefined) {
  return useQuery({
    queryKey: ['deal', dealId, 'trail'],
    enabled: !!dealId,
    // The chain moves on other pages (the agreement, the services) and by the
    // customer's own hand: read it on every visit to the deal, never from the
    // half minute the app otherwise keeps a read.
    staleTime: 0,
    queryFn: async (): Promise<DealTrail> => {
      const { data, error } = await supabase.rpc('deal_trail', { p_deal_id: dealId! });
      if (error) throw error;
      return data as unknown as DealTrail;
    },
  });
}
