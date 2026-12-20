/*
 * What happened with a service order (a field-service work order), newest
 * first — the Activity panel's History on its page. Read from the row's own
 * dates and its visits; nothing here is stored twice.
 */

export interface ServiceOrderFacts {
  created_at: string;
  first_response_at?: string | null;
  completed_at?: string | null;
  status: string;
  updated_at?: string | null;
}

export interface ServiceOrderVisitFacts {
  id: string;
  scheduled_start: string;
  actual_start: string | null;
  actual_end: string | null;
  signed_at: string | null;
}

export interface ServiceOrderEvent {
  kind: string;
  at: string;
  label: string;
}

export function serviceOrderHistory(order: ServiceOrderFacts, visits: ServiceOrderVisitFacts[] = []): ServiceOrderEvent[] {
  const events: ServiceOrderEvent[] = [{ kind: 'created', at: order.created_at, label: 'Order created' }];
  if (order.first_response_at) events.push({ kind: 'response', at: order.first_response_at, label: 'First response' });
  for (const v of visits) {
    if (v.actual_start) events.push({ kind: `start-${v.id}`, at: v.actual_start, label: 'Technician clocked in' });
    if (v.actual_end) events.push({ kind: `end-${v.id}`, at: v.actual_end, label: 'Technician clocked out' });
    if (v.signed_at) events.push({ kind: `signed-${v.id}`, at: v.signed_at, label: 'Signed by the customer' });
  }
  if (order.completed_at) events.push({ kind: 'completed', at: order.completed_at, label: 'Completed' });
  if (order.status === 'cancelled' && order.updated_at) events.push({ kind: 'cancelled', at: order.updated_at, label: 'Cancelled' });
  return events.sort((a, b) => new Date(b.at).getTime() - new Date(a.at).getTime());
}
