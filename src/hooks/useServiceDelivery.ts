import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import type { ServiceDelivery } from '@/lib/delivery-fields';

/** A service's delivery details: its product's fields with this customer's values. */
export function useServiceDelivery(subscriptionId: string | undefined, enabled = true) {
  return useQuery({
    queryKey: ['service-delivery', subscriptionId],
    enabled: !!subscriptionId && enabled,
    queryFn: async () => {
      const { data, error } = await supabase.rpc('service_delivery_facts' as never, { p_subscription_id: subscriptionId } as never);
      if (error) throw error;
      return data as unknown as ServiceDelivery;
    },
  });
}

/** Save values (merged; an empty value clears its field). Answers the service's details as they now are. */
export async function saveServiceDelivery(subscriptionId: string, facts: Record<string, string>): Promise<ServiceDelivery> {
  const { data, error } = await supabase.rpc('set_service_delivery_facts' as never, {
    p_subscription_id: subscriptionId, p_facts: facts,
  } as never);
  if (error) throw error;
  return data as unknown as ServiceDelivery;
}
