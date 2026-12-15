import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { useToast } from '@/hooks/use-toast';

export interface Contract {
  id: string;
  title: string;
  contract_type: 'service' | 'nda' | 'employment' | 'lease' | 'other';
  status: 'draft' | 'pending_signature' | 'active' | 'expired' | 'terminated';
  counterparty_name: string;
  counterparty_email: string | null;
  start_date: string | null;
  end_date: string | null;
  renewal_type: 'none' | 'auto' | 'manual';
  renewal_notice_days: number | null;
  value_cents: number;
  currency: string;
  file_url: string | null;
  notes: string | null;
  signed_at: string | null;
  terminated_at: string | null;
  created_by: string | null;
  created_at: string;
  updated_at: string;
  /** AGR-YYYY-NNNNN, assigned on insert. Null only on rows predating the series. */
  contract_number: string | null;
  /** Recurring-value model: what the agreement bills per period, inherited from
   *  the quote's recurring lines. create_subscription_from_contract reads these
   *  to give the born service its amount and interval. */
  billing_amount_cents?: number | null;
  billing_interval?: string | null;
  /** The quote this was drafted from, when there was one. */
  quote_id: string | null;
  /** Joined, not stored — the quote's own number, for showing the origin. */
  quotes?: { quote_number: string | null } | null;
}

export interface ContractDocument {
  id: string;
  contract_id: string;
  file_name: string;
  file_url: string;
  file_type: string;
  version: number;
  uploaded_by: string | null;
  created_at: string;
}

export function useContracts(statusFilter?: string) {
  return useQuery({
    queryKey: ['contracts', statusFilter],
    queryFn: async () => {
      let query = supabase
        .from('contracts')
        // The quote is joined so a contract can show where it came from. Before
        // `quote_id` existed the origin lived only as prose in the title.
        .select('*, quotes(quote_number)')
        .order('updated_at', { ascending: false });
      if (statusFilter && statusFilter !== 'all') {
        query = query.eq('status', statusFilter as 'draft' | 'pending_signature' | 'active' | 'expired' | 'terminated');
      }
      const { data, error } = await query;
      if (error) throw error;
      return data as unknown as Contract[];
    },
  });
}

export function useCreateContract() {
  const qc = useQueryClient();
  const { toast } = useToast();

  return useMutation({
    mutationFn: async (input: Partial<Contract>) => {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) throw new Error('Not authenticated');

      const { data, error } = await supabase
        .from('contracts')
        .insert([{
          title: input.title || 'New Contract',
          contract_type: input.contract_type || 'service',
          status: input.status || 'draft',
          counterparty_name: input.counterparty_name || '',
          counterparty_email: input.counterparty_email || null,
          start_date: input.start_date || null,
          end_date: input.end_date || null,
          renewal_type: input.renewal_type || 'none',
          renewal_notice_days: input.renewal_notice_days ?? 30,
          value_cents: input.value_cents || 0,
          currency: input.currency || undefined,
          notes: input.notes || null,
          // Recurring-value model: billing terms inherited from a quote's
          // recurring lines travel into the agreement (nullable — one-time
          // contracts leave them unset).
          billing_amount_cents: input.billing_amount_cents ?? null,
          billing_interval: input.billing_interval ?? null,
          quote_id: input.quote_id ?? null,
          created_by: user.id,
        }])
        .select()
        .single();
      if (error) throw error;
      return data;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['contracts'] });
      toast({ title: 'Contract created' });
    },
    onError: (err: Error) => {
      toast({ title: 'Error', description: err.message, variant: 'destructive' });
    },
  });
}

export function useUpdateContract() {
  const qc = useQueryClient();
  const { toast } = useToast();

  return useMutation({
    mutationFn: async ({ id, ...updates }: Partial<Contract> & { id: string }) => {
      const { data, error } = await supabase
        .from('contracts')
        .update(updates)
        .eq('id', id)
        .select()
        .single();
      if (error) throw error;
      return data;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['contracts'] });
      toast({ title: 'Contract updated' });
    },
    onError: (err: Error) => {
      toast({ title: 'Error', description: err.message, variant: 'destructive' });
    },
  });
}

export function useDeleteContract() {
  const qc = useQueryClient();
  const { toast } = useToast();

  return useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from('contracts').delete().eq('id', id);
      if (error) throw error;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['contracts'] });
      toast({ title: 'Contract deleted' });
    },
    onError: (err: Error) => {
      toast({ title: 'Error', description: err.message, variant: 'destructive' });
    },
  });
}

// Contracts expiring within N days
export function useExpiringContracts(days = 30) {
  return useQuery({
    queryKey: ['contracts-expiring', days],
    queryFn: async () => {
      const futureDate = new Date();
      futureDate.setDate(futureDate.getDate() + days);
      const { data, error } = await supabase
        .from('contracts')
        .select('*')
        .eq('status', 'active')
        .not('end_date', 'is', null)
        .lte('end_date', futureDate.toISOString().slice(0, 10))
        .order('end_date');
      if (error) throw error;
      return data as unknown as Contract[];
    },
  });
}
