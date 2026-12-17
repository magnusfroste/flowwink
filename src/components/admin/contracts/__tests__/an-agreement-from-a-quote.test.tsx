import { useState } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router-dom';

vi.mock('@/integrations/supabase/client', () => {
  const c: Record<string, unknown> = { then: (r: (v: unknown) => unknown) => Promise.resolve({ data: [], error: null }).then(r) };
  for (const k of ['select', 'eq', 'order', 'single', 'maybeSingle']) c[k] = () => c;
  return { supabase: { from: () => c, auth: { getSession: async () => ({ data: { session: null } }), onAuthStateChange: () => ({ data: { subscription: { unsubscribe() {} } } }) } } };
});

import { NewContractDialog } from '../NewContractDialog';

afterEach(cleanup);

/** The quote page builds the prefill in its render: a new object each time. */
function Page() {
  const [n, setN] = useState(0);
  return (
    <>
      <button onClick={() => setN(n + 1)}>refetch</button>
      <NewContractDialog open onOpenChange={() => {}} prefill={{ counterparty_name: 'Acme', title: 'Avtal — QUO-0017', quote_id: 'q1', currency: 'EUR' }} />
    </>
  );
}

// FINDING 2026-12-15: the staff path drafted an agreement from a quote by hand.
describe('an agreement drafted from a quote', () => {
  const open = () => render(<MemoryRouter><QueryClientProvider client={new QueryClient()}><Page /></QueryClientProvider></MemoryRouter>);

  it('keeps what the person has written when the page behind draws again', () => {
    open();
    fireEvent.change(screen.getByDisplayValue('Avtal — QUO-0017'), { target: { value: 'Order 7' } });
    fireEvent.click(screen.getByText('refetch'));
    expect(screen.queryByDisplayValue('Order 7')).not.toBeNull();
  });

  it('asks for a template: the database refuses an agreement without a text', () => {
    open();
    expect((screen.getByRole('button', { name: /draft from template/i }) as HTMLButtonElement).disabled).toBe(true);
    expect(screen.queryByText(/blank contract/i)).toBeNull();
    expect(screen.queryByText('Value (EUR)')).not.toBeNull();
  });

  // FINDING 2026-12-17: an agreement could only take its prices from a quote.
  it('drafted straight from a deal, it says where the prices come from — and says nothing of it from a quote', () => {
    open();
    expect(screen.queryByTestId('contract-from-deal')).toBeNull();
    cleanup();
    render(<MemoryRouter><QueryClientProvider client={new QueryClient()}>
      <NewContractDialog open onOpenChange={() => {}} prefill={{ counterparty_name: 'Acme', deal_id: 'd1', company_id: 'co1', currency: 'SEK', term_months: 24 }} />
    </QueryClientProvider></MemoryRouter>);
    expect(screen.getByTestId('contract-from-deal').textContent).toContain("come from the deal's lines");
    // The deal's term is shown as dates, as a quote's is.
    expect((screen.getByLabelText('End Date') as HTMLInputElement).value).not.toBe('');
  });

  // FINDING 2026-12-16: the draft dialog showed Type, Status, Renewal, Notice
  // days and Notes. The draft took none of them: the template decides them.
  it('asks only for what the draft takes', () => {
    open();
    for (const label of ['Type', 'Status', 'Renewal', 'Notice Days', 'Notes']) {
      expect(screen.queryByText(label), label).toBeNull();
    }
    for (const label of ['Template', 'Counterparty', 'Email', 'Title', 'Start Date', 'End Date']) {
      expect(screen.queryByText(label), label).not.toBeNull();
    }
  });
});
