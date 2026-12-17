import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { supabase } from '@/integrations/supabase/client';
import { readInvoiceReminderSettings, type InvoiceReminderSettings } from '@/lib/reminder-plan';

const SETTINGS_KEY = 'invoice_reminders';

/** The reminder plan of invoices that belong to no agreement. Nothing stored = on, 7 and 14 days after the due date. */
export function useInvoiceReminderSettings() {
  return useQuery({
    queryKey: ['site_settings', SETTINGS_KEY],
    queryFn: async (): Promise<InvoiceReminderSettings> => {
      const { data, error } = await supabase.from('site_settings').select('value').eq('key', SETTINGS_KEY).maybeSingle();
      if (error) throw new Error(error.message);
      return readInvoiceReminderSettings(data?.value);
    },
  });
}

export function useUpdateInvoiceReminderSettings() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (next: InvoiceReminderSettings) => {
      const { error } = await supabase.from('site_settings')
        .upsert({ key: SETTINGS_KEY, value: next as never }, { onConflict: 'key' });
      if (error) throw new Error(error.message);
    },
    onSuccess: () => { qc.invalidateQueries({ queryKey: ['site_settings', SETTINGS_KEY] }); toast.success('Payment reminders saved'); },
    onError: (e: Error) => toast.error(e.message),
  });
}
