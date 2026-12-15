/**
 * The variant a quote line sells: which one, what it is called, what it adds to
 * its product's price. Read once, with its product and its attribute values.
 */

interface VariantRow {
  id: string;
  product_id: string;
  sku: string | null;
  price_delta_cents: number | null;
  products: { id: string; name: string; price_cents: number | null } | null;
  product_variant_values: Array<{
    product_attribute_values: { value: string; product_attributes: { name: string; sort_order: number } | null } | null;
  }> | null;
}

export interface VariantLine {
  id: string;
  label: string;
  priceDeltaCents: number;
  product: { id: string; name: string; price_cents: number | null };
}

/** "Red / M": the values in their attributes' order, else the SKU. */
export function variantLabel(row: Pick<VariantRow, 'sku' | 'product_variant_values'>): string {
  const named = (row.product_variant_values ?? []).flatMap((v) => {
    const value = v.product_attribute_values;
    return value?.product_attributes ? [{ value: value.value, ...value.product_attributes }] : [];
  });
  return named.sort((a, b) => a.sort_order - b.sort_order || a.name.localeCompare(b.name)).map((v) => v.value).join(' / ')
    || row.sku || '';
}

interface Reader {
  from(table: string): {
    select(columns: string): { eq(column: string, value: string): { maybeSingle(): PromiseLike<{ data: unknown; error: { message: string } | null }> } };
  };
}

/** Throws with what to do next: a line is never written with a variant that is not its product's. */
export async function readVariantLine(
  supabase: unknown, where: string, variantId: string, product: { id: string; name: string } | null,
): Promise<VariantLine> {
  const { data, error } = await (supabase as Reader).from('product_variants')
    .select('id, product_id, sku, price_delta_cents, products ( id, name, price_cents ), product_variant_values ( product_attribute_values ( value, product_attributes ( name, sort_order ) ) )')
    .eq('id', variantId).maybeSingle();
  if (error) throw new Error(`${where}: could not read variant ${variantId}: ${error.message}`);
  const row = data as VariantRow | null;
  if (!row?.products) throw new Error(`${where}: variant ${variantId} not found. Use manage_variant {action:'list', product_id} to find the id.`);
  if (product && product.id !== row.product_id) {
    throw new Error(`${where}: variant ${variantId} is not a variant of '${product.name}' but of '${row.products.name}'. Use manage_variant {action:'list', product_id} to find its own.`);
  }
  return { id: row.id, label: variantLabel(row), priceDeltaCents: Number(row.price_delta_cents ?? 0), product: row.products };
}
