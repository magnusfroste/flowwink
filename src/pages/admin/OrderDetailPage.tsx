import { logger } from '@/lib/logger';
import { useEffect } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Activity, ExternalLink, Package, PanelRight, Share } from 'lucide-react';
import { toast } from 'sonner';
import { supabase } from '@/integrations/supabase/client';
import type { Tables } from '@/integrations/supabase/types';
import { AdminLayout } from '@/components/admin/AdminLayout';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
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
import { EntityTags } from '@/components/admin/EntityTags';
import { EntityFollowers } from '@/components/admin/EntityFollowers';
import { FulfillmentStepper } from '@/components/admin/orders/FulfillmentStepper';
import { FulfillmentActions } from '@/components/admin/orders/FulfillmentActions';
import { OrderLineFulfillment } from '@/components/admin/orders/OrderLineFulfillment';
import { OrderEventHistory } from '@/components/admin/orders/OrderEventHistory';
import { ORDER_STATUS_LABELS, ORDER_PAYMENT_STATUS_OPTIONS, ORDER_FULFILLMENT_LABELS, orderNumber } from '@/lib/order-labels';
import { useSidePanelState } from '@/hooks/useSidePanelState';
import { TechnicalDetails } from '@/components/admin/side-panel/TechnicalDetails';
import { useAuth } from '@/hooks/useAuth';
import { usePlatformFormat } from '@/hooks/usePlatformFormat';
import { cn } from '@/lib/utils';

type Order = Tables<'orders'>;
type OrderItem = Tables<'order_items'>;

/*
 * An order is a record, like a contact (docs/contributing/admin-surfaces.md):
 * the middle is what was bought, where it goes and how far it has come;
 * Activity — notes and tasks, the order's history, what the agents did —
 * open by default; the side panel — payment status, customer, invoice, tags,
 * followers, payment references — with Ask in its head. Below BOTH_FIT one
 * at a time. Until 2026-12-15 the order was a dialog over the order list with
 * no address of its own.
 */
const BOTH_FIT = 1600;

