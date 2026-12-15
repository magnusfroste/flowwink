import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { ReactNode } from 'react';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

/**
 * Optic sells services through quotes and agreements and invoices them. Its
 * Products page said "Payment integration not configured" in red for a Stripe
 * it will never have, although the site was set not to sell (2026-12-15).
 */
let store: { data: Record<string, unknown> | undefined; isLoading: boolean };
const save = vi.fn();
vi.mock('@/hooks/useSiteSettings', () => ({
  useStoreSettings: () => store,
  useUpdateStoreSettings: () => ({ mutate: save, isPending: false }),
}));
vi.mock('@/hooks/useModules', () => ({ useIsModuleEnabled: () => true }));
vi.mock('@/hooks/useIntegrationStatus', () => ({ useIsStripeConfigured: () => false }));
vi.mock('@/components/admin/IntegrationWarning', () => ({ IntegrationWarning: ({ description }: { description: string }) => <p>{description}</p> }));
vi.mock('@/components/admin/AdminLayout', () => ({ AdminLayout: ({ children }: { children: ReactNode }) => <>{children}</> }));
vi.mock('@/hooks/usePlatformFormat', () => ({ usePlatformFormat: () => ({ formatCurrency: (c: number) => String(c) }) }));
vi.mock('@/hooks/useProducts', () => {
  const mutation = () => ({ mutate: vi.fn(), mutateAsync: vi.fn(), isPending: false });
  return { useProducts: () => ({ data: [], isLoading: false }), useUpdateProduct: mutation, useDeleteProduct: mutation, useExportProducts: () => vi.fn(), useImportProducts: mutation };
});
vi.mock('@/components/admin/ProductDialog', () => ({ ProductDialog: () => null }));
vi.mock('@/components/admin/LoadDemoDataButton', () => ({ LoadDemoDataButton: () => null }));

import ProductsPage from '../ProductsPage';
import { StoreSettingsPanel } from '@/components/admin/StoreSettingsPanel';

const open = () => render(<QueryClientProvider client={new QueryClient()}><MemoryRouter><ProductsPage /></MemoryRouter></QueryClientProvider>);
const warning = () => screen.queryByText(/Buying on the website needs Stripe/);

describe('Stripe is asked for only where the website sells', () => {
  beforeEach(() => { store = { data: { storefront: false }, isLoading: false }; save.mockClear(); });

  it('a business that invoices is not warned', () => { open(); expect(warning()).toBeNull(); });

  it('a shop without Stripe is, and is told about the switch', () => {
    store = { data: { storefront: true }, isLoading: false };
    open();
    expect(warning()).toHaveTextContent('switch off Sell on the website under Settings');
  });

  it('nothing flashes while the settings load', () => {
    store = { data: undefined, isLoading: true };
    open();
    expect(warning()).toBeNull();
  });

  it('the switch is in the store settings and keeps the other fields', () => {
    store = { data: { storefront: true, currency: 'SEK', taxRate: 25, taxDisplay: 'hidden', taxLabel: 'VAT', storeName: 'Optik' }, isLoading: false };
    render(<StoreSettingsPanel />);
    fireEvent.click(screen.getByRole('switch', { name: 'Sell on the website' }));
    fireEvent.click(screen.getByRole('button', { name: /save/i }));
    expect(save).toHaveBeenCalledWith(expect.objectContaining({ storefront: false, currency: 'SEK', taxRate: 25, storeName: 'Optik' }));
  });

  it('the checkout refuses on the server too, before it makes an order', () => {
    const checkout = readFileSync(join(__dirname, '../../../../supabase/functions/create-checkout/index.ts'), 'utf8');
    const refusal = checkout.indexOf('STORE_NOT_SELLING');
    expect(refusal).toBeGreaterThan(0);
    expect(refusal).toBeLessThan(checkout.indexOf('.from("orders")'));
  });
});
