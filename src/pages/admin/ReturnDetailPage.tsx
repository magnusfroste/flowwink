import { logger } from '@/lib/logger';
import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Activity, CheckCircle2, PackageCheck, PanelRight, Share, Undo2 } from 'lucide-react';
import { toast } from 'sonner';
import { supabase } from '@/integrations/supabase/client';
import { AdminLayout } from '@/components/admin/AdminLayout';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { Textarea } from '@/components/ui/textarea';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { SidePanel, type SidePanelSection } from '@/components/admin/side-panel/SidePanel';
import { RecordTitleMenu } from '@/components/admin/side-panel/RecordTitleMenu';
import { ReadingColumn } from '@/components/admin/side-panel/ReadingColumn';
import { AskTab } from '@/components/admin/side-panel/AskTab';
import { AgentWorkList } from '@/components/admin/crm/RecordAgentWork';
import { EntityActivityTimeline } from '@/components/admin/EntityActivityTimeline';
import { InspectDialog, RefundDialog, type ReturnRow } from '@/components/admin/returns/ReturnActions';
import { useReturnSteps } from '@/hooks/useReturnSteps';
import { ReturnItemsList, ReturnLabelForm, ReturnPickups, ReturnVendorReturns } from '@/components/admin/returns/ReturnParts';
import {
  RETURN_STATUS_LABELS,
  canRefund,
  nextReturnStep,
  reasonLabel,
  returnHistory,
  returnRemaining,
} from '@/lib/return-labels';
import { orderNumber } from '@/lib/order-labels';
import { useSidePanelState } from '@/hooks/useSidePanelState';
import { TechnicalDetails } from '@/components/admin/side-panel/TechnicalDetails';
import { useAuth } from '@/hooks/useAuth';
import { usePlatformFormat } from '@/hooks/usePlatformFormat';
import { cn } from '@/lib/utils';

/** The row as the page reads it: the list's fields, the stamps and the notes. */
type ReturnRecord = ReturnRow & {
  approved_at: string | null;
  received_at: string | null;
  inspected_at: string | null;
  inspection_notes: string | null;
  internal_notes: string | null;
  customer_notes: string | null;
  refund_method: string | null;
  refund_processed_at: string | null;
  updated_at: string;
};

/*
 * A return (RMA) is a record, like a contact (docs/contributing/admin-surfaces.md):
 * the middle is what comes back, why, and where the money stands; Activity —
 * history, pickups, what goes back to the supplier, notes and tasks, what the
 * agents did — open by default; the side panel — customer and order, the
 * label and the confirmation mail, internal notes — with Ask in its head.
 * Below BOTH_FIT one at a time. Until 2026-12-17 a return was a drawer with
 * four tabs over the returns list, with no address of its own.
 */
const BOTH_FIT = 1600;
const sectionLabel = 'font-sans text-xs font-medium text-muted-foreground';

