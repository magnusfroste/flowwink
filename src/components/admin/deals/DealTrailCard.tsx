import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { ArrowRight, FileText, Plus } from 'lucide-react';
import { useQuotesByDeal } from '@/hooks/useQuotesByDeal';
import { useCreateQuote, type QuoteStatus } from '@/hooks/useQuotes';
import { useDealTrail, type DealTrailNext } from '@/hooks/useDealTrail';
import { computeRecurringRollup } from '@/lib/recurring-value';
import { usePlatformFormat } from '@/hooks/usePlatformFormat';
import { DeliverServiceDialog } from '@/components/admin/subscriptions/DeliverServiceDialog';
import { NewContractDialog } from '@/components/admin/contracts/NewContractDialog';
import { useIsModuleEnabled } from '@/hooks/useModules';

/** Who and what an agreement drafted straight from the deal starts with. */
export interface DealAgreementStart {
  counterparty_name?: string;
  counterparty_email?: string;
  company_id?: string;
  currency?: string;
  term_months?: number | null;
  value_cents?: number;
}

interface Props {
  dealId: string;
  leadId: string | null;
  canEdit: boolean;
  /** The deal's own facts for an agreement drafted without a quote. */
  agreementStart?: DealAgreementStart;
}

const QUOTE_VARIANT: Partial<Record<QuoteStatus, 'secondary' | 'default' | 'outline' | 'destructive'>> = {
  draft: 'outline', sent: 'secondary', accepted: 'default', rejected: 'destructive', expired: 'destructive',
};
/** A quote whose last day still matters. The database knows more statuses than the admin's type names. */
const OPEN_QUOTE: string[] = ['draft', 'pending_approval', 'sent', 'viewed'];
const SERVICE_STATUS: Record<string, string> = { provisioning: 'Waiting for delivery', active: 'Delivered' };
const words = (status: string) => status.replace(/_/g, ' ');

/** What the next step is, in a sentence, and where its button goes. */
function nextStep(next: DealTrailNext, day: (d: string) => string, direct = false): { text: string; action?: string; to?: string; create?: boolean } | null {
  const n = next.number ?? '';
  switch (next.step) {
    case 'create_quote':
      return {
        text: next.after === 'rejected' ? 'The customer declined the last quote. Next: a new quote, or mark the deal as lost.'
          : next.after === 'expired' ? 'The last quote expired. Next: a new quote.'
          : direct ? 'Next: a quote for the customer, or the agreement directly when the order is the offer.'
          : 'Next: a quote for the customer.',
        action: 'Create quote', create: true,
      };
    case 'send_quote':
      return { text: `Next: finish quote ${n} and send it.`, action: 'Open the quote', to: `/admin/quotes/${next.quote_id}` };
    case 'await_answer':
      return {
        text: `Waiting for the customer's answer to ${n}`
          + (next.since ? `, sent ${day(next.since)}` : '')
          + (next.opened ? '. The customer has opened it' : '')
          + (next.valid_until ? `. Valid until ${day(next.valid_until)}.` : '.'),
        action: 'Open the quote', to: `/admin/quotes/${next.quote_id}`,
      };
    case 'draft_agreement':
      return { text: `The customer accepted ${n}. Next: the agreement.`, action: 'Draft the agreement', to: `/admin/quotes/${next.quote_id}?draft=agreement` };
    case 'send_agreement':
      return { text: `Next: read agreement ${n} through and send it for signature.`, action: 'Open the agreement', to: `/admin/contracts/${next.contract_id}` };
    case 'await_signature':
      return {
        text: `Waiting for the customer's signature on ${n}${next.since ? `, sent ${day(next.since)}` : ''}.`,
        action: 'Open the agreement', to: `/admin/contracts/${next.contract_id}`,
      };
    case 'deliver':
      return {
        text: `Agreement ${n} is signed. Next: deliver. ${next.waiting === 1 ? 'One service is' : `${next.waiting} services are`} waiting to be marked as delivered.`,
      };
    case 'invoicing':
      return {
        text: `Delivered. Agreement ${n} is invoiced by itself${next.next_invoice ? `; the next invoice is due ${day(next.next_invoice)}` : ''}.`,
        action: 'Open the agreement', to: `/admin/contracts/${next.contract_id}`,
      };
    default:
      if (next.because === 'signed') return { text: `Agreement ${n} is signed.`, action: 'Open the agreement', to: `/admin/contracts/${next.contract_id}` };
      if (next.because === 'accepted') return { text: `The customer accepted ${n}.`, action: 'Open the quote', to: `/admin/quotes/${next.quote_id}` };
      if (next.because === 'invoiced') return { text: `The customer accepted ${n}, and it is invoiced.`, action: 'Open the quote', to: `/admin/quotes/${next.quote_id}` };
      return null;
  }
}

