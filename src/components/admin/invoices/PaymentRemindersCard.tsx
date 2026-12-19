import { useEffect, useState } from 'react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Button } from '@/components/ui/button';
import { Switch } from '@/components/ui/switch';
import { useInvoiceReminderSettings, useUpdateInvoiceReminderSettings } from '@/hooks/useInvoiceReminders';
import { parseReminderDays, reminderPlanInWords } from '@/lib/reminder-plan';

/**
 * The reminder plan of invoices that belong to no agreement: a switch, the
 * days, and the plan read back in words. An agreement's invoices follow the
 * plan on the agreement (its Billing panel); which invoice is due is the
 * database's rule either way (claim_invoice_reminders), run every morning.
 * It sits ABOVE the aging report: under it, a business with many customers
 * had to scroll past every one of them to find how they are reminded.
 */
export function PaymentRemindersCard() {
  const { data, isLoading } = useInvoiceReminderSettings();
  const save = useUpdateInvoiceReminderSettings();
  const [enabled, setEnabled] = useState(true);
  const [daysText, setDaysText] = useState('7, 14');
  useEffect(() => {
    if (!data) return;
    setEnabled(data.enabled);
    setDaysText(data.days.join(', '));
  }, [data]);

  if (isLoading || !data) return null;

  const days = parseReminderDays(daysText);
  const changed = enabled !== data.enabled || days.join(',') !== data.days.join(',');

  return (
    <Card className="mt-4" data-testid="payment-reminders">
      <CardHeader>
        <CardTitle className="text-base">Payment reminders</CardTitle>
        <CardDescription>
          For invoices that belong to no agreement. An agreement's invoices follow the plan on the agreement, under Billing.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-3">
        <div className="flex items-center gap-3">
          <Switch id="invoice-reminders-enabled" checked={enabled} onCheckedChange={setEnabled} />
          <Label htmlFor="invoice-reminders-enabled">Send payment reminders</Label>
        </div>
        {enabled ? (
          <div className="max-w-xl">
            <Label htmlFor="invoice-reminder-days" className="text-xs">
              Days after the due date (a negative number is before it)
            </Label>
            <Input
              id="invoice-reminder-days"
              value={daysText}
              onChange={(e) => setDaysText(e.target.value)}
              placeholder="7, 14"
            />
            <p className="text-xs text-muted-foreground mt-1" data-testid="payment-reminder-plan">
              {reminderPlanInWords(days)} Sent by itself every morning, in the customer's language, with the invoice
              attached. An invoice the customer was never e-mailed is not reminded, and a day that passed more than
              three days ago is left to you.
            </p>
          </div>
        ) : (
          <p className="text-xs text-muted-foreground" data-testid="payment-reminder-plan">
            No reminder is sent for invoices without an agreement. An unpaid invoice is still listed as overdue.
          </p>
        )}
        <Button size="sm" onClick={() => save.mutate({ enabled, days })} disabled={!changed || save.isPending}>
          Save
        </Button>
      </CardContent>
    </Card>
  );
}
