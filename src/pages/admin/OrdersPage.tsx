import { useEffect, useState } from 'react';

import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { AdminLayout } from '@/components/admin/AdminLayout';
import { AdminPageHeader } from '@/components/admin/AdminPageHeader';
import { AdminPageContainer } from '@/components/admin/AdminPageContainer';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Separator } from '@/components/ui/separator';
import { toast } from 'sonner';
import { usePlatformFormat } from '@/hooks/usePlatformFormat';
import { Package, Eye, RefreshCw, ShoppingBag, TrendingUp, Clock, CheckCircle, Loader2, UserSearch, X, FileText, ExternalLink } from 'lucide-react';
import { Checkbox } from '@/components/ui/checkbox';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import type { Tables } from '@/integrations/supabase/types';
import { SavedViewsMenu } from '@/components/admin/SavedViewsMenu';
import { formatTotals, sumByCurrency } from '@/lib/currency-totals';
import { ORDER_STATUS_LABELS, ORDER_PAYMENT_STATUS_OPTIONS, ORDER_FULFILLMENT_LABELS, orderNumber } from '@/lib/order-labels';

type Order = Tables<'orders'>;

const STATUS_LABELS = ORDER_STATUS_LABELS;
const PAYMENT_STATUS_OPTIONS = ORDER_PAYMENT_STATUS_OPTIONS;
const FULFILLMENT_LABELS = ORDER_FULFILLMENT_LABELS;

const FULFILLMENT_COLORS: Record<string, string> = {
  unfulfilled: 'bg-muted text-muted-foreground',
  picked: 'bg-amber-500/10 text-amber-600 border-amber-500/20',
  packed: 'bg-blue-500/10 text-blue-600 border-blue-500/20',
  shipped: 'bg-indigo-500/10 text-indigo-600 border-indigo-500/20',
  delivered: 'bg-emerald-500/10 text-emerald-600 border-emerald-500/20',
};

const STATUS_COLORS: Record<string, string> = {
  pending: 'bg-yellow-100 text-yellow-800 dark:bg-yellow-900 dark:text-yellow-200',
  paid: 'bg-green-100 text-green-800 dark:bg-green-900 dark:text-green-200',
  shipped: 'bg-blue-100 text-blue-800 dark:bg-blue-900 dark:text-blue-200',
  completed: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-900 dark:text-emerald-200',
  cancelled: 'bg-red-100 text-red-800 dark:bg-red-900 dark:text-red-200',
  refunded: 'bg-purple-100 text-purple-800 dark:bg-purple-900 dark:text-purple-200',
  failed: 'bg-red-100 text-red-800 dark:bg-red-900 dark:text-red-200',
};

/**
 * How many orders this page loads at once. It is PostgREST's own default cap,
 * written down: unstated, the same truncation happens in silence and the page
 * simply looks like the whole order book.
 */
const ORDER_LIST_LIMIT = 1000;