/**
 * The deal's chain, in the middle of the deal: its quotes, the agreement built
 * on them, the services it started, the invoices — and the step that is next.
 *
 * FINDING 2026-12-17: the page listed quotes and nothing after them, and what
 * to do next was the seller's to remember. "Create Quote" opened a dialog that
 * asked for one optional date; it makes the draft and opens it now.
 *
 * FINDING 2026-12-17: the agreement could only be reached through a quote. A
 * business whose customer signs an order had to quote first. A deal with lines
 * offers both: the quote, or the agreement drafted from the deal's own lines.
 */
export function DealTrailCard({ dealId, leadId, canEdit, agreementStart }: Props) {
  const navigate = useNavigate();
  const { data: quotes = [], isLoading } = useQuotesByDeal(dealId);
  const { data: trail, isLoading: trailLoading } = useDealTrail(dealId);
  const createQuote = useCreateQuote();
  const [delivering, setDelivering] = useState<{ id: string; name: string | null } | null>(null);
  const [drafting, setDrafting] = useState(false);
  const contractsOn = useIsModuleEnabled('contracts');
  const { formatCurrency, formatDate } = usePlatformFormat();
  const money = (cents: number, currency: string) => formatCurrency(cents, currency, { minimumFractionDigits: 0 });

  const create = () => {
    if (!leadId) return;
    createQuote.mutate({ lead_id: leadId, deal_id: dealId }, { onSuccess: (q) => navigate(`/admin/quotes/${q.id}`) });
  };
  // Straight from the deal: only when the deal says what is sold (the
  // agreement's prices, fee and services are its lines) and nothing was quoted
  // and turned down — after a "no" the next offer is the seller's to shape.
  const direct = canEdit && contractsOn && !!agreementStart
    && trail?.next.step === 'create_quote' && trail.next.has_lines === true && !trail.next.after;
  const step = trail?.found ? nextStep(trail.next, (d) => formatDate(d), direct) : null;
  const canCreate = canEdit && !!leadId && !createQuote.isPending;

  return (
    <Card>
      <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-3">
        <CardTitle className="text-sm flex items-center gap-2">
          <FileText className="h-4 w-4" />
          From quote to invoice
        </CardTitle>
        {/* One button per step (2026-12-17): when the next step IS the quote, its button is in the
            step, and this one said the same thing twice. Once an agreement exists the deal is past
            quoting, and "Create Quote" beside a signed agreement invited a second offer by mistake.
            In between (a quote is out or was turned down) another quote is a real choice. */}
        {canEdit && !trailLoading && !step?.create && (trail?.agreements?.length ?? 0) === 0 && (
          <Button
            size="sm"
            variant="outline"
            onClick={create}
            disabled={!canCreate}
            title={!leadId ? 'Link a contact to this deal first' : 'Make another draft quote from this deal and open it'}
            data-testid="deal-another-quote"
          >
            <Plus className="h-4 w-4 mr-1" />
            {quotes.length > 0 ? 'Another quote' : 'Create Quote'}
          </Button>
        )}
      </CardHeader>
      <CardContent className="space-y-4">
        {step && (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-md border border-border bg-muted/40 p-3 text-sm" data-testid="deal-next-step">
            <p>{step.text}</p>
            {step.create
              ? canEdit && (
                <div className="flex flex-wrap items-center gap-2">
                  {direct && (
                    <Button size="sm" variant="outline" onClick={() => setDrafting(true)} title="Draft the agreement from this deal's lines, without a quote first">
                      Draft agreement
                    </Button>
                  )}
                  <Button size="sm" onClick={create} disabled={!canCreate}>{step.action}<ArrowRight className="ml-1 h-4 w-4" /></Button>
                </div>
              )
              : step.to && (
                <Button size="sm" asChild>
                  <Link to={step.to}>{step.action}<ArrowRight className="ml-1 h-4 w-4" /></Link>
                </Button>
              )}
          </div>
        )}

        <section className="space-y-2" aria-label="Quotes">
          <h3 className="text-xs font-medium uppercase tracking-wide text-muted-foreground">Quotes</h3>
          {isLoading ? (
            <p className="text-sm text-muted-foreground">Loading…</p>
          ) : quotes.length === 0 ? (
            <p className="text-sm text-muted-foreground">
              {(trail?.agreements?.length ?? 0) > 0 ? 'No quote: the agreement was drafted straight from the deal.'
                : leadId ? 'No quote yet. A quote starts as the deal: its lines, prices and term.' : 'Link a contact to this deal to quote it.'}
            </p>
          ) : (
            quotes.map((q) => {
              // What the figure is: a service is its price per month and its
              // term, not one period's total with VAT on it.
              const r = computeRecurringRollup(q.line_items ?? [], q.default_term_months ?? null);
              const amount = r.hasRecurring
                ? `${money(r.mrrCents, q.currency)} / month${q.default_term_months ? ` · ${q.default_term_months} months` : ''}`
                : money(q.total_cents || 0, q.currency);
              return (
                <Link
                  key={q.id}
                  to={`/admin/quotes/${q.id}`}
                  className="flex items-center justify-between rounded-md border p-3 text-sm hover:bg-muted/40 transition-colors"
                >
                  <div className="flex items-center gap-3">
                    <span className="font-mono">{q.quote_number}</span>
                    <Badge variant={QUOTE_VARIANT[q.status] ?? 'outline'} className="capitalize">{words(q.status)}</Badge>
                    {q.valid_until && OPEN_QUOTE.includes(q.status) && (
                      <span className="text-xs text-muted-foreground">valid until {formatDate(q.valid_until)}</span>
                    )}
                  </div>
                  <span className="font-medium" title={r.hasRecurring ? 'Excl. VAT' : 'Total incl. VAT'}>{amount}</span>
                </Link>
              );
            })
          )}
        </section>

        {(trail?.agreements?.length ?? 0) > 0 && (
          <section className="space-y-2" aria-label="Agreement">
            <h3 className="text-xs font-medium uppercase tracking-wide text-muted-foreground">Agreement</h3>
            {trail!.agreements.map((c) => (
              <Link key={c.id} to={`/admin/contracts/${c.id}`}
                className="flex items-center justify-between rounded-md border p-3 text-sm hover:bg-muted/40 transition-colors">
                <div className="flex items-center gap-3">
                  <span className="font-mono">{c.number}</span>
                  <Badge variant={c.status === 'active' ? 'default' : c.status === 'draft' ? 'outline' : 'secondary'} className="capitalize">
                    {c.status === 'active' ? 'Signed' : words(c.status)}
                  </Badge>
                </div>
                <span className="text-muted-foreground">{c.signed_at ? `signed ${formatDate(c.signed_at)}` : c.sent_at ? `sent ${formatDate(c.sent_at)}` : c.title}</span>
              </Link>
            ))}
          </section>
        )}

        {(trail?.services?.length ?? 0) > 0 && (
          <section className="space-y-2" aria-label="Services">
            <h3 className="text-xs font-medium uppercase tracking-wide text-muted-foreground">Services</h3>
            {trail!.services.map((s) => (
              <div key={s.id} className="flex items-center justify-between gap-3 rounded-md border p-3 text-sm">
                <div className="flex items-center gap-3 min-w-0">
                  <Link to="/admin/subscriptions" className="truncate hover:underline">{s.name ?? 'Service'}</Link>
                  <Badge variant={s.status === 'active' ? 'default' : 'secondary'}>{SERVICE_STATUS[s.status] ?? words(s.status)}</Badge>
                </div>
                <div className="flex items-center gap-3 shrink-0">
                  <span className="font-medium">{money(s.unit_amount_cents, s.currency)}{s.interval ? ` / ${s.interval}` : ''}</span>
                  {/* The step is taken where the seller reads that it is next — not in a list of every service. */}
                  {canEdit && s.status === 'provisioning' && (
                    <Button size="sm" variant="outline" onClick={() => setDelivering({ id: s.id, name: s.name })}>
                      Mark as delivered
                    </Button>
                  )}
                </div>
              </div>
            ))}
            {delivering && (
              <DeliverServiceDialog
                service={{ id: delivering.id, product_name: delivering.name }}
                open
                onOpenChange={(o) => { if (!o) setDelivering(null); }}
              />
            )}
          </section>
        )}

        {(trail?.invoices?.length ?? 0) > 0 && (
          <section className="space-y-2" aria-label="Invoices">
            <h3 className="text-xs font-medium uppercase tracking-wide text-muted-foreground">Invoices</h3>
            {trail!.invoices.map((i) => (
              <Link key={i.id} to={`/admin/invoices/${i.id}`}
                className="flex items-center justify-between rounded-md border p-3 text-sm hover:bg-muted/40 transition-colors">
                <div className="flex items-center gap-3">
                  <span className="font-mono">{i.number}</span>
                  <Badge variant={i.status === 'paid' ? 'default' : i.status === 'overdue' ? 'destructive' : 'secondary'} className="capitalize">{words(i.status)}</Badge>
                  {i.due_date && !i.paid_at && <span className="text-xs text-muted-foreground">due {formatDate(i.due_date)}</span>}
                </div>
                <span className="font-medium">{money(i.total_cents, i.currency)}</span>
              </Link>
            ))}
          </section>
        )}
      </CardContent>
      {drafting && (
        <NewContractDialog
          open
          onOpenChange={(o) => { if (!o) setDrafting(false); }}
          prefill={{ ...agreementStart, deal_id: dealId }}
        />
      )}
    </Card>
  );
}
