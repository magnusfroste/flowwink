/**
 * What a deal sells and what that adds up to (2026-12-16): the lines with
 * their period, the contract term, the calculation — and where the figures
 * come from. An estimate is the seller's own and is changed here; once a quote
 * is out with the customer the deal is that quote, and is changed there; a
 * deal won on a signed agreement or an accepted order says Signed.
 */
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Pencil } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { DealDialog } from '@/components/admin/deals/DealDialog';
import { usePlatformFormat } from '@/hooks/usePlatformFormat';
import type { Deal } from '@/hooks/useDeals';
import { dealCalculation, dealValue, effectiveCents, type DealLine } from '@/lib/recurring-value';

const PERIOD: Record<string, string> = { month: ' / month', year: ' / year' };

const SOURCE: Record<string, { label: string; hint: string }> = {
  estimate: { label: 'Estimate', hint: 'The seller\'s own figures. A sent quote, or an agreement sent for signature, replaces them.' },
  quoted: { label: 'Quoted', hint: 'What the customer was sent.' },
  signed: { label: 'Signed', hint: 'What the customer signed.' },
};

export function DealValueCard({ deal, canEdit = true }: { deal: Deal; canEdit?: boolean }) {
  const { formatCurrency } = usePlatformFormat();
  const [editing, setEditing] = useState(false);
  const money = (cents: number) => formatCurrency(cents, deal.currency, { minimumFractionDigits: 0 });
  const lines: DealLine[] = deal.line_items ?? [];
  const value = dealValue(deal, 'tcv');
  const calculation = dealCalculation(value, money);
  const source = SOURCE[deal.value_source ?? 'estimate'] ?? SOURCE.estimate;
  // Quoted or signed: the figures are a document's, and are read and changed there.
  const followsQuote = deal.value_source === 'quoted' || deal.value_source === 'signed';

  return (
    <section aria-label="What is being sold" data-testid="deal-value">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <h2 className="text-sm font-semibold">What is being sold</h2>
          <Badge variant={followsQuote ? 'default' : 'outline'} title={source.hint} data-testid="deal-value-source">
            {source.label}
          </Badge>
          {followsQuote && deal.value_quote_id && (
            <Link to={`/admin/quotes/${deal.value_quote_id}`} className="text-xs text-primary hover:underline">Open the quote</Link>
          )}
        </div>
        {canEdit && (
          <Button variant="outline" size="sm" onClick={() => setEditing(true)} data-testid="deal-edit">
            <Pencil className="mr-1.5 h-3.5 w-3.5" /> Edit
          </Button>
        )}
      </div>

      {lines.length === 0 ? (
        <p className="text-sm text-muted-foreground">
          {value.orderValueCents > 0
            ? <>An estimated order value of <span className="font-medium text-foreground tabular-nums">{money(value.orderValueCents)}</span>, excl. VAT. No lines yet: add what is being sold to count it per month and over the term.</>
            : 'Nothing priced yet. Add what is being sold, or an estimated value.'}
        </p>
      ) : (
        <>
          <ul className="divide-y rounded-md border text-sm">
            {lines.map((line, i) => (
              <li key={`${line.description}-${i}`} className="flex items-baseline justify-between gap-4 px-3 py-2" data-testid="deal-value-line">
                <span className="min-w-0">
                  <span className="block truncate font-medium">{line.description || 'Line'}</span>
                  <span className="text-xs text-muted-foreground tabular-nums">
                    {line.qty} × {money(line.unit_price_cents)}{PERIOD[line.recurrence ?? ''] ?? ''}
                    {line.discount_pct ? ` · ${line.discount_pct}% discount` : ''}
                  </span>
                </span>
                <span className="shrink-0 tabular-nums">
                  {money(effectiveCents(line))}
                  <span className="text-xs text-muted-foreground">{PERIOD[line.recurrence ?? ''] ?? ' once'}</span>
                </span>
              </li>
            ))}
          </ul>
          <div className="mt-3 text-sm" data-testid="deal-value-calculation">
            {value.hasRecurring && (
              <p className="text-muted-foreground">
                Contract term: {value.termMonths ? `${value.termMonths} months` : 'not stated'}
              </p>
            )}
            {calculation.map((row, i) => (
              <p key={row} className={i === calculation.length - 1 ? 'font-medium' : 'text-muted-foreground'}>{row}</p>
            ))}
            <p className="mt-1 text-xs text-muted-foreground">Excl. VAT.</p>
          </div>
        </>
      )}

      <DealDialog open={editing} onOpenChange={setEditing} deal={deal} />
    </section>
  );
}
