import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { readCustomerFields, type CustomerField } from '@/lib/customer-fields';

/** The customer fields: the platform's and the business's own, in the site's language. */
export function useCustomerFields() {
  return useQuery({
    queryKey: ['customer-fields'],
    queryFn: async (): Promise<CustomerField[]> => {
      const { data, error } = await supabase.rpc('customer_field_defs', {});
      if (error) throw error;
      return readCustomerFields(data);
    },
    staleTime: 60_000,
  });
}
