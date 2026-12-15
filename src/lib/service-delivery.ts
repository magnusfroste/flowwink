/** What mark_service_delivered answers about the invoicing. */
export interface DeliveryAnswer {
  delivered: boolean;
  billing?: 'started' | 'joins' | 'off' | 'no_recurring_fee' | 'invoicing_off' | 'agreement_not_active' | 'no_agreement';
  next_invoice_date?: string | null;
  note?: string;
}

/** The sentence after "Service marked as delivered". */
export function deliveryOutcome(answer: DeliveryAnswer | null, formatDate: (d: string) => string): string | undefined {
  if (!answer) return undefined;
  if (!answer.delivered) return answer.note;
  const on = answer.next_invoice_date ? formatDate(answer.next_invoice_date) : null;
  switch (answer.billing) {
    case 'started': return `The agreement is invoiced from ${on}.`;
    case 'joins': return `It is on the agreement's next invoice, ${on}, from its delivery day.`;
    case 'off': return 'Nothing is invoiced: invoicing is switched off on the agreement.';
    case 'no_recurring_fee': return 'Nothing is invoiced: the agreement has no recurring fee.';
    case 'invoicing_off': return 'Nothing is invoiced: the Invoicing module is switched off.';
    case 'agreement_not_active': return 'Nothing is invoiced: the agreement is not active.';
    default: return undefined;
  }
}
