/*
 * What happened with a service (a subscriptions row), newest first — the
 * Activity panel's History on its page. Read from the row's own dates and its
 * invoices; nothing here is stored twice.
 */

export interface ServiceFacts {
  created_at: string;
  trial_start?: string | null;
  delivered_on?: string | null;
  delivery_notice_sent_at?: string | null;
  renewal_reminder_sent_at?: string | null;
  canceled_at?: string | null;
  ended_at?: string | null;
}

export interface ServiceInvoiceFacts {
  invoice_number: string;
  issue_date: string;
  status: string;
  paid_at: string | null;
}

export interface ServiceEvent {
  kind: string;
  at: string;
  label: string;
}

export function serviceHistory(sub: ServiceFacts, invoices: ServiceInvoiceFacts[] = []): ServiceEvent[] {
  const events: ServiceEvent[] = [{ kind: 'created', at: sub.created_at, label: 'Service created' }];
  if (sub.trial_start) events.push({ kind: 'trial', at: sub.trial_start, label: 'Trial started' });
  if (sub.delivered_on) events.push({ kind: 'delivered', at: sub.delivered_on, label: 'Delivered to the customer' });
  if (sub.delivery_notice_sent_at) {
    events.push({ kind: 'delivery_notice', at: sub.delivery_notice_sent_at, label: 'Customer told it is delivered' });
  }
  for (const inv of invoices) {
    if (inv.status === 'draft' || inv.status === 'cancelled' || inv.status === 'void') continue;
    events.push({ kind: `invoiced-${inv.invoice_number}`, at: inv.issue_date, label: `Invoiced · ${inv.invoice_number}` });
    if (inv.paid_at) events.push({ kind: `paid-${inv.invoice_number}`, at: inv.paid_at, label: `Paid · ${inv.invoice_number}` });
  }
  if (sub.renewal_reminder_sent_at) {
    events.push({ kind: 'renewal', at: sub.renewal_reminder_sent_at, label: 'Renewal reminder sent' });
  }
  if (sub.canceled_at) events.push({ kind: 'canceled', at: sub.canceled_at, label: 'Canceled' });
  if (sub.ended_at) events.push({ kind: 'ended', at: sub.ended_at, label: 'Ended' });
  return events.sort((a, b) => new Date(b.at).getTime() - new Date(a.at).getTime());
}