export default function ReturnDetailPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { formatCurrency, formatDateTime } = usePlatformFormat();
  const { isWriter } = useAuth();
  const panel = useSidePanelState('return', 'return');
  const activity = useSidePanelState('return-activity', 'history', true);
  const { approve, receive } = useReturnSteps();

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

  const { data: ret, isLoading } = useQuery({
    queryKey: ['returns', 'one', id],
    enabled: !!id,
    queryFn: async () => {
      const { data, error } = await supabase
        .from('returns')
        .select('*, orders(customer_name, customer_email)')
        .eq('id', id!)
        .maybeSingle();
      if (error) throw error;
      return data as unknown as ReturnRecord | null;
    },
  });

  // A return line names the order line, not the product: the names are the order's.
  const { data: names = {} } = useQuery({
    queryKey: ['order-items', ret?.order_id, 'names'],
    enabled: !!ret?.order_id,
    queryFn: async () => {
      const { data, error } = await supabase.from('order_items').select('id, product_name').eq('order_id', ret!.order_id);
      if (error) {
        logger.warn('[return] order lines not read', error.message);
        return {};
      }
      return Object.fromEntries((data ?? []).map((l) => [l.id, l.product_name])) as Record<string, string>;
    },
  });

  const [notes, setNotes] = useState<string | null>(null);
  const saveNotes = useMutation({
    mutationFn: async (internal_notes: string) => {
      const { error } = await supabase.from('returns').update({ internal_notes: internal_notes || null }).eq('id', id!);
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['returns', 'one', id] });
      toast.success('Internal notes saved');
    },
    onError: (e: Error) => toast.error(e.message),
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

  if (!ret) {
    return (
      <AdminLayout>
        <div className="py-12 text-center">
          <Undo2 className="mx-auto mb-4 h-12 w-12 text-muted-foreground opacity-50" />
          <p className="text-muted-foreground">Return not found</p>
          <Button variant="outline" className="mt-4" asChild>
            <Link to="/admin/returns">Back to returns</Link>
          </Button>
        </div>
      </AdminLayout>
    );
  }

  const step = nextReturnStep(ret.status);
  const remaining = returnRemaining(ret);
  const refunded = ret.refunded_cents ?? ret.refund_amount_cents ?? 0;
  const customer = ret.orders?.customer_name || ret.orders?.customer_email || null;
  const customer360 = ret.orders?.customer_email ? `/admin/customer/${encodeURIComponent(ret.orders.customer_email)}` : null;
  const history = returnHistory(ret);
  const iconBtn = 'h-8 w-8 p-0 text-muted-foreground hover:text-foreground';
  const day = (ts: string) => formatDateTime(ts, { year: 'numeric', month: 'short', day: 'numeric', hour: undefined, minute: undefined });
  const money = (c: number | null | undefined) => formatCurrency(c ?? 0, ret.refund_currency);
  const copyLink = async () => {
    await navigator.clipboard.writeText(window.location.href);
    toast.success('Link copied — colleagues with access open this return');
  };

  /* The page's next step, drawn as its primary action. */
  const primary = step === 'approve' ? (
    <Button size="sm" className="h-8 rounded-full px-3" onClick={() => approve.mutate(ret.id)} disabled={approve.isPending}>
      <CheckCircle2 className="mr-1.5 h-3.5 w-3.5" /> Approve
    </Button>
  ) : step === 'receive' ? (
    <Button size="sm" className="h-8 rounded-full px-3" onClick={() => receive.mutate(ret.id)} disabled={receive.isPending}>
      <PackageCheck className="mr-1.5 h-3.5 w-3.5" /> Receive
    </Button>
  ) : step === 'inspect' ? (
    <InspectDialog returnRow={ret} trigger="primary" />
  ) : step === 'refund' ? (
    <RefundDialog returnRow={ret} trigger="primary" />
  ) : null;

  /* The Activity panel: what happens with the return. */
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
    { id: 'pickup', label: 'Pickup', content: <ReturnPickups rmaId={ret.id} /> },
    { id: 'supplier', label: 'Back to supplier', content: <ReturnVendorReturns rmaId={ret.id} /> },
    {
      id: 'timeline',
      label: 'Notes & tasks',
      content: <EntityActivityTimeline entityType="return" entityId={ret.id} compact bare />,
    },
    {
      id: 'agents',
      label: 'Agents',
      content: <AgentWorkList scope={{ returnId: ret.id }} empty="No agent has changed anything on this return yet." />,
    },
  ];

  /* The side panel: what we know about the return, closed until asked for. */
  const sections: SidePanelSection[] = [
    {
      id: 'return',
      label: 'Return',
      content: (
        <div className="space-y-6 text-[13px]">
          <section className="space-y-1.5">
            <p className={sectionLabel}>Customer</p>
            <p>{ret.orders?.customer_name || (ret.orders?.customer_email ? 'No name given' : 'No customer given')}</p>
            {ret.orders?.customer_email && (
              <a href={`mailto:${ret.orders.customer_email}`} className="block truncate text-muted-foreground hover:underline">{ret.orders.customer_email}</a>
            )}
            {customer360 && (
              <Link to={customer360} className="block text-muted-foreground hover:text-foreground hover:underline">Open Customer 360°</Link>
            )}
          </section>
          <section className="space-y-1.5">
            <p className={sectionLabel}>Order</p>
            <Link to={`/admin/orders/${ret.order_id}`} className="block hover:underline">{orderNumber(ret.order_id)}</Link>
          </section>
          <section className="space-y-1.5">
            <p className={sectionLabel}>Internal notes</p>
            <Textarea
              rows={3}
              className="text-xs"
              placeholder="Only staff read this"
              value={notes ?? ret.internal_notes ?? ''}
              onChange={(e) => setNotes(e.target.value)}
              onBlur={() => {
                if (notes !== null && notes !== (ret.internal_notes ?? '')) saveNotes.mutate(notes);
              }}
            />
          </section>
          <section className="space-y-1 text-xs text-muted-foreground">
            <p>Opened {formatDateTime(ret.created_at)}</p>
            {ret.refund_method && <p>Refund method: {ret.refund_method}</p>}
          </section>
          <TechnicalDetails items={[['Return id', ret.id]]} />
        </div>
      ),
    },
    { id: 'label', label: 'Label & mail', content: <ReturnLabelForm returnRow={ret} /> },
  ];
  const ask = isWriter ? (
    <AskTab
      subject={`the return ${ret.rma_number} (return id ${ret.id}) on order ${ret.order_id}${customer ? ` from ${customer}` : ''}`}
      intro="Ask FlowPilot about this return. Your question opens in FlowChat, where it reads the return, the order and the customer."
      suggestions={[
        'What is left before this return is settled?',
        'Has this customer returned things before?',
        'Draft a reply to the customer about this return',
      ]}
    />
  ) : undefined;

  return (
    <AdminLayout>
      {/* The top bar: where you are on the left, what you can do on the right. */}
      <div className="mb-6 flex flex-wrap items-center justify-between gap-2">
        <nav aria-label="Breadcrumb" className="flex min-w-0 items-center gap-1.5 text-[13px] text-muted-foreground">
          <Link to="/admin/returns" className="shrink-0 hover:text-foreground">Returns</Link>
          <span aria-hidden="true">/</span>
          {/* The RMA number is its menu (RecordTitleMenu), as a contact's name is. */}
          <RecordTitleMenu name={ret.rma_number} label={`${ret.rma_number} — actions`}>
            <DropdownMenuItem onSelect={copyLink}>Copy link</DropdownMenuItem>
            {step === 'approve' && <DropdownMenuItem onSelect={() => approve.mutate(ret.id)}>Approve</DropdownMenuItem>}
            {step === 'receive' && <DropdownMenuItem onSelect={() => receive.mutate(ret.id)}>Receive and restock</DropdownMenuItem>}
            <DropdownMenuItem onSelect={() => showPanel('details', 'label')}>Return label and confirmation</DropdownMenuItem>
            <DropdownMenuItem onSelect={() => showPanel('activity', 'pickup')}>Book a pickup</DropdownMenuItem>
            <DropdownMenuItem onSelect={() => showPanel('activity', 'supplier')}>Send back to supplier</DropdownMenuItem>
            <DropdownMenuItem onSelect={() => showPanel('activity', 'history')}>History</DropdownMenuItem>
            <DropdownMenuSeparator />
            <DropdownMenuItem onSelect={() => navigate(`/admin/orders/${ret.order_id}`)}>Open order {orderNumber(ret.order_id)}</DropdownMenuItem>
            {customer360 && <DropdownMenuItem onSelect={() => navigate(customer360)}>Open Customer 360°</DropdownMenuItem>}
          </RecordTitleMenu>
        </nav>
        <div className="flex items-center gap-1">
          {primary}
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
            title="Activity — history, pickup, supplier, notes, agents"
          >
            <Activity className="h-4 w-4" />
          </Button>
          <Button
            variant="ghost"
            size="sm"
            className={cn(iconBtn, panel.open && 'bg-muted text-foreground')}
            onClick={() => togglePanel('details')}
            aria-label={panel.open ? 'Hide return details' : 'Show return details'}
            aria-pressed={panel.open}
            title="Details — customer, order, label, notes, Ask"
          >
            <PanelRight className="h-4 w-4" />
          </Button>
        </div>
      </div>

      <div className="flex items-start gap-6">
        <main className="min-w-0 flex-1">
          <ReadingColumn width="record" className="space-y-10 pb-24">
            <header>
              <h1 className="text-3xl font-semibold leading-tight tracking-tight">{ret.rma_number}</h1>
              {/* ONE line: where it stands, why, whose, since when. */}
              <p className="mt-2 flex flex-wrap items-center gap-x-1.5 text-[13px] text-muted-foreground">
                <button type="button" onClick={() => showPanel('activity', 'history')} className="hover:text-foreground hover:underline">
                  {RETURN_STATUS_LABELS[ret.status] || ret.status}
                </button>
                <span aria-hidden="true">·</span>
                <span>{reasonLabel(ret.reason_code)}</span>
                {customer && (
                  <>
                    <span aria-hidden="true">·</span>
                    <button type="button" onClick={() => showPanel('details', 'return')} className="hover:text-foreground hover:underline">{customer}</button>
                  </>
                )}
                <span aria-hidden="true">·</span>
                <Link to={`/admin/orders/${ret.order_id}`} className="hover:text-foreground hover:underline">Order {orderNumber(ret.order_id)}</Link>
                <span aria-hidden="true">·</span>
                <span>Opened {day(ret.created_at)}</span>
              </p>
            </header>

            {(ret.reason || ret.customer_notes) && (
              <section data-return-reason>
                <p className={cn(sectionLabel, 'mb-2')}>What the customer said</p>
                {ret.reason && <p className="whitespace-pre-wrap text-[15px] leading-relaxed">{ret.reason}</p>}
                {ret.customer_notes && <p className="mt-2 whitespace-pre-wrap text-[15px] leading-relaxed">{ret.customer_notes}</p>}
              </section>
            )}

            {/* What comes back, and what happens to each line. */}
            <section>
              <p className={cn(sectionLabel, 'mb-2')}>Items</p>
              <ReturnItemsList returnId={ret.id} names={names} currency={ret.refund_currency} />
            </section>

            {/* Where the money stands. */}
            <section data-return-refund>
              <p className={cn(sectionLabel, 'mb-2')}>Refund</p>
              <dl className="divide-y text-[15px]">
                <div className="flex justify-between gap-4 py-2"><dt className="text-muted-foreground">Items</dt><dd className="tabular-nums">{money(ret.total_amount_cents)}</dd></div>
                {(ret.restocking_fee_cents ?? 0) > 0 && (
                  <div className="flex justify-between gap-4 py-2"><dt className="text-muted-foreground">Restocking fee</dt><dd className="tabular-nums">−{money(ret.restocking_fee_cents)}</dd></div>
                )}
                <div className="flex justify-between gap-4 py-2"><dt className="text-muted-foreground">Refunded</dt><dd className="tabular-nums">{money(refunded)}</dd></div>
                <div className="flex justify-between gap-4 py-2 font-semibold"><dt>Left to refund</dt><dd className="tabular-nums">{money(remaining)}</dd></div>
              </dl>
              {canRefund(ret.status) && step !== 'refund' && (
                <div className="mt-3"><RefundDialog returnRow={ret} /></div>
              )}
            </section>

            {ret.inspection_notes && (
              <section>
                <p className={cn(sectionLabel, 'mb-2')}>Inspection</p>
                <p className="whitespace-pre-wrap text-[15px] leading-relaxed">{ret.inspection_notes}</p>
              </section>
            )}
          </ReadingColumn>
        </main>

        <SidePanel
          label="Return activity"
          title="Activity"
          sections={activitySections}
          active={activity.tab}
          onActiveChange={activity.setTab}
          open={activity.open}
          onOpenChange={activity.setOpen}
        />
        <SidePanel
          label="Return details"
          title="Details"
          sections={sections}
          ask={ask}
          active={panel.tab}
          onActiveChange={panel.setTab}
          open={panel.open}
          onOpenChange={panel.setOpen}
        />
      </div>
    </AdminLayout>
  );
}
