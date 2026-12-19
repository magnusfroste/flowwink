import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { useReturnToVendor, useCreateRtv, useUpdateRtvStatus } from '@/hooks/useReturnToVendor';
import { useReturnPickups, useSchedulePickup, useUpdatePickup } from '@/hooks/useReturnPickups';
import { useReturnItems, useSetItemAction, useAttachReturnLabel, useSendReturnConfirmation } from '@/hooks/useReturnItems';
import { usePlatformFormat } from '@/hooks/usePlatformFormat';
import { ITEM_ACTION_LABELS } from '@/lib/return-labels';

/*
 * The parts of a return's page (until 2026-12-17 the four tabs of a drawer
 * over the returns list). Each draws no card and no title of its own: the
 * page and its panels name them.
 */

const sectionLabel = 'font-sans text-xs font-medium text-muted-foreground';

/** What comes back, line by line, with what happens to each. */
export function ReturnItemsList({ returnId, names, currency }: {
  returnId: string;
  /** Product names by order line id: return_items carry the line, not the name. */
  names: Record<string, string>;
  currency: string | null;
}) {
  const { formatCurrency } = usePlatformFormat();
  const { data, isLoading } = useReturnItems(returnId);
  const setAction = useSetItemAction();
  if (isLoading) return <p className="text-[13px] text-muted-foreground">Loading…</p>;
  if ((data?.length ?? 0) === 0) return <p className="text-[13px] text-muted-foreground">No lines on this return yet.</p>;
  return (
    <ul className="divide-y">
      {data!.map((it) => (
        <li key={it.id} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 py-2.5">
          <span className="min-w-0">
            <span className="block truncate font-medium">
              {(it.order_item_id && names[it.order_item_id]) || 'Item'}
            </span>
            <span className="block text-[13px] text-muted-foreground">
              {it.quantity} ×{it.unit_refund_cents != null ? ` ${formatCurrency(it.unit_refund_cents, currency)}` : ''}
              {it.condition ? ` · ${it.condition}` : ''}
              {it.suggested_action ? ` · suggested: ${ITEM_ACTION_LABELS[it.suggested_action] ?? it.suggested_action}` : ''}
            </span>
          </span>
          <Select
            value={it.chosen_action ?? it.suggested_action ?? undefined}
            onValueChange={(v) => setAction.mutate({ return_item_id: it.id, action: v, return_id: returnId })}
          >
            <SelectTrigger className="h-8 w-44 text-xs" aria-label="What happens to the item"><SelectValue placeholder="Choose action" /></SelectTrigger>
            <SelectContent>
              {Object.entries(ITEM_ACTION_LABELS).map(([k, v]) => <SelectItem key={k} value={k}>{v}</SelectItem>)}
            </SelectContent>
          </Select>
        </li>
      ))}
    </ul>
  );
}

/** The return label and the confirmation mail — what the customer is sent. */
export function ReturnLabelForm({ returnRow }: {
  returnRow: { id: string; return_label_url: string | null; return_tracking_number: string | null; return_carrier_code: string | null };
}) {
  const [labelUrl, setLabelUrl] = useState(returnRow.return_label_url ?? '');
  const [tracking, setTracking] = useState(returnRow.return_tracking_number ?? '');
  const [carrier, setCarrier] = useState(returnRow.return_carrier_code ?? '');
  const [email, setEmail] = useState('');
  const [instructions, setInstructions] = useState('');
  const attach = useAttachReturnLabel();
  const sendEmail = useSendReturnConfirmation();

  return (
    <div className="space-y-6 text-[13px]">
      <section className="space-y-2">
        <p className={sectionLabel}>Return label</p>
        <div className="space-y-1"><Label className="text-xs">Label URL</Label><Input className="h-8 text-xs" value={labelUrl} onChange={(e) => setLabelUrl(e.target.value)} placeholder="https://…" /></div>
        <div className="grid grid-cols-2 gap-2">
          <div className="space-y-1"><Label className="text-xs">Tracking number</Label><Input className="h-8 text-xs" value={tracking} onChange={(e) => setTracking(e.target.value)} /></div>
          <div className="space-y-1"><Label className="text-xs">Carrier</Label><Input className="h-8 text-xs" value={carrier} onChange={(e) => setCarrier(e.target.value)} placeholder="postnord" /></div>
        </div>
        <Button
          size="sm"
          variant="outline"
          className="h-7 text-xs"
          onClick={() => attach.mutate({ return_id: returnRow.id, label_url: labelUrl || undefined, tracking_number: tracking || undefined, carrier_code: carrier || undefined })}
          disabled={attach.isPending}
        >Save label</Button>
      </section>
      <section className="space-y-2">
        <p className={sectionLabel}>Confirmation to the customer</p>
        <div className="space-y-1"><Label className="text-xs">Send to another address (optional)</Label><Input className="h-8 text-xs" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="customer@example.com" /></div>
        <div className="space-y-1"><Label className="text-xs">Instructions in the mail (optional)</Label><Textarea rows={3} className="text-xs" value={instructions} onChange={(e) => setInstructions(e.target.value)} /></div>
        <Button
          size="sm"
          variant="outline"
          className="h-7 text-xs"
          onClick={() => sendEmail.mutate({ return_id: returnRow.id, override_email: email || undefined, custom_instructions: instructions || undefined })}
          disabled={sendEmail.isPending}
        >Send confirmation</Button>
      </section>
    </div>
  );
}

