import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { differenceInCalendarMonths } from 'date-fns';
import { Activity, PanelRight, Repeat, Share } from 'lucide-react';
import { toast } from 'sonner';
import { supabase } from '@/integrations/supabase/client';
import { AdminLayout } from '@/components/admin/AdminLayout';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { SidePanel, type SidePanelSection } from '@/components/admin/side-panel/SidePanel';
import { RecordTitleMenu } from '@/components/admin/side-panel/RecordTitleMenu';
import { ReadingColumn } from '@/components/admin/side-panel/ReadingColumn';
import { AskTab } from '@/components/admin/side-panel/AskTab';
import { AgentWorkList } from '@/components/admin/crm/RecordAgentWork';
import { EntityActivityTimeline } from '@/components/admin/EntityActivityTimeline';
import { ChangePlanDialog } from '@/components/admin/subscriptions/ChangePlanDialog';
import { DeliverServiceDialog } from '@/components/admin/subscriptions/DeliverServiceDialog';
import { ServiceDeliveryDetails } from '@/components/admin/subscriptions/ServiceDeliveryDetails';
import { UsageDialog } from '@/components/admin/subscriptions/UsageDialog';
import { useSidePanelState } from '@/hooks/useSidePanelState';
import { useAuth } from '@/hooks/useAuth';
import { usePlatformFormat } from '@/hooks/usePlatformFormat';
import { openCustomerPortal, useSubscriptionAction, type Subscription } from '@/hooks/useSubscriptions';
import { useConvertTrial } from '@/hooks/useSubscriptionPlans';
import { SERVICE_STATUS, cancelManualService, deleteService, inviteServiceCustomer } from '@/lib/service-actions';
import { serviceHistory } from '@/lib/service-record';
import { cn } from '@/lib/utils';

/*
 * A service is a record, like a contact (docs/contributing/admin-surfaces.md):
 * the middle is what the customer has — the price per period, delivered or
 * waiting, the commitment, the next invoice, the agreement it came from, its
 * invoices; Activity — what happened with it (created, delivered, invoiced,
 * paid, cancelled), notes and tasks, what the agents did — open by default;
 * the side panel — the customer, billing, the provider's ids — with Ask in its
 * head. Below BOTH_FIT one at a time. Until 2026-12-19 a service was a table
 * row with a ··· menu and no address of its own.
 */
const BOTH_FIT = 1600;

type ServiceRow = Subscription & {
  delivered_on?: string | null;
  delivery_notice_sent_at?: string | null;
  renewal_reminder_sent_at?: string | null;
  ended_at?: string | null;
  next_invoice_date?: string | null;
  payment_terms?: string | null;
  po_number?: string | null;
  billing_contact_email?: string | null;
  billing_interval_count?: number | null;
};

interface ServiceInvoice {
  id: string;
  invoice_number: string;
  status: string;
  total_cents: number;
  currency: string;
  issue_date: string;
  due_date: string | null;
  paid_at: string | null;
}

