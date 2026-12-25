/**
 * Contract billing schedule + payment-reminder policy.
 * generate_contract_invoice() makes the invoice, the automation on
 * contract.invoiced mails it; the reminders go out every morning by the
 * agreement's own plan (send_contract_invoice_reminders).
 */
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Play, Save, Zap } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Badge } from '@/components/ui/badge';
import {
  useUpdateContractBilling,
  useGenerateContractInvoiceNow,
  useContractInvoices,
  useContractInvoicePreview,
  useContractInvoiceReminders,
  useTriggerContractBillingCron,
} from '@/hooks/useContractsParity';
import { parseReminderDays, reminderPlanInWords } from '@/lib/reminder-plan';
import { usePlatformFormat } from '@/hooks/usePlatformFormat';
import { businessToday } from '@/lib/platform-fallbacks';

interface ContractLike {
  id: string;
  status: string;
  currency: string;
  billing_enabled?: boolean;
  billing_amount_cents?: number | null;
  billing_interval?: 'week' | 'month' | 'quarter' | 'year' | null;
  billing_interval_count?: number;
  billing_next_date?: string | null;
  billing_tax_rate?: number;
  billing_due_in_days?: number;
  billing_reminder_offsets?: number[];
  billing_reminders_enabled?: boolean;
}

