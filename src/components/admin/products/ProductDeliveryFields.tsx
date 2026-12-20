import { useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { Plus, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { supabase } from '@/integrations/supabase/client';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Checkbox } from '@/components/ui/checkbox';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import {
  DELIVERY_FIELD_TYPES,
  deliveryFieldKey,
  deliveryFieldsProblem,
  deliveryFieldTraits,
  readDeliveryFields,
  type DeliveryField,
  type DeliveryFieldKnownAt,
  type DeliveryFieldType,
} from '@/lib/delivery-fields';

interface Draft {
  key: string;
  label: string;
  type: DeliveryFieldType;
  options: string;
  known_at: DeliveryFieldKnownAt;
  required: boolean;
  customer_visible: boolean;
}

const toDraft = (f: DeliveryField): Draft => ({ ...f, options: (f.options ?? []).join(', ') });
const blank = (): Draft => ({ key: '', label: '', type: 'text', options: '', known_at: 'delivery', required: false, customer_visible: false });

/**
 * What each delivery of the product carries: the product manager's fields
 * (an assigned IP, a gateway, a hand-over point). Read as a list; edited in
 * place. The values are filled in on each customer's service.
 */
export function ProductDeliveryFields({ productId, raw, canEdit }: { productId: string; raw: unknown; canEdit: boolean }) {
  const qc = useQueryClient();
  const fields = readDeliveryFields(raw);
  const [drafts, setDrafts] = useState<Draft[] | null>(null);
  const [saving, setSaving] = useState(false);

  const set = (i: number, patch: Partial<Draft>) =>
    setDrafts((d) => d && d.map((x, j) => (j === i ? { ...x, ...patch } : x)));

  const save = async () => {
    if (!drafts) return;
    const next = drafts.map((d) => ({
      // A field keeps its key when its label is edited: values are stored under it.
      key: d.key || deliveryFieldKey(d.label),
      label: d.label.trim(),
      type: d.type,
      known_at: d.known_at,
      required: d.required,
      customer_visible: d.customer_visible,
      ...(d.type === 'choice' ? { options: d.options.split(',').map((o) => o.trim()).filter(Boolean) } : {}),
    }));
    const problem = deliveryFieldsProblem(next);
    if (problem) { toast.error(problem); return; }
    setSaving(true);
    const { error } = await supabase.from('products').update({ delivery_fields: next } as never).eq('id', productId);
    setSaving(false);
    if (error) { toast.error(error.message); return; }
    toast.success('Delivery details saved');
    setDrafts(null);
    qc.invalidateQueries({ queryKey: ['product', productId] });
    qc.invalidateQueries({ queryKey: ['products'] });
  };

  if (!drafts) {
    if (fields.length === 0 && !canEdit) return null;
    return (
      <section data-product-delivery-fields>
        <div className="mb-2 flex items-center justify-between">
          <p className="font-sans text-xs font-medium text-muted-foreground">What each delivery carries</p>
          {canEdit && (
            <Button variant="ghost" size="sm" className="h-7 text-xs" onClick={() => setDrafts(fields.length ? fields.map(toDraft) : [blank()])}>
              {fields.length ? 'Edit' : 'Add fields'}
            </Button>
          )}
        </div>
        {fields.length === 0 ? (
          <p className="text-[15px] text-muted-foreground">
            No delivery details yet — the fields a customer&apos;s service holds, such as an assigned IP address or a hand-over point.
          </p>
        ) : (
          <ul className="divide-y divide-border text-[15px]">
            {fields.map((f) => (
              <li key={f.key} className="flex items-baseline justify-between gap-4 py-2">
                <span className="min-w-0 truncate">{f.label}</span>
                <span className="shrink-0 text-[13px] text-muted-foreground">
                  {DELIVERY_FIELD_TYPES.find((t) => t.value === f.type)?.label ?? f.type} · {deliveryFieldTraits(f)}
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>
    );
  }

  return (
    <section data-product-delivery-fields className="space-y-3">
      <p className="font-sans text-xs font-medium text-muted-foreground">What each delivery carries</p>
      {drafts.map((d, i) => (
        <div key={i} className="space-y-2 rounded-lg border border-border p-3">
          <div className="flex gap-2">
            <Input value={d.label} onChange={(e) => set(i, { label: e.target.value })} placeholder="Label, e.g. IP address" className="flex-1" />
            <Select value={d.type} onValueChange={(v) => set(i, { type: v as DeliveryFieldType })}>
              <SelectTrigger className="w-48"><SelectValue /></SelectTrigger>
              <SelectContent>
                {DELIVERY_FIELD_TYPES.map((t) => <SelectItem key={t.value} value={t.value}>{t.label}</SelectItem>)}
              </SelectContent>
            </Select>
            <Button variant="ghost" size="icon" aria-label="Remove field" onClick={() => setDrafts((x) => x && x.filter((_, j) => j !== i))}>
              <Trash2 className="h-4 w-4" />
            </Button>
          </div>
          {d.type === 'choice' && (
            <Input value={d.options} onChange={(e) => set(i, { options: e.target.value })} placeholder="Options, separated by commas" />
          )}
          <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-[13px]">
            <Select value={d.known_at} onValueChange={(v) => set(i, { known_at: v as DeliveryFieldKnownAt })}>
              <SelectTrigger className="h-8 w-44"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="order">Known when sold</SelectItem>
                <SelectItem value="delivery">Set at delivery</SelectItem>
              </SelectContent>
            </Select>
            <label className="flex items-center gap-2">
              <Checkbox checked={d.required} onCheckedChange={(v) => set(i, { required: v === true })} />
              Required before delivery
            </label>
            <label className="flex items-center gap-2">
              <Checkbox checked={d.customer_visible} onCheckedChange={(v) => set(i, { customer_visible: v === true })} />
              Shown to the customer
            </label>
          </div>
        </div>
      ))}
      <div className="flex items-center gap-2">
        <Button variant="outline" size="sm" onClick={() => setDrafts((x) => [...(x ?? []), blank()])}>
          <Plus className="mr-1 h-4 w-4" /> Add field
        </Button>
        <div className="flex-1" />
        <Button variant="ghost" size="sm" onClick={() => setDrafts(null)} disabled={saving}>Cancel</Button>
        <Button size="sm" onClick={save} disabled={saving}>{saving ? 'Saving…' : 'Save'}</Button>
      </div>
    </section>
  );
}
