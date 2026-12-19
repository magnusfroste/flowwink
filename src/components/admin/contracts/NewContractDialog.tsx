import { useEffect, useState, useRef } from 'react';
import { businessToday, homeCurrency } from '@/lib/platform-fallbacks';
import { useForm } from 'react-hook-form';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useNavigate } from 'react-router-dom';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import { supabase } from '@/integrations/supabase/client';
import { toast } from 'sonner';
import { useUpdateContract, type Contract } from '@/hooks/useContracts';
import { addMonthsYmd } from '@/lib/calendar-date';

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  contract?: Contract;
  /**
   * Prefill when the contract starts from a quote or a lead.
   *
   * `quote_id` is the link itself, not a convenience: before it existed the
   * handoff copied values and encoded the origin as prose in the title
   * (`Avtal — QUO-2026-00005`), so nothing downstream could answer which quote
   * became which agreement.
   */
  prefill?: {
    counterparty_name?: string;
    counterparty_email?: string;
    value_cents?: number;
    title?: string;
    quote_id?: string;
    /** Drafted straight from a deal, with no quote: the agreement takes a copy
     *  of the deal's lines — its price table, recurring fee and services. */
    deal_id?: string;
    /** The customer's company, when there is no quote to find it by. */
    company_id?: string;
    /** The quote's currency: its amounts mean nothing in another. */
    currency?: string;
    /** Recurring-value model: what the agreement bills, inherited from the
     *  quote's recurring lines. Null/undefined for a pure one-time quote. */
    billing?: { billing_amount_cents: number; billing_interval: 'month' | 'year' } | null;
    /** Binding term (months) from the quote — derives the end date so
     *  create_subscription_from_contract can compute the commitment. */
    term_months?: number | null;
  };
}


interface FormValues {
  title: string;
  contract_type: string;
  status: string;
  counterparty_name: string;
  counterparty_email: string;
  start_date: string;
  end_date: string;
  renewal_type: string;
  renewal_notice_days: number;
  value_cents: number;
  currency: string;
  notes: string;
  /** Asked for when the agreement is drafted; never columns of the agreement. */
  org_number: string;
  counterparty_address: string;
}

/** What `contract_draft_asks` answers: the customer facts this template's
 *  texts print and the customer's company does not have yet. */
interface DraftAsks {
  asks: Array<'org_number' | 'address'>;
  company: { id: string; name: string } | null;
}

