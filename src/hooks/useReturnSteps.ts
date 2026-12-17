import { useMutation, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { supabase } from '@/integrations/supabase/client';

/** Approve and receive — the two steps that need no form. */
export function useReturnSteps() {
  const qc = useQueryClient();
  const approve = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.rpc('approve_return', { p_return_id: id });
      if (error) throw error;
    },
    onSuccess: () => { qc.invalidateQueries({ queryKey: ['returns'] }); toast.success('Return approved'); },
    onError: (e: Error) => toast.error(e.message),
  });
  const receive = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.rpc('receive_return', { p_return_id: id });
      if (error) throw error;
    },
    onSuccess: () => { qc.invalidateQueries({ queryKey: ['returns'] }); toast.success('Return received & restocked'); },
    onError: (e: Error) => toast.error(e.message),
  });
  return { approve, receive };
}
