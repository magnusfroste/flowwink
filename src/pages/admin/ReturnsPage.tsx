import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { AdminLayout } from '@/components/admin/AdminLayout';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Undo2, CheckCircle2, PackageCheck, Plus, ArrowRight } from 'lucide-react';
import { toast } from 'sonner';
import { formatDistanceToNow } from 'date-fns';
import { Link, useNavigate } from 'react-router-dom';
import { InspectDialog, RefundDialog, type ReturnRow } from '@/components/admin/returns/ReturnActions';
import { useReturnSteps } from '@/hooks/useReturnSteps';
import { REASON_CODES, RETURN_STATUS_LABELS, canRefund, reasonLabel } from '@/lib/return-labels';
import { usePlatformFormat } from '@/hooks/usePlatformFormat';
import { orderNumber } from '@/lib/order-labels';

const STATUS_COLORS: Record<string, 'default' | 'secondary' | 'destructive' | 'outline'> = {
  requested: 'outline', approved: 'secondary', received: 'secondary',
  refunded: 'default', rejected: 'destructive', cancelled: 'destructive',
};

function CreateReturnDialog() {
  const qc = useQueryClient();
  const [open, setOpen] = useState(false);
  const [orderId, setOrderId] = useState('');
  const [reasonCode, setReasonCode] = useState('defective');
  const [reason, setReason] = useState('');

  const create = useMutation({
    mutationFn: async () => {
      const { error } = await supabase
        .from('returns' as any)
        .insert({ order_id: orderId, reason_code: reasonCode, reason: reason || null, status: 'requested' } as any);
      if (error) throw error;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['returns'] });
      qc.invalidateQueries({ queryKey: ['return-reasons'] });
      toast.success('Return created');
      setOpen(false);
      setOrderId(''); setReasonCode('defective'); setReason('');
    },
    onError: (e: Error) => toast.error(e.message),
  });

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button><Plus className="h-4 w-4 mr-2" /> New return</Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader><DialogTitle>Create new RMA</DialogTitle></DialogHeader>
        <div className="space-y-4">
          <div className="space-y-2">
            <Label>Order ID</Label>
            <Input value={orderId} onChange={(e) => setOrderId(e.target.value)} placeholder="UUID of the order" />
          </div>
          <div className="space-y-2">
            <Label>Reason code</Label>
            <Select value={reasonCode} onValueChange={setReasonCode}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>
                {REASON_CODES.map((r) => <SelectItem key={r.value} value={r.value}>{r.label}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-2">
            <Label>Notes (optional)</Label>
            <Textarea value={reason} onChange={(e) => setReason(e.target.value)} rows={3} />
          </div>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => setOpen(false)}>Cancel</Button>
          <Button onClick={() => create.mutate()} disabled={!orderId || create.isPending}>Create</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function ReasonsWidget() {
  const { formatCurrency } = usePlatformFormat();
  const [days, setDays] = useState(30);
  const { data, isLoading } = useQuery({
    queryKey: ['return-reasons', days],
    queryFn: async () => {
      const { data, error } = await supabase.rpc('return_reason_report' as any, { p_days: days });
      if (error) throw error;
      const r = (data ?? {}) as { reasons?: { reason_code: string; cnt: number; refunded_cents: number }[] };
      return r.reasons ?? [];
    },
  });

  const total = (data ?? []).reduce((s, r) => s + r.cnt, 0);

  return (
    <Card>
      <CardHeader>
        <div className="flex items-center justify-between">
          <div>
            <CardTitle className="text-base">Return reasons</CardTitle>
            <CardDescription>Last {days} days · {total} returns</CardDescription>
          </div>
          <Select value={String(days)} onValueChange={(v) => setDays(Number(v))}>
            <SelectTrigger className="w-32"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="7">7 days</SelectItem>
              <SelectItem value="30">30 days</SelectItem>
              <SelectItem value="90">90 days</SelectItem>
              <SelectItem value="365">1 year</SelectItem>
            </SelectContent>
          </Select>
        </div>
      </CardHeader>
      <CardContent>
        {isLoading ? (
          <p className="text-sm text-muted-foreground">Loading…</p>
        ) : (data?.length ?? 0) === 0 ? (
          <p className="text-sm text-muted-foreground">No returns in this period.</p>
        ) : (
          <div className="space-y-2">
            {data!.map((r) => {
              const pct = total ? (r.cnt / total) * 100 : 0;
              return (
                <div key={r.reason_code} className="space-y-1">
                  <div className="flex justify-between text-sm">
                    <span>{reasonLabel(r.reason_code)}</span>
                    <span className="text-muted-foreground">{r.cnt} · {formatCurrency(r.refunded_cents)}</span>
                  </div>
                  <div className="h-1.5 bg-muted rounded-full overflow-hidden">
                    <div className="h-full bg-primary" style={{ width: `${pct}%` }} />
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </CardContent>
    </Card>
  );
}

export default function ReturnsPage() {
  const { formatCurrency } = usePlatformFormat();
  const navigate = useNavigate();
  const { approve, receive } = useReturnSteps();
  const { data, isLoading } = useQuery({
    queryKey: ['returns'],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('returns' as any)
        // The customer is the order's: the list used to show eight characters of
        // the order id and never who returned (found by qa:process-views, 2026-11-09).
        .select('*, orders(customer_name, customer_email)')
        .order('created_at', { ascending: false });
      if (error) throw error;
      return (data ?? []) as unknown as ReturnRow[];
    },
  });


  return (
    <AdminLayout>
      <div className="space-y-6">
        <div className="flex items-center justify-between flex-wrap gap-3">
          <div>
            <h1 className="font-serif text-2xl font-bold text-foreground flex items-center gap-2">
              <Undo2 className="h-7 w-7" /> Returns / RMA
            </h1>
            <p className="text-muted-foreground mt-1">
              Process customer returns: approve, receive & restock, inspect, refund.
            </p>
          </div>
          <CreateReturnDialog />
        </div>

        <ReasonsWidget />

        <Card>
          <CardHeader>
            <CardTitle>All returns</CardTitle>
            <CardDescription>
              Flow: requested → approved → received → inspected → refunded (partial payouts allowed)
            </CardDescription>
          </CardHeader>
          <CardContent>
            {isLoading ? (
              <p className="text-muted-foreground">Loading…</p>
            ) : (data?.length ?? 0) === 0 ? (
              <div className="text-center py-12">
                <p className="text-muted-foreground">No returns yet.</p>
              </div>
            ) : (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>RMA #</TableHead>
                    <TableHead>Customer / order</TableHead>
                    <TableHead>Reason</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead>Refunded</TableHead>
                    <TableHead>Age</TableHead>
                    <TableHead className="text-right">Actions</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {data!.map((r) => (
                    <TableRow key={r.id}>
                      <TableCell className="font-medium">
                        <Link to={`/admin/returns/${r.id}`} className="hover:underline">{r.rma_number}</Link>
                      </TableCell>
                      <TableCell>
                        <div className="text-sm">{r.orders?.customer_name || r.orders?.customer_email || '—'}</div>
                        <div className="text-xs font-mono text-muted-foreground">{orderNumber(r.order_id)}</div>
                      </TableCell>
                      <TableCell className="max-w-xs">
                        <div className="space-y-0.5">
                          <Badge variant="outline" className="text-xs">{reasonLabel(r.reason_code)}</Badge>
                          {r.reason && <div className="text-xs text-muted-foreground truncate">{r.reason}</div>}
                        </div>
                      </TableCell>
                      <TableCell>
                        <Badge variant={STATUS_COLORS[r.status] ?? 'outline'}>{RETURN_STATUS_LABELS[r.status] ?? r.status}</Badge>
                      </TableCell>
                      <TableCell>
                        {formatCurrency(r.refunded_cents ?? r.refund_amount_cents, r.refund_currency)}
                      </TableCell>
                      <TableCell className="text-sm text-muted-foreground">
                        {formatDistanceToNow(new Date(r.created_at), { addSuffix: true })}
                      </TableCell>
                      <TableCell className="text-right space-x-2">
                        {r.status === 'requested' && (
                          <Button size="sm" variant="outline" onClick={() => approve.mutate(r.id)}>
                            <CheckCircle2 className="h-3 w-3 mr-1" /> Approve
                          </Button>
                        )}
                        {r.status === 'approved' && (
                          <Button size="sm" variant="outline" onClick={() => receive.mutate(r.id)}>
                            <PackageCheck className="h-3 w-3 mr-1" /> Receive
                          </Button>
                        )}
                        {r.status === 'received' && <InspectDialog returnRow={r} />}
                        {canRefund(r.status) && (
                          <RefundDialog returnRow={r} />
                        )}
                        <Button size="sm" variant="ghost" onClick={() => navigate(`/admin/returns/${r.id}`)}>
                          Open <ArrowRight className="h-3 w-3 ml-1" />
                        </Button>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            )}
          </CardContent>
        </Card>
      </div>
    </AdminLayout>
  );
}
