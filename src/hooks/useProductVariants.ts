import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { loadProductOverlays } from '@/lib/product-language';
import { attributesInLanguage } from '../../supabase/functions/_shared/i18n/product-language';

/**
 * Public storefront hook for product variants (EPIC-01 tables).
 *
 * Reads go straight through the anon supabase client — product_variants,
 * product_variant_values, product_attribute_values and product_attributes all
 * have public SELECT RLS policies (active variants only), so this is safe for
 * anonymous visitors. No edge function involved.
 */

export interface VariantAttributeValue {
  id: string;
  value: string;
  sortOrder: number;
}

export interface VariantAttribute {
  id: string;
  name: string;
  /** The attribute's source language (its name and values as written). */
  locale?: string | null;
  displayType: string;
  sortOrder: number;
  values: VariantAttributeValue[];
}

export interface PublicVariant {
  id: string;
  sku: string | null;
  priceDeltaCents: number;
  stockQuantity: number | null;
  imageUrl: string | null;
  /** Attribute value ids composing this variant. */
  valueIds: string[];
  /** Human label, e.g. "Red / M" (attribute sort order). */
  label: string;
}

export interface ProductVariantData {
  variants: PublicVariant[];
  attributes: VariantAttribute[];
}

interface RawVariantRow {
  id: string;
  sku: string | null;
  price_delta_cents: number;
  stock_quantity: number | null;
  image_url: string | null;
  product_variant_values: {
    product_attribute_values: {
      id: string;
      value: string;
      sort_order: number;
      product_attributes: {
        id: string;
        name: string;
        locale?: string | null;
        display_type: string;
        sort_order: number;
      } | null;
    } | null;
  }[];
}

/**
 * `language`: the language the labels are shown in (null = as written).
 * Attribute names and values come from the attribute's published overlay in
 * content_translations (entity product_attribute, page-translations.md §10);
 * a variant's label is rebuilt from the translated values. SKU, price delta
 * and stock are facts and never change.
 */
export function useProductVariants(productId: string | undefined, options?: { language?: string | null; defaultLanguage?: string }) {
  const language = options?.language ?? null;
  return useQuery({
    queryKey: ['product-variants', productId, language],
    queryFn: async (): Promise<ProductVariantData> => {
      const { data, error } = await supabase
        .from('product_variants')
        .select(
          `id, sku, price_delta_cents, stock_quantity, image_url,
           product_variant_values (
             product_attribute_values (
               id, value, sort_order,
               product_attributes ( id, name, locale, display_type, sort_order )
             )
           )`
        )
        .eq('product_id', productId!)
        .eq('is_active', true)
        .order('created_at', { ascending: true });

      if (error) throw error;

      const rows = (data ?? []) as unknown as RawVariantRow[];
      const attributeMap = new Map<string, VariantAttribute>();
      const variants: PublicVariant[] = [];

      for (const row of rows) {
        const parts: { attrSort: number; attrName: string; value: string }[] = [];
        const valueIds: string[] = [];

        for (const vv of row.product_variant_values ?? []) {
          const av = vv.product_attribute_values;
          const attr = av?.product_attributes;
          if (!av || !attr) continue;

          valueIds.push(av.id);
          parts.push({ attrSort: attr.sort_order, attrName: attr.name, value: av.value });

          let entry = attributeMap.get(attr.id);
          if (!entry) {
            entry = {
              id: attr.id,
              name: attr.name,
              locale: attr.locale ?? null,
              displayType: attr.display_type,
              sortOrder: attr.sort_order,
              values: [],
            };
            attributeMap.set(attr.id, entry);
          }
          if (!entry.values.some(v => v.id === av.id)) {
            entry.values.push({ id: av.id, value: av.value, sortOrder: av.sort_order });
          }
        }

        parts.sort((a, b) => a.attrSort - b.attrSort || a.attrName.localeCompare(b.attrName));
        variants.push({
          id: row.id,
          sku: row.sku,
          priceDeltaCents: row.price_delta_cents ?? 0,
          stockQuantity: row.stock_quantity,
          imageUrl: row.image_url,
          valueIds,
          label: parts.map(p => p.value).join(' / '),
        });
      }

      let attributes = [...attributeMap.values()]
        .sort((a, b) => a.sortOrder - b.sortOrder || a.name.localeCompare(b.name));
      for (const attr of attributes) {
        attr.values.sort((a, b) => a.sortOrder - b.sortOrder || a.value.localeCompare(b.value));
      }

      if (language && attributes.length) {
        const overlays = await loadProductOverlays('product_attribute', attributes.map((a) => a.id), language);
        attributes = attributesInLanguage(attributes, language, overlays, options?.defaultLanguage ?? language);
        // The label is the values in attribute order — rebuilt from the translated ones.
        const valueText = new Map<string, string>();
        for (const a of attributes) for (const v of a.values) valueText.set(v.id, v.value);
        for (const v of variants) {
          v.label = attributes
            .map((a) => a.values.find((x) => v.valueIds.includes(x.id)))
            .filter((x): x is VariantAttributeValue => !!x)
            .map((x) => valueText.get(x.id) ?? x.value)
            .join(' / ');
        }
      }

      return { variants, attributes };
    },
    enabled: !!productId,
  });
}

