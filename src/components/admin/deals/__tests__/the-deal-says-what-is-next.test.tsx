import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, cleanup } from '@testing-library/react';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import type { DealTrail } from '@/hooks/useDealTrail';

/**
 * The deal says what is next (2026-12-17): the chain is drawn from one read,
 * and Create Quote makes the draft and opens it.
 */
const state = vi.hoisted(() => ({
  trail: null as unknown,
  quotes: [] as unknown[],
  mutate: null as unknown as ReturnType<typeof import('vitest')['vi']['fn']>,
  contractsOn: true,
}));

vi.mock('@/hooks/useDealTrail', () => ({ useDealTrail: () => ({ data: state.trail }) }));
vi.mock('@/hooks/useQuotesByDeal', () => ({ useQuotesByDeal: () => ({ data: state.quotes, isLoading: false }) }));
vi.mock('@/hooks/useQuotes', () => ({ useCreateQuote: () => ({ mutate: state.mutate, isPending: false }) }));
vi.mock('@/hooks/usePlatformFormat', () => ({
  usePlatformFormat: () => ({
    formatCurrency: (cents: number) => `${cents / 100} kr`,
    formatDate: (d: string) => d.slice(0, 10),
  }),
}));

vi.mock('@/components/admin/subscriptions/DeliverServiceDialog', () => ({
  DeliverServiceDialog: ({ service }: { service: { id: string; product_name: string | null } }) =>
    <div data-testid="deliver-dialog">{service.id}: {service.product_name}</div>,
}));

vi.mock('@/hooks/useModules', () => ({ useIsModuleEnabled: (id: string) => (id === 'contracts' ? state.contractsOn : true) }));
vi.mock('@/components/admin/contracts/NewContractDialog', () => ({
  NewContractDialog: ({ prefill }: { prefill?: Record<string, unknown> }) => <div data-testid="agreement-dialog">{JSON.stringify(prefill)}</div>,
}));

import { DealTrailCard, type DealAgreementStart } from '../DealTrailCard';

const trail = (next: DealTrail['next'], rest: Partial<DealTrail> = {}): DealTrail =>
  ({ found: true, next, agreements: [], services: [], invoices: [], ...rest });

function Where() {
  const l = useLocation();
  return <p data-testid="where">{l.pathname + l.search}</p>;
}
const draw = (canEdit = true, leadId: string | null = 'lead-1') => render(
  <MemoryRouter initialEntries={['/admin/deals/deal-1']}>
    <Routes>
      <Route path="/admin/deals/:id" element={<DealTrailCard dealId="deal-1" leadId={leadId} canEdit={canEdit} />} />
      <Route path="*" element={<Where />} />
    </Routes>
  </MemoryRouter>,
);

beforeEach(() => {
  state.quotes = [];
  state.mutate = vi.fn();
  state.contractsOn = true;
});