const PICKUP_STATUS: Record<string, string> = {
  requested: 'Requested', scheduled: 'Scheduled', picked_up: 'Picked up', failed: 'Failed', cancelled: 'Cancelled',
};

/** Pickups booked for the return, and a form to book one. */
export function ReturnPickups({ rmaId }: { rmaId: string }) {
  const { formatDate } = usePlatformFormat();
  const { data, isLoading } = useReturnPickups(rmaId);
  const schedule = useSchedulePickup();
  const update = useUpdatePickup();
  const [adding, setAdding] = useState(false);
  const [pickupDate, setPickupDate] = useState('');
  const [carrier, setCarrier] = useState('');
  const [addr, setAddr] = useState('');
  const [city, setCity] = useState('');
  const [postal, setPostal] = useState('');
  const [country, setCountry] = useState('SE');
  const [notes, setNotes] = useState('');

  return (
    <div className="space-y-4 text-[13px]">
      {isLoading ? <p className="text-xs text-muted-foreground">Loading…</p>
        : (data?.length ?? 0) === 0 ? <p className="text-xs text-muted-foreground">No pickup booked.</p>
        : (
          <ul className="space-y-2.5">
            {data!.map((p) => (
              <li key={p.id} className="flex items-center justify-between gap-2">
                <span className="min-w-0">
                  <span className="block leading-snug">{p.pickup_number} · {formatDate(p.pickup_date)}</span>
                  <span className="block text-xs text-muted-foreground">{p.carrier ?? 'No carrier'}</span>
                </span>
                <Select value={p.status} onValueChange={(v) => update.mutate({ pickup_id: p.id, status: v })}>
                  <SelectTrigger className="h-7 w-28 text-xs" aria-label={`Status of pickup ${p.pickup_number}`}><SelectValue /></SelectTrigger>
                  <SelectContent>
                    {Object.entries(PICKUP_STATUS).map(([k, v]) => <SelectItem key={k} value={k}>{v}</SelectItem>)}
                  </SelectContent>
                </Select>
              </li>
            ))}
          </ul>
        )}
      {adding ? (
        <div className="space-y-2 border-t pt-3">
          <div className="grid grid-cols-2 gap-2">
            <div className="space-y-1"><Label className="text-xs">Date</Label><Input type="date" className="h-8 text-xs" value={pickupDate} onChange={(e) => setPickupDate(e.target.value)} /></div>
            <div className="space-y-1"><Label className="text-xs">Carrier</Label><Input className="h-8 text-xs" value={carrier} onChange={(e) => setCarrier(e.target.value)} placeholder="postnord" /></div>
          </div>
          <div className="space-y-1"><Label className="text-xs">Address</Label><Input className="h-8 text-xs" value={addr} onChange={(e) => setAddr(e.target.value)} /></div>
          <div className="grid grid-cols-3 gap-2">
            <div className="space-y-1"><Label className="text-xs">Postal code</Label><Input className="h-8 text-xs" value={postal} onChange={(e) => setPostal(e.target.value)} /></div>
            <div className="space-y-1"><Label className="text-xs">City</Label><Input className="h-8 text-xs" value={city} onChange={(e) => setCity(e.target.value)} /></div>
            <div className="space-y-1"><Label className="text-xs">Country</Label><Input className="h-8 text-xs" value={country} onChange={(e) => setCountry(e.target.value)} /></div>
          </div>
          <div className="space-y-1"><Label className="text-xs">Notes</Label><Textarea rows={2} className="text-xs" value={notes} onChange={(e) => setNotes(e.target.value)} /></div>
          <div className="flex gap-2">
            <Button
              size="sm"
              className="h-7 text-xs"
              disabled={!pickupDate || schedule.isPending}
              onClick={() => schedule.mutate(
                { rma_id: rmaId, pickup_date: pickupDate, carrier: carrier || undefined, address_line1: addr || undefined, city: city || undefined, postal_code: postal || undefined, country: country || undefined, notes: notes || undefined },
                { onSuccess: () => setAdding(false) },
              )}
            >Book pickup</Button>
            <Button size="sm" variant="ghost" className="h-7 text-xs" onClick={() => setAdding(false)}>Cancel</Button>
          </div>
        </div>
      ) : (
        <Button size="sm" variant="outline" className="h-7 text-xs" onClick={() => setAdding(true)}>Book a pickup</Button>
      )}
    </div>
  );
}

