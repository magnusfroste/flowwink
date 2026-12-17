/**
 * "Mark as delivered": the day the customer got the service, which is also the
 * day the agreement starts to invoice it. The dialog says so before it happens.
 */
import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { supabase } from '@/integrations/supabase/client';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import {
  Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { usePlatformFormat } from '@/hooks/usePlatformFormat';
import { businessToday } from '@/lib/platform-fallbacks';
import { deliveryOutcome, type DeliveryAnswer } from '@/lib/service-delivery';

/** The automation that tells the customer; the dialog says so only while it is on. */
const DELIVERY_NOTICE = 'Delivery notice to the customer';
/** A delivery day further back than this is a correction of the records, and is not mailed. */
const NEWS_DAYS = 3;

interface Props {
  service: { id: string; product_name: string | null; customer_name?: string | null; customer_email?: string | null };
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export function DeliverServiceDialog({ service, open, onOpenChange }: Props) {
  const qc = useQueryClient();
  const { formatDate } = usePlatformFormat();
  const [day, setDay] = useState(businessToday());
  const [startBilling, setStartBilling] = useState(true);
  const [saving, setSaving] = useState(false);
  const { data: noticeOn } = useQuery({
    queryKey: ['automation-enabled', DELIVERY_NOTICE],
    enabled: open,
    staleTime: 60_000,
    queryFn: async () => {
      const { data, error } = await supabase.from('agent_automations').select('enabled').eq('name', DELIVERY_NOTICE).maybeSingle();
      // Not readable for this role, or not seeded yet: the dialog promises nothing.
      if (error) return false;
      return data?.enabled === true;
    },
  });
  const daysBack = day ? Math.round((Date.parse(businessToday()) - Date.parse(day)) / 86_400_000) : 0;
  const customer = service.customer_name ?? service.customer_email ?? null;

  const deliver = async () => {
    setSaving(true);
    const { data, error } = await supabase.rpc('mark_service_delivered' as never, {
      p_subscription_id: service.id, p_delivered_on: day || null, p_start_billing: startBilling,
    } as never);
    setSaving(false);
    if (error) { toast.error(error.message); return; }
    toast.success('Service marked as delivered', { description: deliveryOutcome(data as unknown as DeliveryAnswer, formatDate) });
    onOpenChange(false);
    await Promise.all(['subscriptions', 'subscription-metrics', 'contracts', 'contract-invoice-preview', 'deal']
      .map((key) => qc.invalidateQueries({ queryKey: [key] })));
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Mark as delivered</DialogTitle>
          <DialogDescription>
            {service.product_name ?? 'The service'}{customer ? ` for ${customer}` : ''}. This cannot be undone.
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor="delivered-on">Delivered on</Label>
            <Input id="delivered-on" type="date" value={day} max={businessToday()} onChange={(e) => setDay(e.target.value)} />
          </div>
          <div className="flex items-start gap-2">
            <Checkbox id="start-billing" checked={startBilling} onCheckedChange={(v) => setStartBilling(v === true)} />
            <div>
              <Label htmlFor="start-billing">Invoice the service from this day</Label>
              <p className="text-xs text-muted-foreground mt-1">
                The invoice is created the next morning and e-mailed to the customer. One-off fees in the quote are on the first one.
              </p>
            </div>
          </div>
          {noticeOn && (
            <p className="text-xs text-muted-foreground" data-testid="delivery-notice">
              {daysBack > NEWS_DAYS
                ? 'The customer is not e-mailed: the delivery day is more than three days back.'
                : 'The customer is e-mailed that the service is delivered, and from which day.'}
            </p>
          )}
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>Cancel</Button>
          <Button onClick={deliver} disabled={saving || !day}>Mark as delivered</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
