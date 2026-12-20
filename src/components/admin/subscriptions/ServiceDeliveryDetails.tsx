import { useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { saveServiceDelivery, useServiceDelivery } from '@/hooks/useServiceDelivery';
import type { DeliveryFieldValue } from '@/lib/delivery-fields';
import { cn } from '@/lib/utils';

const PLACEHOLDER: Record<string, string> = {
  ip: 'e.g. 192.0.2.10/30',
  number: 'A number',
  text: '',
  date: '',
  choice: '',
};

/** The inputs for a service's delivery fields — the service page and the delivery dialog both use them. */
export function DeliveryFieldInputs({
  fields, values, onChange, missing = [],
}: {
  fields: DeliveryFieldValue[];
  values: Record<string, string>;
  onChange: (key: string, value: string) => void;
  missing?: string[];
}) {
  return (
    <div className="space-y-3">
      {fields.map((f) => (
        <div key={f.key} className="space-y-1">
          <label htmlFor={`delivery-${f.key}`} className="text-[13px] font-medium">
            {f.label}
            {f.required && <span className="text-muted-foreground"> · required</span>}
            {f.customer_visible && <span className="text-muted-foreground"> · the customer sees it</span>}
          </label>
          {f.type === 'choice' ? (
            <Select value={values[f.key] ?? ''} onValueChange={(v) => onChange(f.key, v)}>
              <SelectTrigger id={`delivery-${f.key}`} className={cn(missing.includes(f.key) && 'border-amber-500')}><SelectValue placeholder="Choose" /></SelectTrigger>
              <SelectContent>
                {(f.options ?? []).map((o) => <SelectItem key={o} value={o}>{o}</SelectItem>)}
              </SelectContent>
            </Select>
          ) : (
            <Input
              id={`delivery-${f.key}`}
              type={f.type === 'date' ? 'date' : 'text'}
              inputMode={f.type === 'number' ? 'decimal' : undefined}
              value={values[f.key] ?? ''}
              placeholder={PLACEHOLDER[f.type]}
              onChange={(e) => onChange(f.key, e.target.value)}
              className={cn(missing.includes(f.key) && 'border-amber-500')}
            />
          )}
        </div>
      ))}
    </div>
  );
}

const valuesOf = (fields: DeliveryFieldValue[]) =>
  Object.fromEntries(fields.map((f) => [f.key, f.value ?? '']));

/**
 * The service's delivery details on its page: what the product says each
 * delivery carries, with this customer's values — read, and edited in place.
 * Nothing when the product defines no fields.
 */
export function ServiceDeliveryDetails({ subscriptionId, canEdit }: { subscriptionId: string; canEdit: boolean }) {
  const qc = useQueryClient();
  const { data } = useServiceDelivery(subscriptionId);
  const [values, setValues] = useState<Record<string, string> | null>(null);
  const [saving, setSaving] = useState(false);
  if (!data || !data.fields?.length) return null;

  const save = async () => {
    if (!values) return;
    setSaving(true);
    try {
      const next = await saveServiceDelivery(subscriptionId, values);
      qc.setQueryData(['service-delivery', subscriptionId], next);
      setValues(null);
      toast.success('Delivery details saved');
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <section data-service-delivery>
      <div className="mb-2 flex items-center justify-between">
        <p className="font-sans text-xs font-medium text-muted-foreground">Delivery details</p>
        {canEdit && !values && (
          <Button variant="ghost" size="sm" className="h-7 text-xs" onClick={() => setValues(valuesOf(data.fields))}>Edit</Button>
        )}
      </div>
      {values ? (
        <div className="space-y-3">
          <DeliveryFieldInputs fields={data.fields} values={values} missing={data.missing_for_delivery}
            onChange={(k, v) => setValues((x) => ({ ...(x ?? {}), [k]: v }))} />
          <div className="flex justify-end gap-2">
            <Button variant="ghost" size="sm" onClick={() => setValues(null)} disabled={saving}>Cancel</Button>
            <Button size="sm" onClick={save} disabled={saving}>{saving ? 'Saving…' : 'Save'}</Button>
          </div>
        </div>
      ) : (
        <dl className="grid grid-cols-[minmax(0,auto)_1fr] gap-x-6 gap-y-2 text-[15px]">
          {data.fields.map((f) => (
            <div key={f.key} className="contents">
              <dt className="text-muted-foreground">{f.label}</dt>
              <dd className={cn('min-w-0 break-words', f.type === 'ip' && 'font-mono text-[14px]')}>
                {f.value ?? (f.required
                  ? <span className="text-amber-600 dark:text-amber-500">Needed before delivery</span>
                  : <span className="text-muted-foreground">—</span>)}
              </dd>
            </div>
          ))}
        </dl>
      )}
    </section>
  );
}