const RTV_STATUS: Record<string, string> = { draft: 'Draft', sent: 'Sent', credited: 'Credited', cancelled: 'Cancelled' };

/** What goes back to the supplier, and the credit expected for it. */
export function ReturnVendorReturns({ rmaId }: { rmaId: string }) {
  const { formatCurrency } = usePlatformFormat();
  const { data, isLoading } = useReturnToVendor(rmaId);
  const create = useCreateRtv();
  const update = useUpdateRtvStatus();
  const [adding, setAdding] = useState(false);
  const [vendorId, setVendorId] = useState('');
  const [expectedCredit, setExpectedCredit] = useState('0');
  const [notes, setNotes] = useState('');

  return (
    <div className="space-y-4 text-[13px]">
      {isLoading ? <p className="text-xs text-muted-foreground">Loading…</p>
        : (data?.length ?? 0) === 0 ? <p className="text-xs text-muted-foreground">Nothing sent back to a supplier.</p>
        : (
          <ul className="space-y-2.5">
            {data!.map((r) => (
              <li key={r.id} className="flex items-center justify-between gap-2">
                <span className="min-w-0">
                  <span className="block leading-snug">{r.rtv_number}</span>
                  <span className="block text-xs text-muted-foreground">Credit {formatCurrency(r.expected_credit_cents)}</span>
                </span>
                <Select value={r.status} onValueChange={(v) => update.mutate({ rtv_id: r.id, status: v })}>
                  <SelectTrigger className="h-7 w-28 text-xs" aria-label={`Status of ${r.rtv_number}`}><SelectValue /></SelectTrigger>
                  <SelectContent>
                    {Object.entries(RTV_STATUS).map(([k, v]) => <SelectItem key={k} value={k}>{v}</SelectItem>)}
                  </SelectContent>
                </Select>
              </li>
            ))}
          </ul>
        )}
      {adding ? (
        <div className="space-y-2 border-t pt-3">
          <div className="space-y-1"><Label className="text-xs">Supplier id (optional)</Label><Input className="h-8 text-xs" value={vendorId} onChange={(e) => setVendorId(e.target.value)} /></div>
          <div className="space-y-1"><Label className="text-xs">Expected credit</Label><Input type="number" min="0" step="0.01" className="h-8 text-xs" value={expectedCredit} onChange={(e) => setExpectedCredit(e.target.value)} /></div>
          <div className="space-y-1"><Label className="text-xs">Notes</Label><Textarea rows={2} className="text-xs" value={notes} onChange={(e) => setNotes(e.target.value)} /></div>
          <div className="flex gap-2">
            <Button
              size="sm"
              className="h-7 text-xs"
              disabled={create.isPending}
              onClick={() => create.mutate(
                { rma_id: rmaId, vendor_id: vendorId || null, expected_credit_cents: Math.round(Number(expectedCredit || '0') * 100), notes: notes || undefined },
                { onSuccess: () => setAdding(false) },
              )}
            >Send back to supplier</Button>
            <Button size="sm" variant="ghost" className="h-7 text-xs" onClick={() => setAdding(false)}>Cancel</Button>
          </div>
        </div>
      ) : (
        <Button size="sm" variant="outline" className="h-7 text-xs" onClick={() => setAdding(true)}>Send back to supplier</Button>
      )}
    </div>
  );
}
