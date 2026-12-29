import { useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { Plus, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { supabase } from '@/integrations/supabase/client';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Checkbox } from '@/components/ui/checkbox';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { useAuth } from '@/hooks/useAuth';
import { useModuleAccess } from '@/hooks/useRoleModuleAccess';
import { useCustomerFields } from '@/hooks/useCustomerFields';
import {
  CUSTOMER_FIELD_TYPES,
  customerFactProblem,
  customerFieldKey,
  customerFieldsProblem,
  customerFieldToken,
  readCustomerFacts,
  settingFromFields,
  type CustomerField,
  type CustomerFieldType,
} from '@/lib/customer-fields';

const TYPE_LABEL: Record<CustomerFieldType, string> = {
  text: 'Text', email: 'Email', phone: 'Telephone', date: 'Date', number: 'Number', choice: 'Choice',
};

/**
 * What the business keeps on this customer: the platform's fields and its own.
 * Each is a token {{counterparty.<key>}} that an agreement prints, so a value
 * entered here reaches every agreement drafted for the company.
 */
export function CompanyCustomerFields({ companyId, raw }: { companyId: string; raw: unknown }) {
  const qc = useQueryClient();
  const { isAdmin } = useAuth();
  const { canManage } = useModuleAccess();
  const canEdit = canManage('companies');
  const { data: fields = [] } = useCustomerFields();
  const facts = readCustomerFacts(raw);
  const [values, setValues] = useState<Record<string, string> | null>(null);
  const [defining, setDefining] = useState(false);
  const [saving, setSaving] = useState(false);

  const saveValues = async () => {
    if (!values) return;
    for (const f of fields) {
      const problem = customerFactProblem(f, values[f.key] ?? '');
      if (problem) { toast.error(problem); return; }
    }
    const changed = Object.fromEntries(fields
      .filter((f) => (values[f.key] ?? '').trim() !== (facts[f.key] ?? ''))
      .map((f) => [f.key, (values[f.key] ?? '').trim() || null]));
    if (Object.keys(changed).length === 0) { setValues(null); return; }
    setSaving(true);
    const { error } = await supabase.rpc('set_customer_facts', { p_company_id: companyId, p_values: changed });
    setSaving(false);
    if (error) { toast.error(error.message); return; }
    toast.success('Customer fields saved');
    setValues(null);
    qc.invalidateQueries({ queryKey: ['companies', companyId] });
  };

  if (defining) return <CustomerFieldDefinitions fields={fields} onDone={() => setDefining(false)} />;

  if (values) {
    return (
      <section className="space-y-3" data-company-customer-fields>
        {fields.map((f) => (
          <label key={f.key} className="block space-y-1">
            <span className="text-xs text-muted-foreground">{f.label}{f.required ? ' *' : ''}</span>
            {f.type === 'choice' ? (
              <Select value={values[f.key] || '__none'} onValueChange={(v) => setValues({ ...values, [f.key]: v === '__none' ? '' : v })}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="__none">—</SelectItem>
                  {(f.options ?? []).map((o) => <SelectItem key={o} value={o}>{o}</SelectItem>)}
                </SelectContent>
              </Select>
            ) : (
              <Input
                type={f.type === 'date' ? 'date' : f.type === 'email' ? 'email' : f.type === 'phone' ? 'tel' : 'text'}
                value={values[f.key] ?? ''}
                onChange={(e) => setValues({ ...values, [f.key]: e.target.value })}
              />
            )}
          </label>
        ))}
        <div className="flex justify-end gap-2">
          <Button variant="ghost" size="sm" onClick={() => setValues(null)} disabled={saving}>Cancel</Button>
          <Button size="sm" onClick={saveValues} disabled={saving}>{saving ? 'Saving…' : 'Save'}</Button>
        </div>
      </section>
    );
  }

  return (
    <section className="space-y-2" data-company-customer-fields>
      <p className="text-xs text-muted-foreground">
        What an agreement prints about this customer. A required field left empty stays a [bracket] and holds the send.
      </p>
      <dl className="space-y-1.5">
        {fields.map((f) => (
          <div key={f.key} className="flex items-baseline justify-between gap-3">
            <dt className="min-w-0 text-muted-foreground">{f.label}{f.required ? ' *' : ''}</dt>
            <dd className="min-w-0 text-right">
              {facts[f.key] ? <span className="break-words">{facts[f.key]}</span> : <span className="text-muted-foreground/60">—</span>}
            </dd>
          </div>
        ))}
      </dl>
      <div className="flex justify-end gap-1">
        {isAdmin && <Button variant="ghost" size="sm" className="h-7 text-xs" onClick={() => setDefining(true)}>Fields</Button>}
        {canEdit && fields.length > 0 && (
          <Button variant="ghost" size="sm" className="h-7 text-xs" onClick={() => setValues({ ...facts })}>Edit</Button>
        )}
      </div>
    </section>
  );
}

interface Draft extends CustomerField { options_text: string }

/** Which fields every customer has: the platform's (made required or not) and the business's own. */
function CustomerFieldDefinitions({ fields, onDone }: { fields: CustomerField[]; onDone: () => void }) {
  const qc = useQueryClient();
  const [drafts, setDrafts] = useState<Draft[]>(() => fields.map((f) => ({ ...f, options_text: (f.options ?? []).join(', ') })));
  const [saving, setSaving] = useState(false);
  const set = (i: number, patch: Partial<Draft>) => setDrafts((d) => d.map((x, j) => (j === i ? { ...x, ...patch } : x)));

  const save = async () => {
    const next: CustomerField[] = drafts.map((d) => ({
      ...d,
      key: d.key || customerFieldKey(d.label),
      options: d.type === 'choice' ? d.options_text.split(',').map((o) => o.trim()).filter(Boolean) : undefined,
    }));
    const problem = customerFieldsProblem(next.filter((f) => !f.standard));
    if (problem) { toast.error(problem); return; }
    setSaving(true);
    const { error } = await supabase.from('site_settings')
      .upsert({ key: 'customer_fields', value: { fields: settingFromFields(next) } } as never, { onConflict: 'key' });
    setSaving(false);
    if (error) { toast.error(error.message); return; }
    toast.success('Customer fields saved');
    qc.invalidateQueries({ queryKey: ['customer-fields'] });
    onDone();
  };

  return (
    <section className="space-y-3" data-customer-field-definitions>
      <p className="text-xs text-muted-foreground">
        The fields every customer has. Each is a token in the contract templates, written as shown.
      </p>
      {drafts.map((d, i) => (
        <div key={d.key || i} className="space-y-2 rounded-lg border border-border p-3">
          {d.standard ? (
            <p className="text-sm">{d.label}</p>
          ) : (
            <div className="flex gap-2">
              <Input value={d.label} onChange={(e) => set(i, { label: e.target.value })} placeholder="Label, e.g. Fiscal year end" className="flex-1" />
              <Select value={d.type} onValueChange={(v) => set(i, { type: v as CustomerFieldType })}>
                <SelectTrigger className="w-32"><SelectValue /></SelectTrigger>
                <SelectContent>
                  {CUSTOMER_FIELD_TYPES.map((t) => <SelectItem key={t} value={t}>{TYPE_LABEL[t]}</SelectItem>)}
                </SelectContent>
              </Select>
              <Button variant="ghost" size="icon" aria-label="Remove field" onClick={() => setDrafts((x) => x.filter((_, j) => j !== i))}>
                <Trash2 className="h-4 w-4" />
              </Button>
            </div>
          )}
          {!d.standard && d.type === 'choice' && (
            <Input value={d.options_text} onChange={(e) => set(i, { options_text: e.target.value })} placeholder="Options, separated by commas" />
          )}
          <div className="flex flex-wrap items-center justify-between gap-2 text-[13px]">
            <label className="flex items-center gap-2">
              <Checkbox checked={d.required} onCheckedChange={(v) => set(i, { required: v === true })} />
              Required in an agreement
            </label>
            <code className="text-xs text-muted-foreground">{customerFieldToken(d.key || customerFieldKey(d.label) || 'key')}</code>
          </div>
        </div>
      ))}
      <div className="flex items-center gap-2">
        <Button variant="outline" size="sm"
          onClick={() => setDrafts((x) => [...x, { key: '', label: '', type: 'text', required: false, standard: false, options_text: '' }])}>
          <Plus className="mr-1 h-4 w-4" /> Add field
        </Button>
        <div className="flex-1" />
        <Button variant="ghost" size="sm" onClick={onDone} disabled={saving}>Cancel</Button>
        <Button size="sm" onClick={save} disabled={saving}>{saving ? 'Saving…' : 'Save'}</Button>
      </div>
    </section>
  );
}