export function NewContractDialog({ open, onOpenChange, contract, prefill }: Props) {
  const updateContract = useUpdateContract();
  const qc = useQueryClient();
  const navigate = useNavigate();
  const isEdit = !!contract;

  // Templates were reachable to agents (manage_contract, template_id) but not
  // from here — a salesperson pressing "New contract" got a blank form and the
  // organisation's own agreement wordings stayed invisible to the people who
  // sell from them.
  const [templateId, setTemplateId] = useState<string>('');
  const [creatingFromTemplate, setCreatingFromTemplate] = useState(false);
  const { data: templates = [] } = useQuery({
    queryKey: ['contract-templates', 'active'],
    enabled: open && !isEdit,
    queryFn: async () => {
      const { data, error } = await supabase
        .from('contract_templates')
        .select('id, name, description, contract_type, is_default, default_currency, default_renewal_type, default_renewal_notice_days, default_value_cents, attached_template_ids')
        .eq('is_active', true)
        .order('is_default', { ascending: false })
        .order('name');
      if (error) throw error;
      return data ?? [];
    },
  });
  const selectedTemplate = templates.find((t) => t.id === templateId);
  const brings = (selectedTemplate?.attached_template_ids ?? [])
    .map((id) => templates.find((t) => t.id === id)?.name).filter(Boolean);

  const { register, handleSubmit, reset, setValue, watch } = useForm<FormValues>({
    defaultValues: {
      title: '',
      contract_type: 'service',
      status: 'draft',
      counterparty_name: '',
      counterparty_email: '',
      start_date: '',
      end_date: '',
      renewal_type: 'none',
      renewal_notice_days: 30,
      value_cents: 0,
      currency: homeCurrency(),
      notes: '',
      org_number: '',
      counterparty_address: '',
    },
  });

  // The house has one agreement to start from: it is chosen already. With
  // several, the person chooses.
  useEffect(() => {
    if (!open || isEdit || templateId) return;
    const defaults = templates.filter((t) => t.is_default);
    const one = templates.length === 1 ? templates[0] : defaults.length === 1 ? defaults[0] : null;
    if (one) setTemplateId(one.id);
  }, [open, isEdit, templateId, templates]);

  // FINDING 2026-12-16: the draft read "[KUNDENS ORGNR]" and "[KUNDENS ADRESS]"
  // and nothing had asked. Which of the two this template prints and the
  // customer's company lacks is the database's answer; the name is the one the
  // person last left the field with, not every keystroke.
  const [askName, setAskName] = useState('');
  const { data: draftAsks } = useQuery({
    queryKey: ['contract-draft-asks', templateId, prefill?.quote_id ?? null, prefill?.company_id ?? null, askName],
    enabled: open && !isEdit && !!templateId,
    queryFn: async (): Promise<DraftAsks> => {
      const { data, error } = await supabase.rpc('contract_draft_asks', {
        p_template_id: templateId,
        p_quote_id: prefill?.quote_id || undefined,
        p_company_id: prefill?.company_id || undefined,
        p_counterparty_name: askName || undefined,
      });
      if (error) throw error;
      return data as unknown as DraftAsks;
    },
  });
  const asksFor = (f: 'org_number' | 'address') => !isEdit && !!draftAsks?.asks?.includes(f);

  // Filled in when the dialog opens, and only then. The page behind hands over a
  // new `prefill` each time it draws, and that emptied the form and unpicked the
  // template while a person was writing (2026-12-15).
  const latest = useRef({ contract, prefill });
  latest.current = { contract, prefill };
  const contractId = contract?.id;
  useEffect(() => {
    if (!open) return;
    const { contract, prefill } = latest.current;
    if (contract) {
      reset({
        title: contract.title,
        contract_type: contract.contract_type,
        status: contract.status,
        counterparty_name: contract.counterparty_name,
        counterparty_email: contract.counterparty_email || '',
        start_date: contract.start_date || '',
        end_date: contract.end_date || '',
        renewal_type: contract.renewal_type,
        renewal_notice_days: contract.renewal_notice_days || 30,
        value_cents: contract.value_cents / 100,
        currency: contract.currency,
        notes: contract.notes || '',
        org_number: '', counterparty_address: '',
      });
    } else {
      // A binding term derives the dates up front: the form SHOWS what the
      // commitment will be, and create_subscription_from_contract later reads
      // exactly these dates to compute commitment_months. Nothing hidden.
      const startStr = businessToday();
      const endStr = prefill?.term_months ? addMonthsYmd(startStr, prefill.term_months) : '';
      reset({
        title: prefill?.title ?? '', contract_type: 'service', status: 'draft',
        counterparty_name: prefill?.counterparty_name ?? '',
        counterparty_email: prefill?.counterparty_email ?? '',
        start_date: prefill?.term_months ? startStr : '',
        end_date: endStr,
        renewal_type: 'none',
        renewal_notice_days: 30,
        value_cents: (prefill?.value_cents ?? 0) / 100,
        currency: prefill?.currency || homeCurrency(), notes: '',
        org_number: '', counterparty_address: '',
      });
      setTemplateId('');
      setAskName(prefill?.counterparty_name ?? '');
    }
  }, [open, contractId, reset]);

  // Picking a template adopts its defaults so the form shows what will actually
  // be written, rather than leaving stale values the RPC then overrides.
  useEffect(() => {
    if (!selectedTemplate) return;
    const { prefill } = latest.current;
    setValue('contract_type', selectedTemplate.contract_type);
    setValue('currency', prefill?.currency || (selectedTemplate.default_currency ?? undefined));
    setValue('renewal_type', selectedTemplate.default_renewal_type ?? 'none');
    if (selectedTemplate.default_renewal_notice_days != null) {
      setValue('renewal_notice_days', selectedTemplate.default_renewal_notice_days);
    }
    if (selectedTemplate.default_value_cents != null && !prefill?.value_cents) {
      setValue('value_cents', selectedTemplate.default_value_cents / 100);
    }
  }, [selectedTemplate, setValue]);

  const onSubmit = async (data: FormValues) => {
    // From a template, the body has to be rendered server-side — the same RPC
    // the agent path uses, so both surfaces produce byte-identical agreements
    // and there is only one place where token substitution can go wrong.
    if (!isEdit) {
      if (!selectedTemplate) return;
      if (!data.counterparty_name?.trim()) {
        toast.error('Counterparty is required when starting from a template');
        return;
      }
      setCreatingFromTemplate(true);
      try {
        const { data: created, error } = await supabase.rpc('create_contract_from_template', {
          p_template_id: templateId,
          p_counterparty_name: data.counterparty_name.trim(),
          p_counterparty_email: data.counterparty_email || null,
          p_overrides: {
            title: data.title || undefined,
            start_date: data.start_date || undefined,
            end_date: data.end_date || undefined,
            value_cents: Math.round(data.value_cents * 100),
            currency: data.currency,
            // Carried through so the agreement records the quote it came from.
            quote_id: prefill?.quote_id || undefined,
            // Without a quote the deal is the origin, and its lines are the price.
            deal_id: prefill?.deal_id || undefined,
            company_id: prefill?.company_id || undefined,
            // What was asked for goes into the text, and the company keeps it.
            org_number: asksFor('org_number') ? data.org_number.trim() || undefined : undefined,
            counterparty_address: asksFor('address') ? data.counterparty_address.trim() || undefined : undefined,
          },
        });
        if (error) throw error;
        // The quote's recurring cadence becomes the agreement's billing terms —
        // the same fields create_subscription_from_contract reads to give the
        // born service its interval and amount. billing_enabled stays the
        // operator's dial: we seed WHAT to bill, they decide WHEN to start.
        const newId = (created as Array<{ contract_id: string }> | null)?.[0]?.contract_id;
        if (newId && prefill?.billing) {
          const { error: billErr } = await supabase
            .from('contracts')
            .update({
              billing_amount_cents: prefill.billing.billing_amount_cents,
              billing_interval: prefill.billing.billing_interval,
            } as never)
            .eq('id', newId);
          if (billErr) toast.error(`Contract created, but billing terms not set: ${billErr.message}`);
        }
        await qc.invalidateQueries({ queryKey: ['contracts'] });
        if (prefill?.deal_id) await qc.invalidateQueries({ queryKey: ['deal', prefill.deal_id] });
        if (draftAsks?.company) {
          await qc.invalidateQueries({ queryKey: ['company', draftAsks.company.id] });
          await qc.invalidateQueries({ queryKey: ['companies'] });
        }
        toast.success('Contract drafted from template');
        onOpenChange(false);
        // The draft is the next thing to read: open it.
        if (newId) navigate(`/admin/contracts/${newId}`);
      } catch (e) {
        toast.error(`Could not create from template: ${(e as Error).message}`);
      } finally {
        setCreatingFromTemplate(false);
      }
      return;
    }

    // The two asked-for facts are the company's, never columns of the agreement.
    const columns: Partial<FormValues> = { ...data };
    delete columns.org_number;
    delete columns.counterparty_address;
    updateContract.mutate({
      id: contract!.id,
      ...columns,
      value_cents: Math.round(data.value_cents * 100),
      start_date: data.start_date || null,
      end_date: data.end_date || null,
      counterparty_email: data.counterparty_email || null,
      notes: data.notes || null,
    } as Contract & { id: string }, { onSuccess: () => onOpenChange(false) });
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{isEdit ? 'Edit Contract' : 'New Contract'}</DialogTitle>
        </DialogHeader>

        <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
          {!isEdit && (
            <div>
              <Label>Template</Label>
              <Select value={templateId} onValueChange={setTemplateId}>
                <SelectTrigger aria-label="Template"><SelectValue placeholder="Choose a template…" /></SelectTrigger>
                <SelectContent>
                  {templates.map((t) => (
                    <SelectItem key={t.id} value={t.id}>{t.name}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <p className="mt-1 text-xs text-muted-foreground">
                {selectedTemplate
                  ? selectedTemplate.description || 'The full agreement text is rendered from this template.'
                  : templates.length
                    ? 'The agreement gets its text from a template. You can edit the text afterwards.'
                    : 'No templates yet. An agreement needs a text: create a template under Contracts → Templates first.'}
              </p>
              {brings.length > 0 && (
                <p className="mt-1 text-xs text-muted-foreground">Attached with it: {brings.join(', ')}</p>
              )}
              {prefill?.deal_id && !prefill.quote_id && (
                <p className="mt-1 text-xs text-muted-foreground" data-testid="contract-from-deal">
                  Prices, the recurring fee and the services come from the deal's lines, as they are now. Changing the deal afterwards does not change the agreement.
                </p>
              )}
            </div>
          )}

          <div className="grid grid-cols-2 gap-4">
            <div>
              <Label htmlFor="contract-counterparty">Counterparty</Label>
              <Input
                id="contract-counterparty"
                {...register('counterparty_name', { onBlur: (e) => setAskName(String(e.target.value ?? '').trim()) })}
                placeholder="Company or person name"
              />
            </div>
            <div>
              <Label htmlFor="contract-email">Email</Label>
              <Input id="contract-email" {...register('counterparty_email')} type="email" placeholder="contact@example.com" />
            </div>
          </div>

          {(asksFor('org_number') || asksFor('address')) && (
            <div className="space-y-3 rounded-md border border-border bg-muted/40 p-3" data-testid="contract-draft-asks">
              <p className="text-sm font-medium">The agreement text needs</p>
              {asksFor('org_number') && (
                <div>
                  <Label htmlFor="contract-org-number">Org number</Label>
                  <Input id="contract-org-number" {...register('org_number')} placeholder="556677-8899" />
                </div>
              )}
              {asksFor('address') && (
                <div>
                  <Label htmlFor="contract-address">Address</Label>
                  <Input id="contract-address" {...register('counterparty_address')} placeholder="Street, postal code, city" />
                </div>
              )}
              <p className="text-xs text-muted-foreground">
                {draftAsks?.company
                  ? `Saved on ${draftAsks.company.name}, so it is asked for once.`
                  : 'This contact has no company: used in this agreement only.'}
                {' '}Leave a field empty to decide it later: the agreement is not sent while its text has an open [bracket].
              </p>
            </div>
          )}

          <div>
            <Label htmlFor="contract-title">Title</Label>
            <Input
              id="contract-title"
              {...register('title')}
              placeholder={selectedTemplate ? `${selectedTemplate.name} — <counterparty>` : 'Service Agreement — Acme Corp'}
            />
          </div>

          {/* Type, status, renewal and notes are the template's when an agreement
              is drafted (the draft took none of them from here, and showed them
              anyway): they are edited on an agreement that exists. */}
          {isEdit && (
            <div className="grid grid-cols-2 gap-4">
              <div>
                <Label>Type</Label>
                <Select value={watch('contract_type')} onValueChange={(v) => setValue('contract_type', v)}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="service">Service</SelectItem>
                    <SelectItem value="nda">NDA</SelectItem>
                    <SelectItem value="employment">Employment</SelectItem>
                    <SelectItem value="lease">Lease</SelectItem>
                    <SelectItem value="other">Other</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div>
                <Label>Status</Label>
                <Select value={watch('status')} onValueChange={(v) => setValue('status', v)}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="draft">Draft</SelectItem>
                    <SelectItem value="pending_signature">Pending Signature</SelectItem>
                    <SelectItem value="active">Active</SelectItem>
                    <SelectItem value="expired">Expired</SelectItem>
                    <SelectItem value="terminated">Terminated</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>
          )}

          <div className={isEdit ? 'grid grid-cols-2 gap-4' : 'grid grid-cols-3 gap-4'}>
            <div>
              <Label htmlFor="contract-start">Start Date</Label>
              <Input id="contract-start" {...register('start_date')} type="date" />
            </div>
            <div>
              <Label htmlFor="contract-end">End Date</Label>
              <Input id="contract-end" {...register('end_date')} type="date" />
            </div>
            {!isEdit && (
              <div>
                <Label htmlFor="contract-value">Value ({watch('currency')})</Label>
                <Input id="contract-value" {...register('value_cents', { valueAsNumber: true })} type="number" step="0.01" />
              </div>
            )}
          </div>
          {!isEdit && !!prefill?.term_months && (
            <p className="-mt-2 text-xs text-muted-foreground" data-testid="contract-term-hint">
              The dates are the quote's contract term, {prefill.term_months} months from today: move the start if the
              service starts later. The value is the whole term, excl. VAT.
            </p>
          )}

          {isEdit && (
            <>
              <div className="grid grid-cols-3 gap-4">
                <div>
                  <Label>Renewal</Label>
                  <Select value={watch('renewal_type')} onValueChange={(v) => setValue('renewal_type', v)}>
                    <SelectTrigger><SelectValue /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="none">None</SelectItem>
                      <SelectItem value="auto">Auto</SelectItem>
                      <SelectItem value="manual">Manual</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                <div>
                  <Label>Notice Days</Label>
                  <Input {...register('renewal_notice_days', { valueAsNumber: true })} type="number" />
                </div>
                <div>
                  <Label htmlFor="contract-value">Value ({watch('currency')})</Label>
                  <Input id="contract-value" {...register('value_cents', { valueAsNumber: true })} type="number" step="0.01" />
                </div>
              </div>

              <div>
                <Label>Notes</Label>
                <Textarea {...register('notes')} rows={3} placeholder="Internal notes…" />
              </div>
            </>
          )}

          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>Cancel</Button>
            <Button type="submit" disabled={updateContract.isPending || creatingFromTemplate || (!isEdit && !selectedTemplate)}>
              {isEdit ? 'Save' : 'Draft from template'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