// FINDING 2026-12-17: the agreement could only be reached through a quote.
describe('an agreement straight from the deal', () => {
  const start: DealAgreementStart = { counterparty_name: 'Kund AB', counterparty_email: 'kim@kund.test', company_id: 'co-1', currency: 'SEK', term_months: 24, value_cents: 6_500_000 };
  const drawWith = (canEdit = true) => render(
    <MemoryRouter initialEntries={['/admin/deals/deal-1']}>
      <Routes>
        <Route path="/admin/deals/:id" element={<DealTrailCard dealId="deal-1" leadId="lead-1" canEdit={canEdit} agreementStart={start} />} />
      </Routes>
    </MemoryRouter>,
  );

  it('a deal with lines offers both: the quote, and the agreement drafted from the deal', () => {
    state.trail = trail({ step: 'create_quote', has_lines: true });
    drawWith();
    expect(screen.getByTestId('deal-next-step').textContent).toContain('Next: a quote for the customer, or the agreement directly when the order is the offer.');
    expect(screen.getByRole('button', { name: /^Create quote/ })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Draft agreement' }));
    expect(JSON.parse(screen.getByTestId('agreement-dialog').textContent ?? '{}')).toEqual({ ...start, deal_id: 'deal-1' });
  });

  it('a deal that does not say what is sold offers the quote only', () => {
    state.trail = trail({ step: 'create_quote', has_lines: false });
    drawWith();
    expect(screen.getByTestId('deal-next-step').textContent).toContain('Next: a quote for the customer.');
    expect(screen.queryByRole('button', { name: 'Draft agreement' })).toBeNull();
  });

  it('not after a quote the customer declined, not with Contracts off, not for a reader', () => {
    state.trail = trail({ step: 'create_quote', has_lines: true, after: 'rejected' });
    drawWith();
    expect(screen.queryByRole('button', { name: 'Draft agreement' })).toBeNull();
    cleanup();
    state.trail = trail({ step: 'create_quote', has_lines: true });
    state.contractsOn = false;
    drawWith();
    expect(screen.queryByRole('button', { name: 'Draft agreement' })).toBeNull();
    cleanup();
    state.contractsOn = true;
    drawWith(false);
    expect(screen.queryByRole('button')).toBeNull();
  });

  it('the page that does not say who the agreement is with offers none', () => {
    state.trail = trail({ step: 'create_quote', has_lines: true });
    draw();
    expect(screen.queryByRole('button', { name: 'Draft agreement' })).toBeNull();
  });

  it('with an agreement and no quote, the quotes list says why it is empty', () => {
    state.trail = trail({ step: 'await_signature', contract_id: 'c1', number: 'AGR-0007', since: '2026-12-17T08:00:00Z' },
      { agreements: [{ id: 'c1', number: 'AGR-0007', title: 'Order', status: 'pending_signature', signed_at: null, sent_at: '2026-12-17T08:00:00Z' }] });
    drawWith();
    expect(screen.getByLabelText('Quotes').textContent).toContain('No quote: the agreement was drafted straight from the deal.');
  });
});

describe('the next step', () => {
  it('no quote: a quote is next, and the button makes the draft and opens it', () => {
    state.trail = trail({ step: 'create_quote' });
    state.mutate = vi.fn((_input, opts: { onSuccess: (q: { id: string }) => void }) => opts.onSuccess({ id: 'quote-9' }));
    draw();
    expect(screen.getByTestId('deal-next-step').textContent).toContain('Next: a quote for the customer.');
    fireEvent.click(screen.getByRole('button', { name: /^Create quote/ }));
    expect(state.mutate.mock.calls[0][0]).toEqual({ lead_id: 'lead-1', deal_id: 'deal-1' });
    expect(screen.getByTestId('where').textContent).toBe('/admin/quotes/quote-9');
  });

  it('a declined quote is said, and a reader is offered no button', () => {
    state.trail = trail({ step: 'create_quote', after: 'rejected' });
    draw(false);
    expect(screen.getByTestId('deal-next-step').textContent).toContain('The customer declined the last quote.');
    expect(screen.queryByRole('button')).toBeNull();
  });

  it('a sent quote: waiting, since when, opened, valid until', () => {
    state.trail = trail({ step: 'await_answer', quote_id: 'q1', number: 'QUO-0001', since: '2026-12-10T08:00:00Z', valid_until: '2027-01-09', opened: true });
    draw();
    expect(screen.getByTestId('deal-next-step').textContent).toContain(
      "Waiting for the customer's answer to QUO-0001, sent 2026-12-10. The customer has opened it. Valid until 2027-01-09.");
  });

  it('an accepted quote leads to the agreement dialog on the quote', () => {
    state.trail = trail({ step: 'draft_agreement', quote_id: 'q1', number: 'QUO-0001' });
    draw();
    expect(screen.getByTestId('deal-next-step').textContent).toContain('The customer accepted QUO-0001. Next: the agreement.');
    fireEvent.click(screen.getByRole('link', { name: /Draft the agreement/ }));
    expect(screen.getByTestId('where').textContent).toBe('/admin/quotes/q1?draft=agreement');
  });

  it('a signed agreement: how many services wait to be delivered', () => {
    state.trail = trail({ step: 'deliver', contract_id: 'c1', number: 'AGR-0001', waiting: 1 });
    draw();
    expect(screen.getByTestId('deal-next-step').textContent).toContain('Agreement AGR-0001 is signed. Next: deliver. One service is waiting to be marked as delivered.');
  });

  it('a lost deal has no next step', () => {
    state.trail = trail({ step: 'none', because: 'lost' });
    draw();
    expect(screen.queryByTestId('deal-next-step')).toBeNull();
  });
});

describe('the chain', () => {
  it('a service quote is shown by the month and its term; the agreement, the services and the invoices follow', () => {
    state.quotes = [{
      id: 'q1', quote_number: 'QUO-0001', status: 'accepted', currency: 'SEK', total_cents: 2_062_500, valid_until: '2027-01-09', default_term_months: 36,
      line_items: [{ description: 'Internet', qty: 1, unit_price_cents: 1_650_000, recurrence: 'month' }],
    }];
    state.trail = trail({ step: 'invoicing', contract_id: 'c1', number: 'AGR-0001', next_invoice: '2027-02-01' }, {
      agreements: [{ id: 'c1', number: 'AGR-0001', title: 'Order', status: 'active', signed_at: '2026-12-17T09:00:00Z', sent_at: '2026-12-16T09:00:00Z' }],
      services: [{ id: 's1', name: 'Internet – Open', status: 'provisioning', unit_amount_cents: 1_250_000, interval: 'month', currency: 'SEK' }],
      invoices: [{ id: 'i1', number: 'CTR-2026-00001', status: 'sent', total_cents: 500_000, currency: 'SEK', due_date: '2027-01-16', paid_at: null }],
    });
    draw();
    expect(screen.getByRole('region', { name: 'Quotes' }).textContent).toContain('16500 kr / month · 36 months');
    expect(screen.getByRole('region', { name: 'Quotes' }).textContent).not.toContain('20625');
    expect(screen.getByRole('region', { name: 'Agreement' }).textContent).toContain('AGR-0001Signedsigned 2026-12-17');
    expect(screen.getByRole('region', { name: 'Services' }).textContent).toContain('Internet – OpenWaiting for delivery12500 kr / month');
    expect(screen.getByRole('region', { name: 'Invoices' }).textContent).toContain('CTR-2026-00001sentdue 2027-01-165000 kr');
    expect(screen.getByTestId('deal-next-step').textContent).toContain('Delivered. Agreement AGR-0001 is invoiced by itself; the next invoice is due 2027-02-01.');
  });

  it('a service that waits is delivered from the deal; a delivered one, or a reader, gets no button', () => {
    const services = [
      { id: 's1', name: 'Internet – Open', status: 'provisioning', unit_amount_cents: 1_250_000, interval: 'month', currency: 'SEK' },
      { id: 's2', name: 'Colocation', status: 'active', unit_amount_cents: 400_000, interval: 'month', currency: 'SEK' },
    ];
    state.trail = trail({ step: 'deliver', contract_id: 'c1', number: 'AGR-0001', waiting: 1 }, { services });
    const first = draw();
    const buttons = screen.getAllByRole('button', { name: 'Mark as delivered' });
    expect(buttons).toHaveLength(1);
    expect(screen.queryByTestId('deliver-dialog')).toBeNull();
    fireEvent.click(buttons[0]);
    expect(screen.getByTestId('deliver-dialog').textContent).toBe('s1: Internet – Open');
    first.unmount();
    draw(false);
    expect(screen.queryByRole('button', { name: 'Mark as delivered' })).toBeNull();
    expect(screen.getByRole('region', { name: 'Services' }).textContent).toContain('Waiting for delivery');
  });

  it('a deal with no contact cannot be quoted, and says why', () => {
    state.trail = trail({ step: 'create_quote' });
    draw(true, null);
    expect(screen.getByRole('region', { name: 'Quotes' }).textContent).toContain('Link a contact to this deal to quote it.');
    for (const b of screen.getAllByRole('button')) expect((b as HTMLButtonElement).disabled).toBe(true);
  });
});