export default function ServiceDetailPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const qc = useQueryClient();
  const { formatCurrency, formatDate } = usePlatformFormat();
  const { isWriter } = useAuth();
  const action = useSubscriptionAction();
  const convertTrial = useConvertTrial();
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [confirmCancel, setConfirmCancel] = useState(false);
  const [deliverOpen, setDeliverOpen] = useState(false);
  const [changeOpen, setChangeOpen] = useState(false);
  const [usageOpen, setUsageOpen] = useState(false);
  const panel = useSidePanelState('service', 'service');
  const activity = useSidePanelState('service-activity', 'history', true);

  // Both remembered open on a window too narrow for both: the record wins.
  useEffect(() => {
    if (panel.open && activity.open && window.innerWidth < BOTH_FIT) panel.setOpen(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const togglePanel = (which: 'activity' | 'details') => {
    const [mine, other] = which === 'activity' ? [activity, panel] : [panel, activity];
    if (!mine.open && other.open && window.innerWidth < BOTH_FIT) other.setOpen(false);
    mine.toggle();
  };
  const showPanel = (which: 'activity' | 'details', section: string) => {
    const [mine, other] = which === 'activity' ? [activity, panel] : [panel, activity];
    if (other.open && window.innerWidth < BOTH_FIT) other.setOpen(false);
    mine.show(section);
  };

  // Under ['subscriptions', …]: every step that refreshes the list refreshes this page.
  const { data: sub, isLoading } = useQuery({
    queryKey: ['subscriptions', 'one', id],
    enabled: !!id,
    queryFn: async () => {
      const { data, error } = await supabase.from('subscriptions').select('*').eq('id', id!).maybeSingle();
      if (error) throw error;
      return data as unknown as ServiceRow | null;
    },
  });

  const { data: invoices = [] } = useQuery({
    queryKey: ['subscriptions', 'one', id, 'invoices'],
    enabled: !!id,
    queryFn: async (): Promise<ServiceInvoice[]> => {
      const { data, error } = await supabase
        .from('invoices')
        .select('id, invoice_number, status, total_cents, currency, issue_date, due_date, paid_at')
        .eq('subscription_id', id!)
        .order('issue_date', { ascending: false });
      if (error) return [];
      return (data ?? []) as ServiceInvoice[];
    },
  });

  const { data: contract } = useQuery({
    queryKey: ['subscriptions', 'one', id, 'contract', sub?.contract_id],
    enabled: !!sub?.contract_id,
    queryFn: async () => {
      const { data, error } = await supabase
        .from('contracts')
        .select('id, title, contract_number, status')
        .eq('id', sub!.contract_id!)
        .maybeSingle();
      if (error) throw error;
      return data as { id: string; title: string; contract_number: string | null; status: string } | null;
    },
  });

  if (isLoading) {
    return (
      <AdminLayout>
        <div className="space-y-6">
          <Skeleton className="h-8 w-48" />
          <Skeleton className="h-64 w-full" />
        </div>
      </AdminLayout>
    );
  }

  if (!sub) {
    return (
      <AdminLayout>
        <div className="py-12 text-center">
          <Repeat className="mx-auto mb-4 h-12 w-12 text-muted-foreground opacity-50" />
          <p className="text-muted-foreground">Service not found</p>
          <Button variant="outline" className="mt-4" asChild>
            <Link to="/admin/subscriptions">Back to subscriptions</Link>
          </Button>
        </div>
      </AdminLayout>
    );
  }

  const name = sub.product_name ?? 'Service';
  const customer = sub.customer_name ?? sub.customer_email ?? 'Unknown customer';
  const status = SERVICE_STATUS[sub.status] ?? { label: sub.status, variant: 'outline' as const };
  const isManual = sub.provider === 'manual';
  const canChangePlan = isManual && sub.status === 'active';
  const live = ['active', 'trialing', 'past_due'].includes(sub.status);
  const isEarly = !!sub.commitment_end && new Date(sub.commitment_end) > new Date();
  const monthsLeft = sub.commitment_end
    ? Math.max(0, differenceInCalendarMonths(new Date(sub.commitment_end), new Date()))
    : null;
  const perPeriod = sub.unit_amount_cents * sub.quantity;
  const every = sub.billing_interval
    ? `${(sub.billing_interval_count ?? 1) > 1 ? `every ${sub.billing_interval_count} ${sub.billing_interval}s` : `per ${sub.billing_interval}`}`
    : '';
  const billedBy = isManual ? 'Invoiced by us' : sub.provider === 'contract' ? 'Billed by its agreement' : 'Billed by Stripe';
  const nextDate = sub.next_invoice_date ?? sub.current_period_end;
  const customer360 = sub.customer_email ? `/admin/customer/${encodeURIComponent(sub.customer_email)}` : null;
  const iconBtn = 'h-8 w-8 p-0 text-muted-foreground hover:text-foreground';
  const dateOnly = (d: string) => formatDate(d, { year: 'numeric', month: 'short', day: 'numeric' });

  const copyLink = async () => {
    await navigator.clipboard.writeText(window.location.href);
    toast.success('Link copied — colleagues with access open this service');
  };
  const cancel = async () => {
    setConfirmCancel(false);
    if (isManual) await cancelManualService(sub, qc);
    else action.mutate({ action: 'cancel', subscriptionId: sub.id, atPeriodEnd: true });
  };
  const remove = async () => {
    setConfirmDelete(false);
    if (await deleteService(sub, qc)) {
      qc.removeQueries({ queryKey: ['subscriptions', 'one', id] });
      navigate('/admin/subscriptions');
    }
  };

  /* The Activity panel: what happened with the service. */
  const history = serviceHistory(sub, invoices);
  const activitySections: SidePanelSection[] = [
    {
      id: 'history',
      label: 'History',
      count: history.length,
      content: (
        <ol className="space-y-2.5 text-[13px]">
          {history.map((e) => (
            <li key={`${e.kind}-${e.at}`}>
              <p className="leading-snug">{e.label}</p>
              <p className="text-xs text-muted-foreground">{dateOnly(e.at)}</p>
            </li>
          ))}
        </ol>
      ),
    },
    {
      id: 'timeline',
      label: 'Notes & tasks',
      content: <EntityActivityTimeline entityType="subscription" entityId={sub.id} compact bare />,
    },
    {
      id: 'agents',
      label: 'Agents',
      content: <AgentWorkList scope={{ subscriptionId: sub.id }} empty="No agent has changed anything on this service yet." />,
    },
  ];

  /* The side panel: what we know about the service, closed until asked for. */
  const fact = (label: string, value: React.ReactNode) => (
    <div className="flex justify-between gap-4">
      <span className="text-muted-foreground">{label}</span>
      <span className="min-w-0 truncate text-right">{value}</span>
    </div>
  );
  const sections: SidePanelSection[] = [
    {
      id: 'service',
      label: 'Service',
      content: (
        <div className="space-y-6 text-[13px]">
          <section className="space-y-1.5">
            <p className="font-sans text-xs font-medium text-muted-foreground">Customer</p>
            <p>{sub.customer_name ?? '—'}</p>
            {sub.customer_email && (
              <a href={`mailto:${sub.customer_email}`} className="block truncate text-muted-foreground hover:underline">{sub.customer_email}</a>
            )}
            {customer360 && (
              <Link to={customer360} className="block text-muted-foreground hover:text-foreground hover:underline">Open Customer 360°</Link>
            )}
          </section>

          <section className="space-y-1.5">
            <p className="font-sans text-xs font-medium text-muted-foreground">Billing</p>
            {fact('Billed', billedBy)}
            {sub.payment_terms && fact('Terms', sub.payment_terms.replace(/_/g, ' '))}
            {sub.billing_contact_email && fact('Invoices to', sub.billing_contact_email)}
            {sub.po_number && fact('PO number', sub.po_number)}
            {sub.current_period_start && sub.current_period_end
              && fact('Period', `${dateOnly(sub.current_period_start)} – ${dateOnly(sub.current_period_end)}`)}
          </section>

          {(sub.provider_subscription_id || sub.provider_customer_id) && (
            <section className="space-y-1.5">
              <p className="font-sans text-xs font-medium text-muted-foreground">At {sub.provider}</p>
              {sub.provider_subscription_id && fact('Subscription', <code className="text-xs">{sub.provider_subscription_id}</code>)}
              {sub.provider_customer_id && fact('Customer', <code className="text-xs">{sub.provider_customer_id}</code>)}
            </section>
          )}
        </div>
      ),
    },
  ];
  const ask = isWriter ? (
    <AskTab
      subject={`the service ${sub.id} — ${name} for ${customer}`}
      intro="Ask FlowPilot about this service. Your question opens in FlowChat, where it reads the service, its agreement and its invoices."
      suggestions={[
        'Is this customer paying on time?',
        'What happens when the commitment ends?',
        'Draft a note to the customer about their service',
      ]}
    />
  ) : undefined;

  return (
    <AdminLayout>
      {/* The top bar: where you are on the left, what you can do on the right. */}
      <div className="mb-6 flex flex-wrap items-center justify-between gap-2">
        <nav aria-label="Breadcrumb" className="flex min-w-0 items-center gap-1.5 text-[13px] text-muted-foreground">
          <Link to="/admin/subscriptions" className="shrink-0 hover:text-foreground">Subscriptions</Link>
          <span aria-hidden="true">/</span>
          {/* The service's name is its menu (RecordTitleMenu), as a contact's is. */}
          <RecordTitleMenu name={name} label={`${name} for ${customer} — actions`}>
            <DropdownMenuItem onSelect={copyLink}>Copy link</DropdownMenuItem>
            {sub.status === 'provisioning' && <DropdownMenuItem onSelect={() => setDeliverOpen(true)}>Mark as delivered</DropdownMenuItem>}
            {sub.status === 'trialing' && <DropdownMenuItem onSelect={() => convertTrial.mutate(sub.id)}>Convert trial → active</DropdownMenuItem>}
            {canChangePlan && <DropdownMenuItem onSelect={() => setChangeOpen(true)}>Change plan</DropdownMenuItem>}
            {isManual && <DropdownMenuItem onSelect={() => setUsageOpen(true)}>Usage & meters</DropdownMenuItem>}
            {sub.customer_email && sub.status !== 'canceled' && (
              <DropdownMenuItem onSelect={() => void inviteServiceCustomer(sub)}>Invite to the portal</DropdownMenuItem>
            )}
            {sub.provider_customer_id && <DropdownMenuItem onSelect={() => openCustomerPortal(sub.id)}>Stripe customer portal</DropdownMenuItem>}
            {customer360 && <DropdownMenuItem onSelect={() => navigate(customer360)}>Open Customer 360°</DropdownMenuItem>}
            <DropdownMenuItem onSelect={() => showPanel('activity', 'history')}>History</DropdownMenuItem>
            {sub.cancel_at_period_end ? (
              <DropdownMenuItem onSelect={() => action.mutate({ action: 'resume', subscriptionId: sub.id })}>Resume</DropdownMenuItem>
            ) : live && (
              <DropdownMenuItem onSelect={() => setConfirmCancel(true)}>
                {isEarly ? 'Cancel (early termination)' : 'Cancel at period end'}
              </DropdownMenuItem>
            )}
            <DropdownMenuSeparator />
            <DropdownMenuItem onSelect={() => setConfirmDelete(true)} className="text-destructive focus:text-destructive">
              Delete service
            </DropdownMenuItem>
          </RecordTitleMenu>
        </nav>
        <div className="flex items-center gap-1">
          {sub.status === 'provisioning' && (
            <Button variant="ghost" size="sm" onClick={() => setDeliverOpen(true)}>Mark as delivered</Button>
          )}
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="outline" size="sm" className="h-8 rounded-full px-3">
                <Share className="mr-1.5 h-3.5 w-3.5" /> Share
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              <DropdownMenuItem onSelect={copyLink}>Copy link</DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
          <span aria-hidden="true" className="mx-1 h-5 w-px bg-border" />
          <Button
            variant="ghost"
            size="sm"
            className={cn(iconBtn, activity.open && 'bg-muted text-foreground')}
            onClick={() => togglePanel('activity')}
            aria-label={activity.open ? 'Hide activity' : 'Show activity'}
            aria-pressed={activity.open}
            title="Activity — history, notes and tasks, agents"
          >
            <Activity className="h-4 w-4" />
          </Button>
          <Button
            variant="ghost"
            size="sm"
            className={cn(iconBtn, panel.open && 'bg-muted text-foreground')}
            onClick={() => togglePanel('details')}
            aria-label={panel.open ? 'Hide service details' : 'Show service details'}
            aria-pressed={panel.open}
            title="Details — customer, billing, provider, Ask"
          >
            <PanelRight className="h-4 w-4" />
          </Button>
        </div>
      </div>

      <div className="flex items-start gap-6">
        <main className="min-w-0 flex-1">
          <ReadingColumn width="record" className="space-y-10 pb-24">
            <header>
              <h1 className="text-3xl font-semibold leading-tight tracking-tight">{name}</h1>
              {/* ONE line: for whom, where it stands, since when. */}
              <p className="mt-2 flex flex-wrap items-center gap-x-1.5 text-[13px] text-muted-foreground">
                <button type="button" onClick={() => showPanel('details', 'service')} className="hover:text-foreground hover:underline">
                  {customer}
                </button>
                <span aria-hidden="true">·</span>
                <span className={cn(sub.status === 'past_due' || sub.status === 'unpaid' ? 'text-destructive' : undefined)}>{status.label}</span>
                {sub.cancel_at_period_end && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span>Ends {sub.current_period_end ? dateOnly(sub.current_period_end) : 'soon'}</span>
                  </>
                )}
                <span aria-hidden="true">·</span>
                <span>Since {dateOnly(sub.created_at)}</span>
              </p>
            </header>

            {/* What it costs. */}
            <section>
              <p className="text-xl font-medium tabular-nums">
                {formatCurrency(perPeriod, sub.currency, { maximumFractionDigits: 0 })}
                {every && <span className="ml-1.5 text-[15px] font-normal text-muted-foreground">{every}</span>}
              </p>
              <p className="mt-1 text-[15px] text-muted-foreground">
                {sub.quantity > 1 ? `${sub.quantity} × ${formatCurrency(sub.unit_amount_cents, sub.currency, { maximumFractionDigits: 0 })} · ` : ''}
                {billedBy}
              </p>
            </section>

            {/* Where it stands: delivered, committed, next invoice. */}
            <section>
              <dl className="grid grid-cols-[minmax(0,auto)_1fr] gap-x-6 gap-y-2 text-[15px]">
                <dt className="text-muted-foreground">Delivered</dt>
                <dd>
                  {sub.delivered_on ? dateOnly(sub.delivered_on) : sub.status === 'provisioning' ? (
                    <button type="button" onClick={() => setDeliverOpen(true)} className="text-amber-600 hover:underline dark:text-amber-500">
                      Not yet — mark as delivered
                    </button>
                  ) : '—'}
                </dd>
                {sub.status === 'trialing' && sub.trial_end && (
                  <>
                    <dt className="text-muted-foreground">Trial ends</dt>
                    <dd>{dateOnly(sub.trial_end)}</dd>
                  </>
                )}
                {sub.commitment_end && (
                  <>
                    <dt className="text-muted-foreground">Committed until</dt>
                    <dd>
                      {dateOnly(sub.commitment_end)}
                      {isEarly && monthsLeft !== null && <span className="text-muted-foreground"> · {monthsLeft} months left</span>}
                    </dd>
                  </>
                )}
                {live && nextDate && (
                  <>
                    <dt className="text-muted-foreground">{isManual && sub.next_invoice_date ? 'Next invoice' : 'Renews'}</dt>
                    <dd>{dateOnly(nextDate)}</dd>
                  </>
                )}
                {sub.canceled_at && (
                  <>
                    <dt className="text-muted-foreground">Canceled</dt>
                    <dd>{dateOnly(sub.canceled_at)}</dd>
                  </>
                )}
              </dl>
            </section>

            <ServiceDeliveryDetails subscriptionId={sub.id} canEdit={isWriter} />

            {contract && (
              <section>
                <p className="mb-2 font-sans text-xs font-medium text-muted-foreground">Agreement</p>
                <Link to={`/admin/contracts/${contract.id}`} className="text-[15px] underline">
                  {contract.contract_number ? `${contract.contract_number} · ` : ''}{contract.title}
                </Link>
              </section>
            )}

            <section data-service-invoices>
              <p className="mb-2 font-sans text-xs font-medium text-muted-foreground">Invoices</p>
              {invoices.length === 0 ? (
                <p className="text-[15px] text-muted-foreground">
                  {sub.status === 'provisioning' ? 'None yet — billing starts on the day it is delivered.' : 'None yet.'}
                </p>
              ) : (
                <ul className="divide-y divide-border text-[15px]">
                  {invoices.map((inv) => (
                    <li key={inv.id}>
                      <Link to={`/admin/invoices/${inv.id}`} className="flex items-center justify-between gap-4 py-2 hover:bg-muted/40">
                        <span className="min-w-0">
                          <span>{inv.invoice_number}</span>
                          <span className="ml-2 text-[13px] text-muted-foreground">{dateOnly(inv.issue_date)} · {inv.status.replace(/_/g, ' ')}</span>
                        </span>
                        <span className="tabular-nums">{formatCurrency(inv.total_cents, inv.currency)}</span>
                      </Link>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          </ReadingColumn>
        </main>

        <SidePanel
          label="Service activity"
          title="Activity"
          sections={activitySections}
          active={activity.tab}
          onActiveChange={activity.setTab}
          open={activity.open}
          onOpenChange={activity.setOpen}
        />
        <SidePanel
          label="Service details"
          title="Details"
          sections={sections}
          ask={ask}
          active={panel.tab}
          onActiveChange={panel.setTab}
          open={panel.open}
          onOpenChange={panel.setOpen}
        />
      </div>

      {deliverOpen && <DeliverServiceDialog service={sub} open={deliverOpen} onOpenChange={setDeliverOpen} />}
      {canChangePlan && <ChangePlanDialog open={changeOpen} onOpenChange={setChangeOpen} sub={sub} />}
      {isManual && usageOpen && <UsageDialog open={usageOpen} onOpenChange={setUsageOpen} sub={sub} />}

      <AlertDialog open={confirmCancel} onOpenChange={setConfirmCancel}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{isEarly ? 'Cancel before the commitment ends?' : 'Cancel at the end of the period?'}</AlertDialogTitle>
            <AlertDialogDescription>
              {isEarly && sub.commitment_end
                ? `The customer is committed until ${dateOnly(sub.commitment_end)} (${monthsLeft} months left). Cancelling now is an early termination.`
                : 'The service runs to the end of the period it is paid for, and is not renewed.'}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Keep it</AlertDialogCancel>
            <AlertDialogAction onClick={cancel}>Cancel service</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <AlertDialog open={confirmDelete} onOpenChange={setConfirmDelete}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete service?</AlertDialogTitle>
            <AlertDialogDescription>
              Only a service that was never invoiced can be deleted, and it is gone for good. To end one the customer has had, cancel it instead.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Keep it</AlertDialogCancel>
            <AlertDialogAction onClick={remove} className="bg-destructive text-destructive-foreground hover:bg-destructive/90">
              Delete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </AdminLayout>
  );
}
