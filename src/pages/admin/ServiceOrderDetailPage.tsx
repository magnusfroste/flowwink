import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { Activity, PanelRight, Share, Truck } from 'lucide-react';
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
import { ScheduleVisitDialog } from '@/components/admin/field-service/ScheduleVisitDialog';
import {
  ApplyPackageSection, LinksSection, RecurrenceSection, SlaSection, VisitsSection,
} from '@/components/admin/field-service/ServiceOrderParts';
import { useSidePanelState } from '@/hooks/useSidePanelState';
import { useAuth } from '@/hooks/useAuth';
import { usePlatformFormat } from '@/hooks/usePlatformFormat';
import {
  useCompleteServiceOrder, useServiceOrderLines, useServiceVisits, useUpdateServiceOrderStatus,
  type ServiceOrder,
} from '@/hooks/useFieldService';
import { serviceOrderHistory } from '@/lib/service-order-record';
import { cn } from '@/lib/utils';
import { codeInWords } from '@/lib/code-in-words';

/*
 * A service order is a record, like a contact (docs/contributing/admin-surfaces.md):
 * the middle is the job — where, when, what is to be done, its visits and its
 * lines; Activity — what happened (created, clocked in and out, signed,
 * completed), notes and tasks, what the agents did — open by default; the side
 * panel — customer, SLA, recurrence, links, packages — with Ask in its head.
 * Below BOTH_FIT one at a time. Until 2026-12-20 a service order was a dialog
 * with five tabs over the Field Service list, with no address of its own.
 */
const BOTH_FIT = 1600;

const STATUS_LABEL: Record<string, string> = {
  draft: 'Draft',
  scheduled: 'Scheduled',
  in_progress: 'In progress',
  completed: 'Completed',
  invoiced: 'Invoiced',
  cancelled: 'Cancelled',
};

type OrderRow = ServiceOrder & {
  parent_order_id?: string | null;
  recurrence_rule?: string | null;
  recurrence_until?: string | null;
  next_occurrence_at?: string | null;
  contract_id?: string | null;
  project_id?: string | null;
  deal_id?: string | null;
  invoice_id?: string | null;
  first_response_at?: string | null;
  updated_at?: string | null;
};