export function ContractBillingPanel({ contract }: { contract: ContractLike }) {
  const { formatCurrency, formatDate, formatDateTime } = usePlatformFormat();
  const formatMoney = (cents: number, currency: string) => formatCurrency(cents, currency);
  const update = useUpdateContractBilling();
  const genNow = useGenerateContractInvoiceNow();
  const sweep = useTriggerContractBillingCron();
  const { data: invoices = [] } = useContractInvoices(contract.id);
  const { data: preview } = useContractInvoicePreview(contract.id);
  const { data: reminders = [] } = useContractInvoiceReminders(contract.id);

  const [enabled, setEnabled] = useState(!!contract.billing_enabled);
  const [amount, setAmount] = useState(String((contract.billing_amount_cents ?? 0) / 100));
  const [interval, setInterval] = useState(contract.billing_interval ?? 'month');
  const [intervalCount, setIntervalCount] = useState(contract.billing_interval_count ?? 1);
  const [nextDate, setNextDate] = useState(contract.billing_next_date ?? '');
  // Shown as a percentage, as on the quote and the invoice; stored as a fraction (0.25).
  const asPercent = (rate: number | null | undefined) => String(Math.round((rate ?? 0.25) * 10000) / 100);
  const [taxRate, setTaxRate] = useState(asPercent(contract.billing_tax_rate));
  const [dueDays, setDueDays] = useState(contract.billing_due_in_days ?? 30);
  const [remindersOn, setRemindersOn] = useState(contract.billing_reminders_enabled ?? true);
  const [offsetsStr, setOffsetsStr] = useState((contract.billing_reminder_offsets ?? [7, 14]).join(', '));

  // Sync when parent re-fetches the contract.
  useEffect(() => {
    setEnabled(!!contract.billing_enabled);
    setAmount(String((contract.billing_amount_cents ?? 0) / 100));
    setInterval(contract.billing_interval ?? 'month');
    setIntervalCount(contract.billing_interval_count ?? 1);
    setNextDate(contract.billing_next_date ?? '');
    setTaxRate(asPercent(contract.billing_tax_rate));
    setDueDays(contract.billing_due_in_days ?? 30);
    setRemindersOn(contract.billing_reminders_enabled ?? true);
    setOffsetsStr((contract.billing_reminder_offsets ?? [7, 14]).join(', '));
    // Delivery and an invoice move these two on the server.
  }, [contract.id, contract.billing_enabled, contract.billing_next_date]);

  const parseOffsets = (): number[] => parseReminderDays(offsetsStr);

  const handleSave = async () => {
    await update.mutateAsync({
      contract_id: contract.id,
      patch: {
        billing_enabled: enabled,
        billing_amount_cents: Math.round(Number(amount) * 100) || 0,
        billing_interval: interval as any,
        billing_interval_count: Number(intervalCount) || 1,
        billing_next_date: nextDate || null,
        billing_tax_rate: (Number(taxRate) || 0) / 100,
        billing_due_in_days: Number(dueDays) || 30,
        billing_reminders_enabled: remindersOn,
        billing_reminder_offsets: parseOffsets(),
      },
    });
  };

  const canGenerate = !!preview?.invoice_date && preview.invoice_date <= businessToday();

  return (
    <div className="space-y-4">
      {preview && (preview.lines.length > 0 || preview.awaiting_delivery.length > 0) && (
        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="text-base">
              Next invoice{preview.invoice_date ? ` · ${formatDate(preview.invoice_date)}` : ''}
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-2 text-sm">
            {preview.lines.map((line, i) => (
              <div key={i} className="flex justify-between gap-4">
                <span>{line.description}</span>
                <span className="tabular-nums whitespace-nowrap">{formatMoney(line.amount_cents, preview.currency)}</span>
              </div>
            ))}
            {preview.lines.length > 0 && (
              <div className="flex justify-between gap-4 border-t pt-2 font-medium">
                <span>Total excl. tax</span>
                <span className="tabular-nums whitespace-nowrap">{formatMoney(preview.subtotal_cents, preview.currency)}</span>
              </div>
            )}
            {!preview.bank_details && (
              <p className="text-destructive">
                The invoice will not say how to pay: no bankgiro or IBAN is set. Add it under{' '}
                <Link to="/admin/invoices" className="underline">Invoices</Link> → E-invoice.
              </p>
            )}
            {preview.awaiting_delivery.length > 0 && (
              <p className="text-muted-foreground">
                Not delivered yet, so not invoiced: {preview.awaiting_delivery.join(', ')}. Mark a service as delivered under{' '}
                <Link to="/admin/subscriptions" className="underline">Subscriptions</Link> and it is invoiced from that day.
              </p>
            )}
          </CardContent>
        </Card>
      )}

      <Card>
        <CardHeader className="pb-3">
          <div className="flex items-center justify-between gap-2">
            <CardTitle className="text-base">Billing schedule</CardTitle>
            {contract.status !== 'active' && (
              <Badge variant="outline" className="text-xs">
                Contract must be active to auto-invoice
              </Badge>
            )}
          </div>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="flex items-center gap-3">
            <Switch id="billing-enabled" checked={enabled} onCheckedChange={setEnabled} />
            <Label htmlFor="billing-enabled">Invoice this agreement by itself</Label>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
            <div>
              <Label htmlFor="billing-amount" className="text-xs">Amount per period, excl. VAT ({contract.currency})</Label>
              <Input id="billing-amount" type="number" step="0.01" value={amount} onChange={(e) => setAmount(e.target.value)} />
            </div>
            <div>
              <Label className="text-xs">Period</Label>
              <Select value={interval ?? 'month'} onValueChange={(v) => setInterval(v as any)}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="week">Week</SelectItem>
                  <SelectItem value="month">Month</SelectItem>
                  <SelectItem value="quarter">Quarter</SelectItem>
                  <SelectItem value="year">Year</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div>
              <Label htmlFor="billing-every" className="text-xs">Periods per invoice (1 = every period)</Label>
              <Input
                id="billing-every"
                type="number"
                min={1}
                value={intervalCount}
                onChange={(e) => setIntervalCount(Number(e.target.value) || 1)}
              />
            </div>
            <div>
              <Label className="text-xs">Next invoice date</Label>
              <Input type="date" value={nextDate ?? ''} onChange={(e) => setNextDate(e.target.value)} />
            </div>
            <div>
              <Label htmlFor="billing-tax" className="text-xs">Tax rate (%)</Label>
              <Input id="billing-tax" type="number" step="1" min={0} max={100} value={taxRate} onChange={(e) => setTaxRate(e.target.value)} />
            </div>
            <div>
              <Label className="text-xs">Payment terms (days)</Label>
              <Input type="number" min={0} value={dueDays} onChange={(e) => setDueDays(Number(e.target.value) || 30)} />
            </div>
          </div>

          <div className="border-t pt-4 space-y-3">
            <div className="flex items-center gap-3">
              <Switch id="reminders-enabled" checked={remindersOn} onCheckedChange={setRemindersOn} />
              <Label htmlFor="reminders-enabled">Send payment reminders</Label>
            </div>
            {remindersOn ? (
              <div data-testid="reminder-plan">
                <Label htmlFor="reminder-days" className="text-xs">
                  Days after the due date (a negative number is before it)
                </Label>
                <Input
                  id="reminder-days"
                  value={offsetsStr}
                  onChange={(e) => setOffsetsStr(e.target.value)}
                  placeholder="7, 14"
                />
                <p className="text-xs text-muted-foreground mt-1">
                  {reminderPlanInWords(parseOffsets())} Sent by itself every morning, in the customer's language, with the
                  invoice attached. An invoice the customer was never e-mailed is not reminded.
                </p>
              </div>
            ) : (
              <p className="text-xs text-muted-foreground" data-testid="reminder-plan">
                No reminder is sent for this agreement's invoices. An unpaid invoice is still listed as overdue.
              </p>
            )}
          </div>

          <div className="flex flex-wrap gap-2">
            <Button size="sm" onClick={handleSave} disabled={update.isPending}>
              <Save className="h-4 w-4 mr-1" /> Save schedule
            </Button>
            <Button
              size="sm"
              variant="outline"
              onClick={() => genNow.mutate(contract.id)}
              disabled={!canGenerate || genNow.isPending}
              title={canGenerate ? 'Generate invoice now' : 'Nothing is due: the agreement must be active, with a delivered service and an invoice date that has come'}
            >
              <Zap className="h-4 w-4 mr-1" /> Generate invoice now
            </Button>
            <Button
              size="sm"
              variant="ghost"
              onClick={() => sweep.mutate()}
              disabled={sweep.isPending}
              title="Runs the morning's invoicing now, for every agreement that has an invoice due — not only this one"
            >
              <Play className="h-4 w-4 mr-1" /> Run the morning's invoicing now
            </Button>
          </div>
        </CardContent>
      </Card>

      {/* Generated invoices */}
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-base">Generated invoices ({invoices.length})</CardTitle>
        </CardHeader>
        <CardContent className="space-y-2">
          {invoices.length === 0 ? (
            <p className="text-sm text-muted-foreground">No invoices generated yet.</p>
          ) : (
            invoices.map((inv) => {
              const paid = (inv.paid_amount_cents ?? 0) >= inv.total_cents;
              return (
                <div key={inv.id} className="flex items-center justify-between rounded-md border p-3 text-sm">
                  <div>
                    <div className="font-medium">{inv.invoice_number}</div>
                    <div className="text-xs text-muted-foreground">
                      Issued {inv.issue_date ? formatDate(inv.issue_date) : '—'}
                      {inv.due_date && ` · Due ${formatDate(inv.due_date)}`}
                      {inv.emailed_at ? ` · E-mailed ${formatDateTime(inv.emailed_at)}` : ' · Not e-mailed'}
                    </div>
                  </div>
                  <div className="text-right">
                    <div className="font-medium">{formatMoney(inv.total_cents, inv.currency)}</div>
                    <Badge
                      variant="outline"
                      className={
                        paid
                          ? 'bg-green-100 text-green-800 dark:bg-green-900/30 dark:text-green-400'
                          : inv.status === 'overdue'
                            ? 'bg-red-100 text-red-800 dark:bg-red-900/30 dark:text-red-400'
                            : 'bg-muted text-muted-foreground'
                      }
                    >
                      {paid ? 'paid' : inv.status}
                    </Badge>
                  </div>
                </div>
              );
            })
          )}
        </CardContent>
      </Card>

      {/* Reminders log */}
      {reminders.length > 0 && (
        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="text-base">Reminders sent ({reminders.length})</CardTitle>
          </CardHeader>
          <CardContent className="space-y-1">
            {reminders.map((r) => (
              <div key={r.id} className="text-xs flex items-center justify-between border-b py-1 last:border-0">
                <span>
                  {r.recipient ?? '—'} ·{' '}
                  {r.offset_days > 0 ? `${r.offset_days} days after the due date`
                    : r.offset_days < 0 ? `${-r.offset_days} days before the due date` : 'on the due date'}
                </span>
                <span className="text-muted-foreground">{formatDateTime(r.sent_at)}</span>
              </div>
            ))}
          </CardContent>
        </Card>
      )}
    </div>
  );
}
