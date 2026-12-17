import { useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { ClipboardCheck, DollarSign } from 'lucide-react';
import { toast } from 'sonner';
import { supabase } from '@/integrations/supabase/client';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Switch } from '@/components/ui/switch';
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { usePlatformFormat } from '@/hooks/usePlatformFormat';
import { returnRemaining } from '@/lib/return-labels';

/** The fields of a return the steps read — the list's row and the page's. */
export interface ReturnRow {
  id: string;
  orders?: { customer_name: string | null; customer_email: string | null } | null;
  rma_number: string;
  order_id: string;
  status: string;
  reason: string | null;
  reason_code: string | null;
  refund_amount_cents: number | null;
  refund_currency: string | null;
  restocking_fee_cents: number | null;
  total_amount_cents: number | null;
  refunded_cents: number | null;
  return_label_url: string | null;
  return_tracking_number: string | null;
  return_carrier_code: string | null;
  created_at: string;
}

/**
 * How a step's button is drawn: small and outlined in a list row, the page's
 * primary action in the record's top bar.
 */
type Trigger = 'row' | 'primary';

function triggerProps(trigger: Trigger) {
  return trigger === 'primary'
    ? { size: 'sm' as const, variant: 'default' as const, className: 'h-8 rounded-full px-3' }
    : { size: 'sm' as const, variant: 'outline' as const, className: undefined };
}

export function InspectDialog({ returnRow, trigger = 'row' }: { returnRow: ReturnRow; trigger?: Trigger }) {
  const qc = useQueryClient();
  const [open, setOpen] = useState(false);
  const [notes, setNotes] = useState('');
  const [fee, setFee] = useState('0');

  const inspect = useMutation({
    mutationFn: async () => {
      const { error } = await supabase.rpc('inspect_return', {
        p_return_id: returnRow.id,
        p_notes: notes || null,
        p_restocking_fee_cents: Math.round(Number(fee || '0') * 100),
      });
      if (error) throw error;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['returns'] });
      toast.success('Inspection recorded');
      setOpen(false);
    },
    onError: (e: Error) => toast.error(e.message),
  });

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button {...triggerProps(trigger)}><ClipboardCheck className="h-3 w-3 mr-1" /> Inspect</Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader><DialogTitle>Inspect {returnRow.rma_number}</DialogTitle></DialogHeader>
        <div className="space-y-4">
          <div className="space-y-2">
            <Label>Inspection notes</Label>
            <Textarea value={notes} onChange={(e) => setNotes(e.target.value)} rows={3} />
          </div>
          <div className="space-y-2">
            <Label>Restocking fee</Label>
            <Input type="number" min="0" step="0.01" value={fee} onChange={(e) => setFee(e.target.value)} />
          </div>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => setOpen(false)}>Cancel</Button>
          <Button onClick={() => inspect.mutate()} disabled={inspect.isPending}>Save inspection</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

export function RefundDialog({ returnRow, trigger = 'row' }: { returnRow: ReturnRow; trigger?: Trigger }) {
  const { formatCurrency } = usePlatformFormat();
  const qc = useQueryClient();
  const [open, setOpen] = useState(false);
  const alreadyRefunded = returnRow.refunded_cents ?? 0;
  const remaining = returnRemaining(returnRow);

  const [amount, setAmount] = useState((remaining / 100).toFixed(2));
  const [method, setMethod] = useState('manual');
  const [isFinal, setIsFinal] = useState(true);
  const [lastRemaining, setLastRemaining] = useState<number | null>(null);

  const refund = useMutation({
    mutationFn: async () => {
      const { data, error } = await supabase.rpc('refund_return', {
        p_return_id: returnRow.id,
        p_refund_cents: Math.round(Number(amount) * 100),
        p_method: method,
        p_final: isFinal,
      });
      if (error) throw error;
      return (data ?? {}) as { remaining_cents?: number };
    },
    onSuccess: (r) => {
      qc.invalidateQueries({ queryKey: ['returns'] });
      setLastRemaining(r.remaining_cents ?? 0);
      toast.success(
        (r.remaining_cents ?? 0) > 0
          ? `Refund posted. Remaining: ${formatCurrency(r.remaining_cents ?? 0, returnRow.refund_currency)}`
          : 'Refund completed'
      );
      if ((r.remaining_cents ?? 0) === 0) setOpen(false);
    },
    onError: (e: Error) => toast.error(e.message),
  });

  return (
    <Dialog open={open} onOpenChange={(o) => { setOpen(o); if (o) setLastRemaining(null); }}>
      <DialogTrigger asChild>
        <Button {...triggerProps(trigger)}><DollarSign className="h-3 w-3 mr-1" /> Refund</Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader><DialogTitle>Refund {returnRow.rma_number}</DialogTitle></DialogHeader>
        <div className="space-y-3 text-sm">
          <div className="grid grid-cols-3 gap-2 p-3 rounded-md bg-muted/40">
            <div><div className="text-xs text-muted-foreground">Items</div><div className="font-medium">{formatCurrency(returnRow.total_amount_cents, returnRow.refund_currency)}</div></div>
            <div><div className="text-xs text-muted-foreground">Restock fee</div><div className="font-medium">−{formatCurrency(returnRow.restocking_fee_cents, returnRow.refund_currency)}</div></div>
            <div><div className="text-xs text-muted-foreground">Already refunded</div><div className="font-medium">{formatCurrency(alreadyRefunded, returnRow.refund_currency)}</div></div>
          </div>
          <div className="text-sm">
            <span className="text-muted-foreground">Remaining: </span>
            <span className="font-semibold">{formatCurrency(lastRemaining ?? remaining, returnRow.refund_currency)}</span>
          </div>
          <div className="space-y-2">
            <Label>Refund amount</Label>
            <Input type="number" min="0" step="0.01" value={amount} onChange={(e) => setAmount(e.target.value)} />
          </div>
          <div className="space-y-2">
            <Label>Method</Label>
            <Select value={method} onValueChange={setMethod}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="manual">Manual</SelectItem>
                <SelectItem value="stripe">Stripe</SelectItem>
                <SelectItem value="bank">Bank transfer</SelectItem>
                <SelectItem value="store_credit">Store credit</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div className="flex items-center justify-between rounded-md border p-3">
            <div>
              <Label className="text-sm">Final refund</Label>
              <p className="text-xs text-muted-foreground">Closes the RMA after this payout</p>
            </div>
            <Switch checked={isFinal} onCheckedChange={setIsFinal} />
          </div>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => setOpen(false)}>Close</Button>
          <Button onClick={() => refund.mutate()} disabled={refund.isPending || Number(amount) <= 0}>
            Post refund
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