export default function ServiceOrderDetailPage() {
  const { id } = useParams<{ id: string }>();
  const { formatCurrency, formatDateTime, formatTime } = usePlatformFormat();
  const { isWriter } = useAuth();
  const complete = useCompleteServiceOrder();
  const setStatus = useUpdateServiceOrderStatus();
  const [scheduleOpen, setScheduleOpen] = useState(false);
  const [confirmCancel, setConfirmCancel] = useState(false);
  const panel = useSidePanelState('service-order', 'customer');
  const activity = useSidePanelState('service-order-activity', 'history', true);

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

  // The same key as useServiceOrder: every step that refreshes the order refreshes the page.
  const { data: order, isLoading } = useQuery({
    queryKey: ['service-order', id],
    enabled: !!id,
    queryFn: async () => {
      const { data, error } = await supabase.from('service_orders').select('*').eq('id', id!).maybeSingle();
      if (error) throw error;
      return data as unknown as OrderRow | null;
    },
  });
  const { data: visits = [] } = useServiceVisits(id);
  const { data: lines = [] } = useServiceOrderLines(id);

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

  if (!order) {
    return (
      <AdminLayout>
        <div className="py-12 text-center">
          <Truck className="mx-auto mb-4 h-12 w-12 text-muted-foreground opacity-50" />
          <p className="text-muted-foreground">Service order not found</p>
          <Button variant="outline" className="mt-4" asChild>
            <Link to="/admin/field-service">Back to Field Service</Link>
          </Button>
        </div>
      </AdminLayout>
    );
  }

  const number = order.order_number ?? 'Order';
  const canSchedule = order.status === 'draft' || order.status === 'scheduled';
  const canComplete = order.status === 'scheduled' || order.status === 'in_progress';
  const canCancel = !['completed', 'invoiced', 'cancelled'].includes(order.status);
  const iconBtn = 'h-8 w-8 p-0 text-muted-foreground hover:text-foreground';
  const customer360 = order.customer_email ? `/admin/customer/${encodeURIComponent(order.customer_email)}` : null;
  const linesTotal = lines.reduce((sum, l) => sum + Number(l.total ?? 0), 0);

  const copyLink = async () => {
    await navigator.clipboard.writeText(window.location.href);
    toast.success('Link copied — colleagues with access open this service order');
  };
  const cancel = () => {
    setConfirmCancel(false);
    setStatus.mutate({ id: order.id, status: 'cancelled' });
  };

  /* The Activity panel: what happened with the order. */
  const history = serviceOrderHistory(order, visits);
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
              <p className="text-xs text-muted-foreground">{formatDateTime(e.at)}</p>
            </li>
          ))}
        </ol>
      ),
    },
    {
      id: 'timeline',
      label: 'Notes & tasks',
      content: <EntityActivityTimeline entityType="service_order" entityId={order.id} compact bare />,
    },
    {
      id: 'agents',
      label: 'Agents',
      content: <AgentWorkList scope={{ serviceOrderId: order.id }} empty="No agent has changed anything on this order yet." />,
    },
  ];

  /* The side panel: what we know about the order, closed until asked for. */
  const sections: SidePanelSection[] = [
    {
      id: 'customer',
      label: 'Customer',
      content: (
        <div className="space-y-1.5 text-[13px]">
          <p>{order.customer_name}</p>
          {order.customer_email && (
            <a href={`mailto:${order.customer_email}`} className="block truncate text-muted-foreground hover:underline">{order.customer_email}</a>
          )}
          {order.customer_phone && <p className="text-muted-foreground">{order.customer_phone}</p>}
          {order.service_address && <p className="whitespace-pre-wrap text-muted-foreground">{order.service_address}</p>}
          {customer360 && (
            <Link to={customer360} className="block text-muted-foreground hover:text-foreground hover:underline">Open Customer 360°</Link>
          )}
        </div>
      ),
    },
    { id: 'sla', label: 'SLA', content: <SlaSection orderId={order.id} /> },
    {
      id: 'recurrence',
      label: 'Recurrence',
      content: (
        <RecurrenceSection
          orderId={order.id}
          rule={order.recurrence_rule ?? null}
          until={order.recurrence_until ?? null}
          nextAt={order.next_occurrence_at ?? null}
        />
      ),
    },
    {
      id: 'links',
      label: 'Links',
      content: (
        <LinksSection
          orderId={order.id}
          contractId={order.contract_id ?? null}
          projectId={order.project_id ?? null}
          dealId={order.deal_id ?? null}
        />
      ),
    },
    { id: 'package', label: 'Packages', content: <ApplyPackageSection orderId={order.id} onDone={() => showPanel('details', 'customer')} /> },
  ];
  const ask = isWriter ? (
    <AskTab
      subject={`the service order ${number} (${order.id}) — ${order.title} for ${order.customer_name}`}
      intro="Ask FlowPilot about this service order. Your question opens in FlowChat, where it reads the order, its visits and the customer."
      suggestions={[
        'Who can take this job, and when?',
        'Summarise the visits for the customer',
        'What will this order invoice?',
      ]}
    />
  ) : undefined;

  return (
    <AdminLayout>
      {/* The top bar: where you are on the left, what you can do on the right. */}
      <div className="mb-6 flex flex-wrap items-center justify-between gap-2">
        <nav aria-label="Breadcrumb" className="flex min-w-0 items-center gap-1.5 text-[13px] text-muted-foreground">
          <Link to="/admin/field-service" className="shrink-0 hover:text-foreground">Field Service</Link>
          <span aria-hidden="true">/</span>
          {/* The order number is the order's menu (RecordTitleMenu), as a contact's name is. */}
          <RecordTitleMenu name={number} label={`${number} — actions`}>
            <DropdownMenuItem onSelect={copyLink}>Copy link</DropdownMenuItem>
            {canSchedule && <DropdownMenuItem onSelect={() => setScheduleOpen(true)}>Schedule a visit</DropdownMenuItem>}
            {canComplete && <DropdownMenuItem onSelect={() => complete.mutate({ id: order.id })}>Complete</DropdownMenuItem>}
            {order.invoice_id && <DropdownMenuItem asChild><Link to={`/admin/invoices/${order.invoice_id}`}>Open invoice</Link></DropdownMenuItem>}
            <DropdownMenuItem onSelect={() => showPanel('details', 'sla')}>SLA</DropdownMenuItem>
            <DropdownMenuItem onSelect={() => showPanel('details', 'recurrence')}>Recurrence</DropdownMenuItem>
            <DropdownMenuItem onSelect={() => showPanel('activity', 'history')}>History</DropdownMenuItem>
            {canCancel && (
              <>
                <DropdownMenuSeparator />
                <DropdownMenuItem onSelect={() => setConfirmCancel(true)} className="text-destructive focus:text-destructive">
                  Cancel order
                </DropdownMenuItem>
              </>
            )}
          </RecordTitleMenu>
        </nav>
        <div className="flex items-center gap-1">
          {canComplete ? (
            <Button variant="ghost" size="sm" onClick={() => complete.mutate({ id: order.id })} disabled={complete.isPending}>Complete</Button>
          ) : canSchedule ? (
            <Button variant="ghost" size="sm" onClick={() => setScheduleOpen(true)}>Schedule</Button>
          ) : null}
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
            aria-label={panel.open ? 'Hide order details' : 'Show order details'}
            aria-pressed={panel.open}
            title="Details — customer, SLA, recurrence, links, packages, Ask"
          >
            <PanelRight className="h-4 w-4" />
          </Button>
        </div>
      </div>

      <div className="flex items-start gap-6">
        <main className="min-w-0 flex-1">
          <ReadingColumn width="record" className="space-y-10 pb-24">
            <header>
              <h1 className="text-3xl font-semibold leading-tight tracking-tight">{order.title}</h1>
              {/* ONE line: for whom, where it stands, how urgent. */}
              <p className="mt-2 flex flex-wrap items-center gap-x-1.5 text-[13px] text-muted-foreground">
                <button type="button" onClick={() => showPanel('details', 'customer')} className="hover:text-foreground hover:underline">
                  {order.customer_name}
                </button>
                <span aria-hidden="true">·</span>
                <span className={cn(order.status === 'cancelled' && 'text-destructive')}>{STATUS_LABEL[order.status] ?? order.status}</span>
                <span aria-hidden="true">·</span>
                <span className={cn('capitalize', (order.priority === 'high' || order.priority === 'urgent') && 'text-amber-600 dark:text-amber-500')}>
                  {order.priority} priority
                </span>
                {order.parent_order_id && (
                  <>
                    <span aria-hidden="true">·</span>
                    <Link to={`/admin/field-service/${order.parent_order_id}`} className="hover:text-foreground hover:underline">Recurring</Link>
                  </>
                )}
              </p>
            </header>

            {/* Where and when — the job itself. */}
            <section className="space-y-1">
              {order.service_address && <p className="whitespace-pre-wrap text-xl font-medium">{order.service_address}</p>}
              {order.scheduled_start ? (
                <p className="text-[15px] tabular-nums text-muted-foreground">
                  {formatDateTime(order.scheduled_start)}
                  {order.scheduled_end && `–${formatTime(order.scheduled_end)}`}
                </p>
              ) : canSchedule ? (
                <button type="button" onClick={() => setScheduleOpen(true)} className="text-[15px] text-amber-600 hover:underline dark:text-amber-500">
                  Not scheduled — schedule a visit
                </button>
              ) : null}
            </section>

            {order.description && (
              <section>
                <p className="mb-2 font-sans text-xs font-medium text-muted-foreground">What is to be done</p>
                <p className="whitespace-pre-wrap text-[15px] leading-relaxed">{order.description}</p>
              </section>
            )}

            <section data-service-order-visits>
              <p className="mb-2 font-sans text-xs font-medium text-muted-foreground">Visits</p>
              <VisitsSection visits={visits} />
            </section>

            <section data-service-order-lines>
              <p className="mb-2 font-sans text-xs font-medium text-muted-foreground">Lines</p>
              {lines.length === 0 ? (
                <p className="text-[15px] text-muted-foreground">No lines yet — add a package from the side panel, or ask an agent to add labour and material.</p>
              ) : (
                <ul className="divide-y divide-border text-[15px]">
                  {lines.map((l) => (
                    <li key={l.id} className="flex items-center justify-between gap-4 py-2">
                      <span className="min-w-0">
                        {l.description}
                        <span className="ml-2 text-[13px] text-muted-foreground">{codeInWords(l.kind)} · {l.quantity} × {formatCurrency(Math.round(Number(l.unit_price) * 100), order.currency)}</span>
                      </span>
                      <span className="shrink-0 tabular-nums">{formatCurrency(Math.round(Number(l.total) * 100), order.currency)}</span>
                    </li>
                  ))}
                  <li className="flex items-center justify-between gap-4 py-2 font-medium">
                    <span>Total</span>
                    <span className="tabular-nums">{formatCurrency(Math.round(linesTotal * 100), order.currency)}</span>
                  </li>
                </ul>
              )}
            </section>

            {order.notes && (
              <section>
                <p className="mb-2 font-sans text-xs font-medium text-muted-foreground">Notes</p>
                <p className="whitespace-pre-wrap text-[15px] leading-relaxed">{order.notes}</p>
              </section>
            )}
          </ReadingColumn>
        </main>

        <SidePanel
          label="Service order activity"
          title="Activity"
          sections={activitySections}
          active={activity.tab}
          onActiveChange={activity.setTab}
          open={activity.open}
          onOpenChange={activity.setOpen}
        />
        <SidePanel
          label="Service order details"
          title="Details"
          sections={sections}
          ask={ask}
          active={panel.tab}
          onActiveChange={panel.setTab}
          open={panel.open}
          onOpenChange={panel.setOpen}
        />
      </div>

      <ScheduleVisitDialog orderId={scheduleOpen ? order.id : null} onClose={() => setScheduleOpen(false)} />

      <AlertDialog open={confirmCancel} onOpenChange={setConfirmCancel}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Cancel this service order?</AlertDialogTitle>
            <AlertDialogDescription>
              The job is called off and nothing is invoiced. The order and its history stay, marked cancelled.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Keep it</AlertDialogCancel>
            <AlertDialogAction onClick={cancel} className="bg-destructive text-destructive-foreground hover:bg-destructive/90">
              Cancel order
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </AdminLayout>
  );
}