export default function OrderDetailPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { formatCurrency, formatDateTime } = usePlatformFormat();
  const { isWriter } = useAuth();
  const panel = useSidePanelState('order', 'order');
  const activity = useSidePanelState('order-activity', 'timeline', true);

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

  const { data: order, isLoading } = useQuery({
    queryKey: ['orders', 'one', id],
    enabled: !!id,
    queryFn: async () => {
      const { data, error } = await supabase.from('orders').select('*').eq('id', id!).maybeSingle();
      if (error) throw error;
      return data as Order | null;
    },
  });

  const { data: items = [] } = useQuery({
    queryKey: ['order-items', id],
    enabled: !!id,
    queryFn: async () => {
      const { data, error } = await supabase.from('order_items').select('*').eq('order_id', id!);
      if (error) throw error;
      return data as OrderItem[];
    },
  });

  // The order's invoice, by the real key or the legacy `order:<uuid>` note —
  // the same two linkages the list reads. A cancelled invoice is not the
  // order's: the order can be invoiced again.
  const { data: invoice } = useQuery({
    queryKey: ['order-invoice', id],
    enabled: !!id,
    queryFn: async () => {
      const { data, error } = await supabase
        .from('invoices')
        .select('id, invoice_number, status')
        .or(`order_id.eq.${id},notes.ilike.*order:${id}*`)
        .neq('status', 'cancelled')
        .limit(1)
        .maybeSingle();
      if (error) throw error;
      return data as { id: string; invoice_number: string; status: string } | null;
    },
  });

  const refresh = () => {
    queryClient.invalidateQueries({ queryKey: ['orders'] });
    queryClient.invalidateQueries({ queryKey: ['order-items', id] });
  };

  const updateStatus = useMutation({
    mutationFn: async ({ status, prevStatus }: { status: string; prevStatus: string }) => {
      const { error } = await supabase.from('orders').update({ status }).eq('id', id!);
      if (error) throw error;
      const { data: userData } = await supabase.auth.getUser();
      const { error: auditError } = await supabase.from('audit_logs').insert({
        entity_type: 'order',
        entity_id: id!,
        action: 'order.status_changed',
        user_id: userData.user?.id ?? null,
        metadata: { from: prevStatus, to: status },
      });
      if (auditError) logger.warn('[order] status change not written to the audit log', auditError.message);
    },
    onSuccess: () => {
      refresh();
      queryClient.invalidateQueries({ queryKey: ['order-audit-logs', id] });
      toast.success('Order status updated');
    },
    onError: () => toast.error('Could not update status'),
  });

  const sendConfirmation = useMutation({
    mutationFn: async () => {
      const { error } = await supabase.functions.invoke('comms-send', { body: { kind: 'order_confirmation', orderId: id } });
      if (error) throw error;
    },
    onSuccess: () => {
      refresh();
      toast.success('Order confirmation sent');
    },
    onError: (error) => {
      logger.error('Failed to send confirmation:', error);
      toast.error('Could not send order confirmation');
    },
  });

  const createInvoice = useMutation({
    mutationFn: async () => {
      const { data, error } = await supabase.functions.invoke('agent-execute', {
        body: { skill_name: 'send_invoice_for_order', arguments: { order_id: id }, agent_type: 'flowpilot' },
      });
      if (error) throw error;
      const result = (data?.result ?? data) as { invoice_id: string; invoice_number: string };
      if (!result?.invoice_id) throw new Error('No invoice returned');
      return result;
    },
    onSuccess: (result) => {
      toast.success(`Invoice ${result.invoice_number} ready`, {
        action: { label: 'Open', onClick: () => navigate(`/admin/invoices/${result.invoice_id}`) },
      });
      queryClient.invalidateQueries({ queryKey: ['order-invoice', id] });
      queryClient.invalidateQueries({ queryKey: ['orders-invoice-map'] });
    },
    onError: (e: Error) => toast.error(`Could not create invoice: ${e.message}`),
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

  if (!order) {
    return (
      <AdminLayout>
        <div className="py-12 text-center">
          <Package className="mx-auto mb-4 h-12 w-12 text-muted-foreground opacity-50" />
          <p className="text-muted-foreground">Order not found</p>
          <Button variant="outline" className="mt-4" asChild>
            <Link to="/admin/orders">Back to orders</Link>
          </Button>
        </div>
      </AdminLayout>
    );
  }

  const number = orderNumber(order.id);
  const fulfillment = order.fulfillment_status || 'unfulfilled';
  const iconBtn = 'h-8 w-8 p-0 text-muted-foreground hover:text-foreground';
  const day = (ts: string) => formatDateTime(ts, { year: 'numeric', month: 'short', day: 'numeric', hour: undefined, minute: undefined });
  const customer360 = order.customer_email ? `/admin/customer/${encodeURIComponent(order.customer_email)}` : null;
  const shippable = !!(order.shipping_address_line1 || order.shipping_method);
  const copyLink = async () => {
    await navigator.clipboard.writeText(window.location.href);
    toast.success('Link copied — colleagues with access open this order');
  };

  /* The Activity panel: what happens with the order. */
  const activitySections: SidePanelSection[] = [
    {
      id: 'timeline',
      label: 'Notes & tasks',
      content: <EntityActivityTimeline entityType="order" entityId={order.id} compact bare />,
    },
    { id: 'history', label: 'History', content: <OrderEventHistory order={order} /> },
    {
      id: 'agents',
      label: 'Agents',
      content: <AgentWorkList scope={{ orderId: order.id }} empty="No agent has changed anything on this order yet." />,
    },
  ];

  /* The side panel: what we know about the order, closed until asked for. */
  const sections: SidePanelSection[] = [
    {
      id: 'order',
      label: 'Order',
      content: (
        <div className="space-y-6 text-[13px]">
          <section className="space-y-1">
            <p className="font-sans text-xs font-medium text-muted-foreground">Payment status</p>
            <Select
              value={order.status}
              onValueChange={(status) => updateStatus.mutate({ status, prevStatus: order.status })}
            >
              <SelectTrigger className="h-8 w-full text-xs" aria-label="Payment status"><SelectValue /></SelectTrigger>
              <SelectContent>
                {ORDER_PAYMENT_STATUS_OPTIONS.map(([k, v]) => <SelectItem key={k} value={k}>{v}</SelectItem>)}
                {/* A legacy row still on 'shipped' (#249) must remain
                    selectable, or the picker renders blank and the operator
                    cannot see — let alone correct — it. */}
                {!ORDER_PAYMENT_STATUS_OPTIONS.some(([k]) => k === order.status) && (
                  <SelectItem value={order.status}>{ORDER_STATUS_LABELS[order.status] || order.status}</SelectItem>
                )}
              </SelectContent>
            </Select>
          </section>

          <section className="space-y-1.5">
            <p className="font-sans text-xs font-medium text-muted-foreground">Customer</p>
            <p>{order.customer_name || (order.customer_email ? 'No name given' : 'No customer given')}</p>
            {order.customer_email && (
              <a href={`mailto:${order.customer_email}`} className="block truncate text-muted-foreground hover:underline">{order.customer_email}</a>
            )}
            {customer360 && (
              <Link to={customer360} className="block text-muted-foreground hover:text-foreground hover:underline">Open Customer 360°</Link>
            )}
          </section>

          <section className="space-y-1.5">
            <p className="font-sans text-xs font-medium text-muted-foreground">Invoice</p>
            {invoice ? (
              <Link to={`/admin/invoices/${invoice.id}`} className="block hover:underline">{invoice.invoice_number}</Link>
            ) : (
              <div className="flex items-center justify-between gap-2">
                <span className="text-muted-foreground">Not invoiced</span>
                <Button
                  size="sm"
                  variant="outline"
                  className="h-7 text-xs"
                  onClick={() => createInvoice.mutate()}
                  disabled={createInvoice.isPending || !order.customer_email}
                >
                  {createInvoice.isPending ? 'Creating…' : 'Create invoice'}
                </Button>
              </div>
            )}
          </section>

          <section className="space-y-2">
            <p className="font-sans text-xs font-medium text-muted-foreground">Tags</p>
            <EntityTags entityType="order" entityId={order.id} scope="order" compact />
          </section>
          <section className="space-y-2">
            <p className="font-sans text-xs font-medium text-muted-foreground">Followers</p>
            <EntityFollowers entityType="order" entityId={order.id} compact />
          </section>

          <section className="space-y-1 text-xs text-muted-foreground">
            <p>Placed {formatDateTime(order.created_at)}</p>
            {order.confirmation_sent_at && <p>Confirmation sent {formatDateTime(order.confirmation_sent_at)}</p>}
          </section>
          <TechnicalDetails items={[['Order id', order.id], ['Stripe Checkout', order.stripe_checkout_id], ['Stripe payment intent', order.stripe_payment_intent]]} />
        </div>
      ),
    },
  ];
  const ask = isWriter ? (
    <AskTab
      subject={`the order ${number} (order id ${order.id}) from ${order.customer_name || order.customer_email}`}
      intro="Ask FlowPilot about this order. Your question opens in FlowChat, where it reads the order, the customer and the stock."
      suggestions={[
        'What is left before this order is delivered?',
        'Summarise this customer’s orders',
        'Draft a delivery update to the customer',
      ]}
    />
  ) : undefined;

  return (
    <AdminLayout>
      {/* The top bar: where you are on the left, what you can do on the right. */}
      <div className="mb-6 flex flex-wrap items-center justify-between gap-2">
        <nav aria-label="Breadcrumb" className="flex min-w-0 items-center gap-1.5 text-[13px] text-muted-foreground">
          <Link to="/admin/orders" className="shrink-0 hover:text-foreground">Orders</Link>
          <span aria-hidden="true">/</span>
          {/* The order number is its menu (RecordTitleMenu), as a contact's name is. */}
          <RecordTitleMenu name={number} label={`${number} — actions`}>
            <DropdownMenuItem onSelect={copyLink}>Copy link</DropdownMenuItem>
            <DropdownMenuItem onSelect={() => sendConfirmation.mutate()} disabled={sendConfirmation.isPending}>
              Send order confirmation
            </DropdownMenuItem>
            {invoice ? (
              <DropdownMenuItem onSelect={() => navigate(`/admin/invoices/${invoice.id}`)}>Open invoice {invoice.invoice_number}</DropdownMenuItem>
            ) : (
              <DropdownMenuItem onSelect={() => createInvoice.mutate()} disabled={createInvoice.isPending || !order.customer_email}>
                Create invoice
              </DropdownMenuItem>
            )}
            {customer360 && <DropdownMenuItem onSelect={() => navigate(customer360)}>Open Customer 360°</DropdownMenuItem>}
            <DropdownMenuItem onSelect={() => showPanel('activity', 'history')}>Order history</DropdownMenuItem>
            <DropdownMenuSeparator />
            <DropdownMenuItem onSelect={() => navigate('/admin/inventory?tab=pickpack')}>Pick &amp; Pack</DropdownMenuItem>
          </RecordTitleMenu>
        </nav>
        <div className="flex items-center gap-1">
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
            title="Activity — notes and tasks, history, agents"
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
            title="Details — payment, customer, invoice, tags, Ask"
          >
            <PanelRight className="h-4 w-4" />
          </Button>
        </div>
      </div>

      <div className="flex items-start gap-6">
        <main className="min-w-0 flex-1">
          <ReadingColumn width="record" className="space-y-10 pb-24">
            <header>
              <h1 className="text-3xl font-semibold leading-tight tracking-tight">{order.customer_name || order.customer_email || number}</h1>
              {/* ONE line: what it is worth, where it stands, since when. */}
              <p className="mt-2 flex flex-wrap items-center gap-x-1.5 text-[13px] text-muted-foreground">
                <span>{formatCurrency(order.total_cents, order.currency)}</span>
                <span aria-hidden="true">·</span>
                <button type="button" onClick={() => showPanel('details', 'order')} className="hover:text-foreground hover:underline">
                  {ORDER_STATUS_LABELS[order.status] || order.status}
                </button>
                <span aria-hidden="true">·</span>
                <span>{ORDER_FULFILLMENT_LABELS[fulfillment] || fulfillment}</span>
                <span aria-hidden="true">·</span>
                <span>Placed {day(order.created_at)}</span>
                {invoice ? (
                  <>
                    <span aria-hidden="true">·</span>
                    <Link to={`/admin/invoices/${invoice.id}`} className="hover:text-foreground hover:underline">{invoice.invoice_number}</Link>
                  </>
                ) : null}
              </p>
            </header>

            {/* What was bought. */}
            <section>
              <h2 className="mb-3 text-sm font-medium">
                Products <span className="font-normal text-muted-foreground">· {items.length}</span>
              </h2>
              <ul className="divide-y">
                {items.map((item) => (
                  <li key={item.id} className="flex items-baseline justify-between gap-4 py-2.5">
                    <span className="min-w-0">
                      <span className="block truncate font-medium">{item.product_name}</span>
                      <span className="block text-[13px] text-muted-foreground">
                        {item.quantity} × {formatCurrency(item.price_cents, order.currency)}
                      </span>
                    </span>
                    <span className="shrink-0 tabular-nums">{formatCurrency(item.price_cents * item.quantity, order.currency)}</span>
                  </li>
                ))}
                {order.shipping_cost_cents != null && order.shipping_cost_cents > 0 && (
                  <li className="flex items-baseline justify-between gap-4 py-2.5 text-[13px] text-muted-foreground">
                    <span>Shipping{order.shipping_method ? ` · ${order.shipping_method}` : ''}</span>
                    <span className="tabular-nums">{formatCurrency(order.shipping_cost_cents, order.currency)}</span>
                  </li>
                )}
                {order.discount_cents ? (
                  <li className="flex items-baseline justify-between gap-4 py-2.5 text-[13px] text-muted-foreground">
                    <span>Discount{order.discount_code ? ` · ${order.discount_code}` : ''}</span>
                    <span className="tabular-nums">−{formatCurrency(order.discount_cents, order.currency)}</span>
                  </li>
                ) : null}
                <li className="flex items-baseline justify-between gap-4 py-2.5 font-semibold">
                  <span>Total</span>
                  <span className="tabular-nums">{formatCurrency(order.total_cents, order.currency)}</span>
                </li>
              </ul>
            </section>

            {/* Where it goes. */}
            {shippable && (
              <section className="grid gap-6 sm:grid-cols-2">
                {order.shipping_address_line1 && (
                  <div className="text-[15px] leading-relaxed">
                    <h2 className="mb-2 text-sm font-medium">Deliver to</h2>
                    <p>{order.shipping_name || order.customer_name}</p>
                    <p>{order.shipping_address_line1}</p>
                    {order.shipping_address_line2 && <p>{order.shipping_address_line2}</p>}
                    <p>{order.shipping_postal_code} {order.shipping_city}</p>
                    <p>{order.shipping_country}</p>
                    {order.shipping_phone && <p className="text-[13px] text-muted-foreground">{order.shipping_phone}</p>}
                  </div>
                )}
                {order.shipping_method && (
                  <div className="text-[15px]">
                    <h2 className="mb-2 text-sm font-medium">Delivery method</h2>
                    <p>{order.shipping_method}</p>
                  </div>
                )}
              </section>
            )}

            {/* How far it has come. */}
            <section className="space-y-4">
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-sm font-medium">Fulfillment</h2>
                <Button variant="ghost" size="sm" className="h-7 gap-1.5 text-xs text-muted-foreground" onClick={() => navigate('/admin/inventory?tab=pickpack')}>
                  Pick &amp; Pack <ExternalLink className="h-3.5 w-3.5" />
                </Button>
              </div>
              <FulfillmentStepper
                status={fulfillment}
                pickedAt={order.picked_at}
                packedAt={order.packed_at}
                shippedAt={order.shipped_at}
                deliveredAt={order.delivered_at}
              />
              {order.tracking_number && (
                <p className="text-[13px]">
                  <span className="text-muted-foreground">Tracking: </span>
                  {order.tracking_url ? (
                    <a href={order.tracking_url} target="_blank" rel="noopener noreferrer" className="underline">{order.tracking_number}</a>
                  ) : (
                    <span className="font-mono">{order.tracking_number}</span>
                  )}
                </p>
              )}
              <FulfillmentActions
                orderId={order.id}
                currentStatus={fulfillment}
                trackingNumber={order.tracking_number}
                trackingUrl={order.tracking_url}
                fulfillmentNotes={order.fulfillment_notes}
                onUpdated={refresh}
              />
              {items.length > 0 && (
                <div className="pt-2">
                  <h3 className="mb-2 text-[13px] font-medium text-muted-foreground">Per line</h3>
                  <OrderLineFulfillment
                    orderId={order.id}
                    lines={items.map((i) => ({
                      id: i.id,
                      product_name: i.product_name,
                      quantity: Number(i.quantity),
                      qty_fulfilled: (i as OrderItem & { qty_fulfilled?: number }).qty_fulfilled ?? 0,
                    }))}
                  />
                </div>
              )}
            </section>
          </ReadingColumn>
        </main>

        <SidePanel
          label="Order activity"
          title="Activity"
          sections={activitySections}
          active={activity.tab}
          onActiveChange={activity.setTab}
          open={activity.open}
          onOpenChange={activity.setOpen}
        />
        <SidePanel
          label="Order details"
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