export default function OrdersPage() {
  const { formatCurrency, formatDateTime } = usePlatformFormat();
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [activeViewId, setActiveViewId] = useState<string | null>(null);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());

  const toggleId = (id: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };
  const clearSelection = () => setSelectedIds(new Set());

  const bulkUpdateStatus = useMutation({
    mutationFn: async (status: string) => {
      const ids = Array.from(selectedIds);
      const { error } = await supabase.from('orders').update({ status }).in('id', ids);
      if (error) throw error;
      // Best-effort audit logs per order
      const { data: userData } = await supabase.auth.getUser();
      await supabase.from('audit_logs').insert(
        ids.map((id) => ({
          entity_type: 'order',
          entity_id: id,
          action: 'order.status_changed',
          user_id: userData.user?.id ?? null,
          metadata: { to: status, bulk: true },
        }))
      );
      return ids.length;
    },
    onSuccess: (count, status) => {
      toast.success(`Updated ${count} order${count === 1 ? '' : 's'} to ${status}`);
      clearSelection();
      queryClient.invalidateQueries({ queryKey: ['orders'] });
    },
    onError: (e: Error) => toast.error(`Bulk update failed: ${e.message}`),
  });

  const { data: orders, isLoading } = useQuery({
    queryKey: ['orders', statusFilter],
    queryFn: async () => {
      let query = supabase
        .from('orders')
        .select('*')
        // Explicit, because PostgREST would impose exactly this cap anyway and
        // not mention it. Stated in the query, the number can be compared
        // against the rows we got back — and the banner below can say so.
        .limit(ORDER_LIST_LIMIT)
        .order('created_at', { ascending: false });

      if (statusFilter !== 'all') {
        query = query.eq('status', statusFilter);
      }

      const { data, error } = await query;
      if (error) throw error;
      return data as Order[];
    },
  });

  // At the cap the list is a window, not the order book: the stat tiles below
  // count this window, and the "already invoiced" map only knows about orders
  // in it. Saying so beats a page that looks complete.
  const ordersAtLimit = (orders?.length ?? 0) >= ORDER_LIST_LIMIT;

  // The old address of an order (?order=<id>, in links and bookmarks) opens
  // its page now — an order is a record with an address of its own.
  const [searchParams] = useSearchParams();
  const oldAddress = searchParams.get('order');
  useEffect(() => {
    if (oldAddress) navigate(`/admin/orders/${oldAddress}`, { replace: true });
  }, [oldAddress, navigate]);


  // Map: order_id -> { id, invoice_number } for orders that already have invoices.
  //
  // This map decides whether a row offers "Create invoice". An order missing
  // from it is read as "not invoiced yet" — a conclusion drawn from ABSENCE,
  // which makes how the read is bounded a billing question, not a display one.
  //
  // It used to be `.ilike('notes', '%order:%')` with no limit: PostgREST stops
  // at 1000 rows and says nothing, so on any shop past its thousandth
  // order-linked invoice the tail was invisible and those orders were offered
  // an invoice they already had. The read is now bound by the QUESTION — the
  // orders this page is actually showing — not by the size of the invoice
  // table, so absence means absence (cure 2).
  //
  // Chunked because both filter forms put the order ids in the URL: 1000 uuids
  // in one request is a header a gateway will refuse, and a refused request
  // would look exactly like "no invoices exist".
  const orderIds = (orders ?? []).map((o) => o.id);
  const { data: invoiceByOrder } = useQuery({
    queryKey: ['orders-invoice-map', orderIds.join(',')],
    enabled: orderIds.length > 0,
    queryFn: async () => {
      const map: Record<string, { id: string; invoice_number: string }> = {};
      const CHUNK = 40;
      for (let i = 0; i < orderIds.length; i += CHUNK) {
        const chunk = orderIds.slice(i, i + CHUNK);
        // Two linkages, one request. `order_id` is the real FK and the only one
        // the business cannot edit by accident (migration 20260820220000); the
        // `order:<uuid>` note is the legacy marker, kept read-only for invoices
        // issued before that column existed — send_invoice_for_order heals a row
        // onto the column the first time it resolves one through prose.
        const filter = [
          `order_id.in.(${chunk.join(',')})`,
          ...chunk.map((id) => `notes.ilike.*order:${id}*`),
        ].join(',');
        const { data, error } = await supabase
          .from('invoices')
          .select('id, invoice_number, notes, order_id')
          .or(filter)
          // A cancelled invoice is not the order's invoice: the order can be
          // invoiced again, as send_invoice_for_order allows.
          .neq('status', 'cancelled');
        if (error) throw error;
        for (const inv of (data ?? []) as Array<{
          id: string; invoice_number: string; notes: string | null; order_id?: string | null;
        }>) {
          const linked = inv.order_id ?? /order:([0-9a-f-]{36})/i.exec(inv.notes ?? '')?.[1];
          if (linked) map[linked] = { id: inv.id, invoice_number: inv.invoice_number };
        }
      }
      return map;
    },
  });

  const createInvoiceMutation = useMutation({
    mutationFn: async (orderId: string) => {
      const { data, error } = await supabase.functions.invoke('agent-execute', {
        body: {
          skill_name: 'send_invoice_for_order',
          arguments: { order_id: orderId },
          agent_type: 'flowpilot',
        },
      });
      if (error) throw error;
      const result = (data?.result ?? data) as {
        invoice_id: string;
        invoice_number: string;
      };
      if (!result?.invoice_id) throw new Error('No invoice returned');
      return result;
    },
    onSuccess: (result) => {
      toast.success(`Invoice ${result.invoice_number} ready`, {
        action: {
          label: 'Open',
          onClick: () => navigate(`/admin/invoices/${result.invoice_id}`),
        },
      });
      queryClient.invalidateQueries({ queryKey: ['orders-invoice-map'] });
    },
    onError: (e: Error) => toast.error(`Could not create invoice: ${e.message}`),
  });

  // Stats
  const stats = {
    total: orders?.length || 0,
    pending: orders?.filter(o => o.status === 'pending').length || 0,
    paid: orders?.filter(o => o.status === 'paid').length || 0,
    totalRevenue: sumByCurrency(orders?.filter(o => o.status === 'paid' || o.status === 'completed'), (o) => o.total_cents, (o) => o.currency),
  };

  return (
    <AdminLayout>
      <AdminPageContainer>
        <AdminPageHeader
          title="Orders"
          description="Manage and track customer orders"
        />

        {ordersAtLimit && (
          <div className="mb-4 rounded-md border border-amber-500/30 bg-amber-500/10 px-4 py-3 text-sm text-amber-900 dark:text-amber-200">
            Showing the {ORDER_LIST_LIMIT} most recent orders. The counts below cover
            only these, and older orders are not checked for existing invoices —
            narrow with the status filter to reach them.
          </div>
        )}

        {/* Stats Cards */}
        <div className="grid gap-4 md:grid-cols-4">
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Total Orders</CardTitle>
            <ShoppingBag className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{stats.total}</div>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Pending</CardTitle>
            <Clock className="h-4 w-4 text-yellow-500" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{stats.pending}</div>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Paid</CardTitle>
            <CheckCircle className="h-4 w-4 text-green-500" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{stats.paid}</div>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Total Revenue</CardTitle>
            <TrendingUp className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">
              {formatTotals(stats.totalRevenue, formatCurrency)}
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Filters */}
      <Card className="mb-6">
        <CardContent className="py-4">
          <div className="flex flex-wrap items-center gap-4">
            <Select value={statusFilter} onValueChange={setStatusFilter}>
              <SelectTrigger className="w-48 shrink-0">
                <SelectValue placeholder="Filter by status" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All Orders</SelectItem>
                <SelectItem value="pending">Pending</SelectItem>
                <SelectItem value="paid">Paid</SelectItem>
                <SelectItem value="shipped">Shipped</SelectItem>
                <SelectItem value="completed">Completed</SelectItem>
                <SelectItem value="cancelled">Cancelled</SelectItem>
                <SelectItem value="refunded">Refunded</SelectItem>
              </SelectContent>
            </Select>
            <Button
              variant="outline"
              size="sm"
              onClick={() => queryClient.invalidateQueries({ queryKey: ['orders'] })}
            >
              <RefreshCw className="h-4 w-4 mr-2" />
              Refresh
            </Button>
            <div className="ml-auto">
              <SavedViewsMenu
                scope="orders"
                currentConfig={{ statusFilter }}
                activeViewId={activeViewId}
                onActiveViewChange={setActiveViewId}
                onApply={(cfg) => {
                  if (typeof cfg.statusFilter === 'string') setStatusFilter(cfg.statusFilter);
                }}
              />
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Bulk Action Bar */}
      {selectedIds.size > 0 && (
        <Card className="border-primary/30 bg-primary/5">
          <CardContent className="flex flex-wrap items-center gap-3 py-3">
            <span className="text-sm font-medium">{selectedIds.size} selected</span>
            <Separator orientation="vertical" className="h-5" />
            <span className="text-xs text-muted-foreground">Set status:</span>
            <Select onValueChange={(v) => bulkUpdateStatus.mutate(v)} disabled={bulkUpdateStatus.isPending}>
              <SelectTrigger className="w-40 h-8">
                <SelectValue placeholder="Choose…" />
              </SelectTrigger>
              <SelectContent>
                {PAYMENT_STATUS_OPTIONS.map(([k, v]) => (
                  <SelectItem key={k} value={k}>{v}</SelectItem>
                ))}
              </SelectContent>
            </Select>
            <div className="ml-auto">
              <Button variant="ghost" size="sm" onClick={clearSelection}>
                <X className="h-4 w-4 mr-1" /> Clear
              </Button>
            </div>
          </CardContent>
        </Card>
      )}

      {/* Orders Table */}
      <Card>
        <CardContent className="p-0">
          {isLoading ? (
            <div className="flex items-center justify-center p-8">
              <RefreshCw className="h-6 w-6 animate-spin text-muted-foreground" />
            </div>
          ) : orders?.length === 0 ? (
            <div className="text-center py-12 text-muted-foreground">
              <Package className="h-12 w-12 mx-auto mb-4 opacity-50" />
              <p>No orders found</p>
            </div>
          ) : (
            <Table>
              <TableHeader>
                 <TableRow>
                   <TableHead className="w-10">
                     <Checkbox
                       checked={
                         (orders?.length ?? 0) > 0 && orders!.every((o) => selectedIds.has(o.id))
                       }
                       onCheckedChange={(checked) => {
                         if (checked) setSelectedIds(new Set(orders!.map((o) => o.id)));
                         else clearSelection();
                       }}
                       aria-label="Select all"
                     />
                   </TableHead>
                   <TableHead>Order</TableHead>
                   <TableHead>Customer</TableHead>
                   <TableHead>Status</TableHead>
                   <TableHead>Fulfillment</TableHead>
                   <TableHead>Total</TableHead>
                   <TableHead>Date</TableHead>
                   <TableHead className="w-20"></TableHead>
                 </TableRow>
              </TableHeader>
              <TableBody>
                {orders?.map((order) => (
                  <TableRow key={order.id} data-state={selectedIds.has(order.id) ? 'selected' : undefined}>
                    <TableCell>
                      <Checkbox
                        checked={selectedIds.has(order.id)}
                        onCheckedChange={() => toggleId(order.id)}
                        aria-label={`Select order ${order.id.slice(0, 8)}`}
                      />
                    </TableCell>
                    <TableCell className="font-mono text-sm">
                      <Link to={`/admin/orders/${order.id}`} className="hover:underline">{orderNumber(order.id)}</Link>
                    </TableCell>
                    <TableCell>
                      <div>
                        <p className="font-medium">{order.customer_name || order.customer_email || 'No customer given'}</p>
                        {order.customer_name && <p className="text-sm text-muted-foreground">{order.customer_email}</p>}
                      </div>
                    </TableCell>
                    <TableCell>
                      <Badge className={STATUS_COLORS[order.status] || ''}>
                        {STATUS_LABELS[order.status] || order.status}
                      </Badge>
                     </TableCell>
                     <TableCell>
                       <Badge className={FULFILLMENT_COLORS[(order as any).fulfillment_status] || 'bg-muted text-muted-foreground'}>
                         {FULFILLMENT_LABELS[(order as any).fulfillment_status] || 'Unfulfilled'}
                       </Badge>
                     </TableCell>
                     <TableCell className="font-medium">
                       {formatCurrency(order.total_cents, order.currency)}
                     </TableCell>
                     <TableCell className="text-muted-foreground">
                       {formatDateTime(order.created_at)}
                     </TableCell>
                    <TableCell>
                      <div className="flex items-center gap-1">
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => navigate(`/admin/orders/${order.id}`)}
                          title="Open order"
                        >
                          <Eye className="h-4 w-4" />
                        </Button>
                        {order.customer_email && (
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => navigate(`/admin/customer/${encodeURIComponent(order.customer_email)}`)}
                            title="Open Customer 360°"
                          >
                            <UserSearch className="h-4 w-4" />
                          </Button>
                        )}
                        {(() => {
                          const existing = invoiceByOrder?.[order.id];
                          const pending = createInvoiceMutation.isPending && createInvoiceMutation.variables === order.id;
                          if (existing) {
                            return (
                              <Button
                                variant="ghost"
                                size="sm"
                                onClick={() => navigate(`/admin/invoices/${existing.id}`)}
                                title={`View invoice ${existing.invoice_number}`}
                              >
                                <ExternalLink className="h-4 w-4 mr-1" />
                                <span className="text-xs">{existing.invoice_number}</span>
                              </Button>
                            );
                          }
                          return (
                            <Button
                              variant="ghost"
                              size="sm"
                              onClick={() => createInvoiceMutation.mutate(order.id)}
                              disabled={pending || !order.customer_email}
                              title="Create invoice from order"
                            >
                              {pending ? (
                                <Loader2 className="h-4 w-4 animate-spin" />
                              ) : (
                                <FileText className="h-4 w-4" />
                              )}
                            </Button>
                          );
                        })()}
                      </div>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>

      </AdminPageContainer>
    </AdminLayout>
  );
}
