/**
 * An English agreement on a Swedish site had Swedish buttons, and one sentence
 * was Swedish for everyone (optic's order, 2026-12-15).
 */
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { HelmetProvider } from 'react-helmet-async';
import { MemoryRouter, Route, Routes } from 'react-router-dom';

const contract = vi.hoisted(() => ({ value: {} as Record<string, unknown> }));
vi.mock('@/hooks/useContractWorkflow', () => ({
  usePublicContract: () => ({ data: contract.value, isLoading: false, refetch: vi.fn() }),
  useSignContract: () => ({ mutateAsync: vi.fn(), isPending: false }),
  markContractViewed: () => Promise.resolve(),
}));
vi.mock('@/hooks/useCustomerFormat', () => ({ useCustomerFormat: () => ({ formatDateTime: () => '2026-12-15' }) }));
vi.mock('@/hooks/useBusinessName', () => ({ useBusinessName: () => 'Säljaren AB' }));
vi.mock('@/integrations/supabase/client', () => {
  const rows = [{ key: 'site_languages', value: { default: 'sv' } }];
  return { supabase: { from: () => ({ select: () => ({
    eq: () => ({ maybeSingle: () => Promise.resolve({ data: null, error: null }) }),
    in: () => Promise.resolve({ data: rows, error: null }),
  }) }) } };
});

import { UiTextProvider } from '@/lib/ui-text';
import PublicContractPage from '@/pages/PublicContractPage';

const show = (language: string | null) => {
  contract.value = {
    id: 'c', title: 'Order', counterparty_name: 'Kunden AB', status: 'pending_signature', version: 1,
    body_markdown: 'Text', signed_at: null, language,
    appendices: [{ id: 'a', label: 'Bilaga 1', title: null, kind: 'document', body_markdown: 'B', file_name: null, file_url: null }],
  };
  render(
    <HelmetProvider><QueryClientProvider client={new QueryClient()}><UiTextProvider>
      <MemoryRouter initialEntries={['/contract/x']}><Routes><Route path="/contract/:token" element={<PublicContractPage />} /></Routes></MemoryRouter>
    </UiTextProvider></QueryClientProvider></HelmetProvider>,
  );
};

describe('the signing page on a Swedish site', () => {
  beforeEach(() => { document.body.innerHTML = ''; });

  it('is English around an English agreement', async () => {
    show('en');
    expect(await screen.findByRole('button', { name: /Accept & Sign/ })).toBeTruthy();
    expect(screen.getByText(/covered by your signature/)).toBeTruthy();
    expect(screen.getByText('awaiting signature')).toBeTruthy();
    expect(screen.queryByText(/Godkänn|ingår i avtalet/)).toBeNull();
  });
  it.each(['sv', null])('is Swedish around a Swedish one, or one that does not say (%s)', async (language) => {
    show(language);
    expect(await screen.findByRole('button', { name: /Godkänn och signera/ })).toBeTruthy();
    expect(screen.getByText(/omfattas av din signatur/)).toBeTruthy();
    expect(screen.getByText('väntar på signatur')).toBeTruthy();
  });
});
