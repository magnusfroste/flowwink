import { useState } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';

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
  const open = () => render(<QueryClientProvider client={new QueryClient()}><Page /></QueryClientProvider>);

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
});
