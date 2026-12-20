/**
 * My services — the customer portal's view of the services they hold.
 *
 * Each active subscription is a service the customer signed up for: what it is,
 * its commitment term, next invoice, and a button to raise a ticket against it.
 * The page reads subscriptions (RLS scopes to the caller's own) and is blind to
 * how the row was born — a contract-signed telco service and a Stripe SaaS
 * subscription render the same. No branch on business type.
 */
import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { LifeBuoy, Package, CalendarClock } from 'lucide-react';
import { useCustomerFormat } from '@/hooks/useCustomerFormat';
import { ServiceTicketSheet } from '@/components/account/ServiceTicketSheet';
import { useUiText, useUiTextLanguage } from '@/lib/ui-text';
import { loadProductOverlays } from '@/lib/product-language';
import { customerFactsInLanguage, type CustomerDeliveryFact, type CustomerServiceFacts } from '@/lib/delivery-fields';
import { billingIntervalWord, serviceStatusWord } from '@/lib/customer-words';

interface Service {
  id: string;
  product_name: string | null;
  status: string;
  unit_amount_cents: number | null;
  currency: string | null;
  billing_interval: string | null;
  commitment_months: number | null;
  commitment_end: string | null;
  current_period_end: string | null;
  next_invoice_date: string | null;
}


const STATUS_STYLE: Record<string, string> = {
  active: 'bg-success/10 text-success',
  provisioning: 'bg-blue-100 text-blue-800 dark:bg-blue-900/30 dark:text-blue-300',
  trialing: 'bg-blue-100 text-blue-800 dark:bg-blue-900/30 dark:text-blue-300',
  past_due: 'bg-warning/10 text-warning',
  canceled: 'bg-muted text-muted-foreground',
};

// Customer-facing status words — 'provisioning' reads as "being set up", the
// signed-but-not-yet-delivered state (delivery is a status, not an order).

export default function MyServicesPage() {
  const t = useUiText();
  const { lang, siteLang } = useUiTextLanguage();
  const { formatCurrency, formatDate } = useCustomerFormat();
  const [helpFor, setHelpFor] = useState<{ id: string; name: string } | null>(null);

  const { data: services = [], isLoading } = useQuery({
    queryKey: ['my-services'],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('subscriptions')
        .select('id, product_name, status, unit_amount_cents, currency, billing_interval, commitment_months, commitment_end, current_period_end, next_invoice_date')
        .order('created_at', { ascending: false });
      if (error) throw error;
      return (data ?? []) as Service[];
    },
  });

  // What the business filled in about each delivery and marked for the
  // customer to see (an IP address, a hand-over point) — their own only.
  const { data: deliveryFacts = new Map<string, CustomerDeliveryFact[]>() } = useQuery({
    queryKey: ['my-service-facts', lang],
    queryFn: async () => {
      const { data, error } = await supabase.rpc('my_service_facts' as never);
      if (error) throw error;
      const rows = (data ?? []) as unknown as CustomerServiceFacts[];
      // Written in the product's language; shown in the customer's (the product's overlay).
      const ids = [...new Set(rows.map((r) => r.product_id))];
      const overlays = await loadProductOverlays('product', ids, lang);
      return customerFactsInLanguage(rows, lang, overlays, siteLang ?? lang);
    },
  });

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-2xl font-bold">{t('account.services.title', 'My services')}</h1>
        <p className="text-muted-foreground text-sm mt-1">
          {t('account.services.lead', 'The services you have with us — status, term, and support.')}
        </p>
      </div>

      {isLoading && (
        <div className="space-y-3">
          <Skeleton className="h-32 w-full" />
          <Skeleton className="h-32 w-full" />
        </div>
      )}

      {!isLoading && services.length === 0 && (
        <Card>
          <CardContent className="py-10 text-center text-muted-foreground text-sm">
            {t('account.services.empty', 'You have no active services yet.')}
          </CardContent>
        </Card>
      )}

      <div className="grid gap-4 md:grid-cols-2">
        {services.map((s) => (
          <Card key={s.id}>
            <CardHeader className="pb-3">
              <div className="flex items-start justify-between gap-2">
                <CardTitle className="text-base flex items-center gap-2">
                  <Package className="h-4 w-4 text-primary shrink-0" />
                  {s.product_name || t('account.services.service', 'Service')}
                </CardTitle>
                <Badge className={STATUS_STYLE[s.status] ?? 'bg-muted text-muted-foreground'}>
                  {serviceStatusWord(s.status, t)}
                </Badge>
              </div>
            </CardHeader>
            <CardContent className="space-y-3 text-sm">
              {s.unit_amount_cents != null && (
                <div className="flex justify-between">
                  <span className="text-muted-foreground">{t('account.services.price', 'Price')}</span>
                  <span className="font-mono">
                    {formatCurrency(s.unit_amount_cents, s.currency ?? undefined)}
                    {s.billing_interval ? ` / ${billingIntervalWord(s.billing_interval, t)}` : ''}
                  </span>
                </div>
              )}
              {s.commitment_months != null && (
                <div className="flex justify-between">
                  <span className="text-muted-foreground">{t('account.services.commitment', 'Commitment')}</span>
                  <span>{t('account.services.months', '{count} months').replace('{count}', String(s.commitment_months))}
                    {s.commitment_end ? ` ${t('account.services.until', '(until {date})').replace('{date}', formatDate(s.commitment_end))}` : ''}
                  </span>
                </div>
              )}
              {(s.next_invoice_date || s.current_period_end) && (
                <div className="flex justify-between">
                  <span className="text-muted-foreground flex items-center gap-1">
                    <CalendarClock className="h-3.5 w-3.5" /> {t('account.services.nextInvoice', 'Next invoice')}
                  </span>
                  <span>{formatDate(s.next_invoice_date || s.current_period_end)}</span>
                </div>
              )}
              {(deliveryFacts.get(s.id) ?? []).length > 0 && (
                <div className="space-y-1.5 border-t pt-3" data-my-service-delivery>
                  <p className="text-xs font-medium text-muted-foreground">{t('account.services.delivery', 'Your delivery')}</p>
                  {(deliveryFacts.get(s.id) ?? []).map((f) => (
                    <div key={f.key} className="flex justify-between gap-4">
                      <span className="text-muted-foreground">{f.label}</span>
                      <span className={f.type === 'ip' ? 'font-mono text-right break-all' : 'text-right break-words'}>{f.value}</span>
                    </div>
                  ))}
                </div>
              )}
              {s.status === 'provisioning' && (
                <p className="text-xs text-muted-foreground bg-muted/50 rounded-md p-2">
                  {t('account.services.settingUp', 'We are setting up your service. You will see it go active once it is ready.')}
                </p>
              )}
              <div className="pt-2 border-t">
                {/* Raise a ticket ABOUT this service — the subscription id is
                    bound server-side so support sees which service, contract
                    and SLA. A sheet, not a route: the context stays with the
                    card the customer is looking at. */}
                <Button
                  variant="outline" size="sm" className="w-full"
                  onClick={() => setHelpFor({ id: s.id, name: s.product_name || t('account.services.service', 'Service') })}
                >
                  <LifeBuoy className="h-4 w-4 mr-2" /> {t('account.services.getHelp', 'Get help with this service')}
                </Button>
              </div>
            </CardContent>
          </Card>
        ))}
      </div>

      {helpFor && (
        <ServiceTicketSheet
          open={!!helpFor}
          onOpenChange={(o) => !o && setHelpFor(null)}
          subscriptionId={helpFor.id}
          serviceName={helpFor.name}
        />
      )}
    </div>
  );
}