/**
 * Which products have active variants? Used by listing surfaces (ShopPage,
 * ProductsBlock, FeaturedProductBlock) to send visitors to the product page
 * to pick options instead of adding a variant-less line to the cart.
 */
export function useVariantProductIds() {
  return useQuery({
    queryKey: ['variant-product-ids'],
    queryFn: async (): Promise<Set<string>> => {
      const { data, error } = await supabase
        .from('product_variants')
        .select('product_id')
        .eq('is_active', true);

      if (error) throw error;
      return new Set((data ?? []).map(r => r.product_id as string));
    },
    staleTime: 60_000,
  });
}

export interface VariantChoice { id: string; label: string; priceDeltaCents: number }

/**
 * Every product's active variants by name, for a picker that lists products:
 * a line on a quote names the variant it sells, not only the product.
 */
export function useVariantChoices() {
  return useQuery({
    queryKey: ['variant-choices'],
    queryFn: async (): Promise<Map<string, VariantChoice[]>> => {
      const { data, error } = await supabase
        .from('product_variants')
        .select('id, product_id, sku, price_delta_cents, product_variant_values ( product_attribute_values ( value, product_attributes ( name, sort_order ) ) )')
        .eq('is_active', true)
        .order('created_at', { ascending: true });
      if (error) throw error;
      const choices = new Map<string, VariantChoice[]>();
      for (const row of (data ?? []) as unknown as Array<Pick<RawVariantRow, 'id' | 'sku' | 'price_delta_cents' | 'product_variant_values'> & { product_id: string }>) {
        const label = (row.product_variant_values ?? [])
          .map((v) => v.product_attribute_values)
          .filter((v): v is NonNullable<typeof v> => !!v?.product_attributes)
          .sort((a, b) => a.product_attributes!.sort_order - b.product_attributes!.sort_order || a.product_attributes!.name.localeCompare(b.product_attributes!.name))
          .map((v) => v.value)
          .join(' / ') || row.sku;
        if (!label) continue; // a variant nobody can name is not something to choose
        choices.set(row.product_id, [...(choices.get(row.product_id) ?? []), { id: row.id, label, priceDeltaCents: row.price_delta_cents ?? 0 }]);
      }
      return choices;
    },
    staleTime: 60_000,
  });
}

/** Resolve the selected attribute-value combination to a single variant. */
export function resolveVariant(
  variants: PublicVariant[],
  attributes: VariantAttribute[],
  selection: Record<string, string>
): PublicVariant | null {
  if (attributes.length === 0) return null;
  const selectedIds = attributes.map(a => selection[a.id]).filter(Boolean);
  if (selectedIds.length !== attributes.length) return null;
  return (
    variants.find(
      v =>
        v.valueIds.length === selectedIds.length &&
        selectedIds.every(id => v.valueIds.includes(id))
    ) ?? null
  );
}
