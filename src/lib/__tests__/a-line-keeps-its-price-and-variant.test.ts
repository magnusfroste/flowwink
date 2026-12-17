import { beforeEach, describe, expect, it, vi } from 'vitest';

const rpc = vi.fn();
vi.mock('@/integrations/supabase/client', () => ({ supabase: { rpc: (...a: unknown[]) => rpc(...a) } }));

import { applyPricelistToLineItems } from '../pricelist-resolver';
import { mapQuoteItemRow } from '../quote-lines';
import { variantLabel } from '../../../supabase/functions/_shared/quotes/variant-line';

/**
 * FINDING 2026-12-15 (optic): a price typed on a product's line went back to the
 * product's own at Save — 0 kr for a service that is priced in the quote.
 */
describe('a line keeps its price', () => {
  const line = { description: 'Internet', qty: 1, unit_price_cents: 1_250_000, product_id: 'p1' };
  beforeEach(() => rpc.mockReset());

  it('when no price list speaks, whatever the product costs', async () => {
    rpc.mockResolvedValue({ data: [{ price_cents: 0, pricelist_id: null, source: 'product_base' }], error: null });
    expect((await applyPricelistToLineItems([line], {}))[0].unit_price_cents).toBe(1_250_000);
  });

  it('when a person typed it, also against a price list', async () => {
    const [out] = await applyPricelistToLineItems([{ ...line, unit_price_locked: true }], {});
    expect(out.unit_price_cents).toBe(1_250_000);
    expect(rpc).not.toHaveBeenCalled();
  });

  it('a price list still sets the rest, and the variant costs what it adds', async () => {
    rpc.mockResolvedValue({ data: [{ price_cents: 900_000, pricelist_id: 'l1', source: 'pricelist' }], error: null });
    const [out] = await applyPricelistToLineItems([{ ...line, variant_id: 'v1', variant_price_delta_cents: 50_000 }], {});
    expect(out).toMatchObject({ unit_price_cents: 950_000, pricelist_id: 'l1', price_source: 'pricelist', variant_id: 'v1' });
  });

  it('a line without a price takes the product\'s', async () => {
    rpc.mockResolvedValue({ data: [{ price_cents: 5_000, source: 'product_base' }], error: null });
    expect((await applyPricelistToLineItems([{ ...line, unit_price_cents: undefined as unknown as number }], {}))[0].unit_price_cents).toBe(5_000);
  });
});

describe('a line keeps its variant and its cadence', () => {
  it('read from the table, the product says the cadence', () => {
    expect(mapQuoteItemRow({ description: 'x', quantity: 1, unit_price_cents: 1, product_id: 'p', variant_id: 'v', products: { type: 'recurring', billing_interval: null } }))
      .toMatchObject({ variant_id: 'v', recurrence: 'month' });
    expect(mapQuoteItemRow({ description: 'x', products: { type: 'one_time' } }).recurrence).toBeUndefined();
  });

  it('is called by its values in their attributes\' order, else by its SKU', () => {
    const value = (v: string, name: string, sort_order: number) => ({ product_attribute_values: { value: v, product_attributes: { name, sort_order } } });
    expect(variantLabel({ sku: 'S', product_variant_values: [value('M', 'Size', 2), value('Red', 'Color', 1)] })).toBe('Red / M');
    expect(variantLabel({ sku: 'S', product_variant_values: [] })).toBe('S');
  });
});
