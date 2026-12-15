import { serve } from "https://deno.land/std@0.190.0/http/server.ts";
import Stripe from "https://esm.sh/stripe@18.5.0?target=denonext";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { getServiceClient } from '../_shared/supabase-clients.ts';
import { toStripeAmount, fromStripeAmount } from '../_shared/locale/home.ts';
import { loadHome } from '../_shared/locale/load-home.ts';
import { checkoutVat, grossCents, vatMetadata, vatOnTop } from '../_shared/checkout-vat.ts';

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version",
};

interface CartItem {
  productId: string;
  productName: string;
  priceCents: number;
  quantity: number;
  variantId?: string | null;
}

interface ShippingAddressInput {
  name?: string | null;
  line1?: string | null;
  line2?: string | null;
  postalCode?: string | null;
  postal_code?: string | null;
  city?: string | null;
  country?: string | null;
  phone?: string | null;
}

interface CheckoutRequest {
  items: CartItem[];
  customerName: string;
  customerEmail: string;
  userId?: string | null;
  currency: string;
  successUrl: string;
  cancelUrl: string;
  bookingId?: string | null;
  /** The language the visitor ordered in (ui-text language) — the order's mail speaks it. */
  lang?: string | null;
  discountCode?: string | null;
  /** snake_case alias for agent/REST callers */
  discount_code?: string | null;
  shippingAddress?: ShippingAddressInput | null;
  /** snake_case alias for agent/REST callers */
  shipping_address?: ShippingAddressInput | null;
  shippingRateId?: string | null;
  shipping_rate_id?: string | null;
}

interface ResolvedShipping {
  rateId: string;
  carrierName: string;
  rateName: string;
  priceCents: number;
  weightGrams: number;
}

interface Product {
  id: string;
  name: string;
  description: string | null;
  type: "one_time" | "recurring";
  /** A recurring product's period: 'month' | 'year' (null/absent → month). */
  billing_interval?: string | null;
  price_cents: number;
  currency: string;
  image_url: string | null;
  stripe_price_id: string | null;
}

/**
 * The Stripe interval a recurring product is billed on — the product's own
 * billing_interval, never assumed. Until 2026-11-07 every recurring price was
 * created with interval "month", so a product priced per year was charged its
 * yearly price every month (src/lib/price-period.ts holds the same rule for
 * the storefront).
 */
function stripeInterval(product: Product): "month" | "year" {
  return product.billing_interval === "year" ? "year" : "month";
}

interface Variant {
  id: string;
  product_id: string;
  sku: string | null;
  price_delta_cents: number;
  is_active: boolean;
}

interface ResolvedDiscount {
  codeId: string;
  code: string;
  type: string;
  value: number;
  discountCents: number;
}

const logStep = (step: string, details?: unknown) => {
  const detailsStr = details ? ` - ${JSON.stringify(details)}` : "";
  console.log(`[create-checkout] ${step}${detailsStr}`);
};

/**
 * Server-side price resolution for variant items. Any item carrying a
 * variantId gets its priceCents overridden with the DB truth
 * (product.price_cents + variant.price_delta_cents) so client-tampered or
 * stale cart prices can never set what a variant costs. Non-variant items
 * are left as-is here (live mode prices those from Stripe price ids).
 * Throws when a variant is missing, inactive, or belongs to another product.
 */
// deno-lint-ignore no-explicit-any
async function resolveVariantPrices(supabase: any, items: CartItem[]): Promise<Map<string, Variant>> {
  const variantIds = items.map((i) => i.variantId).filter(Boolean) as string[];
  const variantMap = new Map<string, Variant>();
  if (variantIds.length === 0) return variantMap;

  const { data: variants, error: variantsError } = await supabase
    .from("product_variants")
    .select("id, product_id, sku, price_delta_cents, is_active")
    .in("id", variantIds);
  if (variantsError) {
    logStep("Error fetching variants", variantsError);
    throw new Error("Could not fetch product variants");
  }
  for (const v of variants || []) variantMap.set(v.id, v as Variant);

  const productIds = [...new Set(items.filter((i) => i.variantId).map((i) => i.productId))];
  const { data: products, error: productsError } = await supabase
    .from("products")
    .select("id, price_cents")
    .in("id", productIds);
  if (productsError) {
    logStep("Error fetching products for variants", productsError);
    throw new Error("Could not fetch product details");
  }
  const basePrices = new Map<string, number>();
  for (const p of products || []) basePrices.set(p.id, p.price_cents);

  for (const item of items) {
    if (!item.variantId) continue;
    const variant = variantMap.get(item.variantId);
    if (!variant || !variant.is_active) {
      throw new Error(`Variant ${item.variantId} not found or inactive`);
    }
    if (variant.product_id !== item.productId) {
      throw new Error(`Variant ${item.variantId} does not belong to product ${item.productId}`);
    }
    const base = basePrices.get(item.productId);
    if (base === undefined) {
      throw new Error(`Product ${item.productId} not found`);
    }
    item.priceCents = base + (variant.price_delta_cents ?? 0);
  }
  return variantMap;
}

/**
 * Validate a discount code server-side via the validate_discount_code RPC
 * (single source of truth shared with the public checkout UI). Throws on an
 * invalid code so the order is never created with a discount that no longer
 * applies — the UI surfaces the reason and lets the visitor retry.
 */
// deno-lint-ignore no-explicit-any
async function resolveDiscount(
  supabase: any,
  rawCode: string,
  subtotalCents: number,
  currency: string,
): Promise<ResolvedDiscount> {
  const { data, error } = await supabase.rpc("validate_discount_code", {
    p_code: rawCode,
    p_order_cents: subtotalCents,
    p_currency: currency,
  });
  if (error) {
    logStep("Discount validation error", error);
    throw new Error("Could not validate discount code");
  }
  if (!data?.valid) {
    throw new Error(data?.reason ? `Discount code rejected: ${data.reason}` : "Invalid discount code");
  }
  return {
    codeId: data.code_id,
    code: data.code,
    type: data.type,
    value: Number(data.value),
    discountCents: Math.min(Number(data.discount_cents ?? 0), subtotalCents),
  };
}

/**
 * Resolve the chosen delivery method server-side. The client only sends a
 * shipping_rates id; the price and weight-band validity are always taken from
 * the DB so a tampered client can never set its own shipping cost. The cart
 * weight is recomputed from products.weight_grams (NULL = non-shippable and
 * excluded from the sum), matching the storefront's list_shipping_options.
 */
// deno-lint-ignore no-explicit-any
async function resolveShipping(
  supabase: any,
  rateId: string,
  items: CartItem[],
): Promise<ResolvedShipping> {
  const { data: rate, error: rateError } = await supabase
    .from("shipping_rates")
    .select("id, name, price_cents, min_weight_grams, max_weight_grams, is_active, carriers(name, is_active)")
    .eq("id", rateId)
    .maybeSingle();
  if (rateError) {
    logStep("Shipping rate fetch error", rateError);
    throw new Error("Could not fetch shipping rate");
  }
  if (!rate || !rate.is_active || rate.carriers?.is_active === false) {
    throw new Error("Selected shipping option is no longer available");
  }

  const productIds = [...new Set(items.map((i) => i.productId))];
  const { data: products, error: productsError } = await supabase
    .from("products")
    .select("id, weight_grams")
    .in("id", productIds);
  if (productsError) {
    logStep("Error fetching product weights", productsError);
    throw new Error("Could not fetch product weights");
  }
  const weights = new Map<string, number | null>();
  for (const p of products || []) weights.set(p.id, p.weight_grams ?? null);

  let weightGrams = 0;
  for (const item of items) {
    const w = weights.get(item.productId);
    if (w !== null && w !== undefined) weightGrams += w * item.quantity;
  }

  if (
    weightGrams < rate.min_weight_grams ||
    (rate.max_weight_grams !== null && weightGrams > rate.max_weight_grams)
  ) {
    throw new Error("Selected shipping option does not match the cart weight — please reselect delivery");
  }

  return {
    rateId: rate.id,
    carrierName: rate.carriers?.name ?? "Shipping",
    rateName: rate.name,
    priceCents: rate.price_cents,
    weightGrams,
  };
}

/** Orders-row columns for the shipping address + chosen delivery method. */
function buildShippingColumns(
  address: ShippingAddressInput | null,
  shipping: ResolvedShipping | null,
  customerName: string,
): Record<string, unknown> {
  const cols: Record<string, unknown> = {};
  if (address) {
    cols.shipping_name = address.name || customerName || null;
    cols.shipping_address_line1 = address.line1 || null;
    cols.shipping_address_line2 = address.line2 || null;
    cols.shipping_postal_code = address.postalCode ?? address.postal_code ?? null;
    cols.shipping_city = address.city || null;
    cols.shipping_country = (address.country || "SE").toUpperCase();
    cols.shipping_phone = address.phone || null;
  }
  if (shipping) {
    cols.shipping_method = `${shipping.carrierName} — ${shipping.rateName}`;
    cols.shipping_cost_cents = shipping.priceCents;
  }
  return cols;
}

/**
 * The Stripe tax rate a net-priced checkout charges on top: one exclusive
 * rate per percentage, found by its metadata before a new one is made, so the
 * account does not collect a rate per order. Stripe shows it as its own line
 * on the payment page and the receipt, and applies it after a discount.
 */
async function exclusiveTaxRateId(stripe: Stripe, ratePct: number, country: string | null): Promise<string> {
  const existing = await stripe.taxRates.list({ active: true, inclusive: false, limit: 100 });
  const found = existing.data.find((r: Stripe.TaxRate) =>
    r.metadata?.flowwink_checkout === "vat" && Number(r.percentage) === ratePct
  );
  if (found) return found.id;
  const created = await stripe.taxRates.create({
    display_name: "VAT",
    percentage: ratePct,
    inclusive: false,
    ...(country ? { country } : {}),
    metadata: { flowwink_checkout: "vat" },
  });
  return created.id;
}

serve(async (req: Request) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const stripeKey = Deno.env.get("STRIPE_SECRET_KEY");

            const supabase = getServiceClient();

    // Check integration + module settings
    const { data: integrationSettings } = await supabase
      .from("site_settings")
      .select("value")
      .eq("key", "integrations")
      .maybeSingle();

    const { data: moduleSettings } = await supabase
      .from("site_settings")
      .select("value")
      .eq("key", "modules")
      .maybeSingle();

    const stripeEnabled = (integrationSettings?.value as any)?.stripe?.enabled ?? false;
    const ecomConfig = (moduleSettings?.value as any)?.ecommerce ?? {};
    const sandboxMode = ecomConfig.sandboxMode ?? (!stripeEnabled); // Auto-sandbox if Stripe is off
    const vat = checkoutVat(ecomConfig);
    // A net-priced shop (B2B) charges the VAT on top; the order rows carry
    // the customer price with VAT, as book_order_paid reads them.
    const addVat = vatOnTop(vat);
    const customerPrice = (netCents: number) => addVat ? grossCents(netCents, vat.ratePct) : netCents;

    logStep("Mode check", { stripeEnabled, sandboxMode });

    const body: CheckoutRequest = await req.json();
    const {
      items,
      customerName,
      customerEmail,
      userId,
      currency: requestedCurrency,
      successUrl,
      cancelUrl,
      bookingId,
    } = body;
    // A site that does not sell takes no order, whoever calls: the pages hid the
    // cart, this door stayed open — and with Stripe off it answered with an order
    // marked paid (2026-12-15). A booked time is paid for with a card all the same.
    const { data: storeSettings, error: storeError } = await supabase
      .from("site_settings").select("value").eq("key", "store").maybeSingle();
    if (storeError) throw new Error("Could not read the store settings");
    if ((storeSettings?.value as { storefront?: boolean } | null)?.storefront === false) {
      const { data: booking } = bookingId && !sandboxMode
        ? await supabase.from("bookings").select("id").eq("id", bookingId).maybeSingle()
        : { data: null };
      if (!booking) {
        logStep("Refused: the site does not sell");
        return new Response(
          JSON.stringify({ error: "This site does not take orders online. Contact us for a quote.", code: "STORE_NOT_SELLING" }),
          { status: 403, headers: { ...corsHeaders, "Content-Type": "application/json" } },
        );
      }
    }
    // No currency from the storefront: the business's, never a literal SEK
    // (locale-and-formatting.md §3b).
    const home = await loadHome(supabase);
    const currency = (requestedCurrency || home.currency).toUpperCase();
    const orderLang = typeof body.lang === "string" && /^[a-z]{2,3}(-[a-z0-9]{2,8})?$/i.test(body.lang.trim())
      ? body.lang.trim().toLowerCase()
      : null;
    // Attribution rides in from the storefront (src/lib/utm.ts). Orders have
    // carried first_/last_utm_* columns since the attribution model landed,
    // but NOTHING ever wrote them — get_attribution_report could therefore
    // never connect a campaign to revenue (growth audit 2026-08-14).
    const attribution = ((): Record<string, string | null> => {
      const a = (body as unknown as Record<string, unknown>).attribution as Record<string, unknown> | undefined;
      const pick = (k: string) => {
        const v = a?.[k];
        return typeof v === 'string' && v.trim() ? v.trim() : null;
      };
      return {
        first_utm_source: pick('first_utm_source'),
        first_utm_medium: pick('first_utm_medium'),
        first_utm_campaign: pick('first_utm_campaign'),
        last_utm_source: pick('last_utm_source'),
        last_utm_medium: pick('last_utm_medium'),
        last_utm_campaign: pick('last_utm_campaign'),
      };
    })();

    const discountCode = (body.discountCode ?? body.discount_code ?? "").trim() || null;
    const shippingAddress = body.shippingAddress ?? body.shipping_address ?? null;
    const shippingRateId = (body.shippingRateId ?? body.shipping_rate_id ?? "").toString().trim() || null;

    // The storefront passes a real successUrl (its own confirmation page), but
    // autonomous/MCP callers (e.g. place_order via an agent) don't — which made
    // the sandbox redirectUrl come out as "undefined?order_id=…". Fall back to a
    // resolved site origin so the URL is always valid. (Reported by OpenClaw,
    // finding efb271fa.)
    let resolvedSuccessUrl = (successUrl ?? "").trim();
    if (!resolvedSuccessUrl) {
      resolvedSuccessUrl = Deno.env.get("PUBLIC_SITE_URL") || "";
      if (!resolvedSuccessUrl) {
        const { data: gen } = await supabase
          .from("site_settings").select("value").eq("key", "general").maybeSingle();
        const g = (gen?.value as any) || {};
        resolvedSuccessUrl = g.siteUrl || g.site_url || g.public_url || g.publicUrl || "";
      }
      // Last resort: the storefront's own origin. No hardcoded instance here —
      // a fallback to the (retired) upstream dev site sent a real customer's
      // confirmation to a stranger's domain.
      if (!resolvedSuccessUrl) {
        resolvedSuccessUrl = req.headers.get("origin") || "";
      }
      if (!resolvedSuccessUrl) {
        throw new Error("No successUrl and no site URL configured (settings → general → siteUrl, or PUBLIC_SITE_URL)");
      }
      resolvedSuccessUrl = resolvedSuccessUrl.replace(/\/+$/, "");
    }

    if (!items || items.length === 0) {
      throw new Error("No items in cart");
    }
    logStep("Starting checkout", { customerEmail, itemCount: items.length, discountCode });

    if (!customerEmail) {
      throw new Error("Customer email is required");
    }

    // Variant items always get DB-truth prices (also validates ownership).
    const variantMap = await resolveVariantPrices(supabase, items);

    // Delivery method: server-resolved price + weight-band validation.
    let shipping: ResolvedShipping | null = null;
    if (shippingRateId) {
      shipping = await resolveShipping(supabase, shippingRateId, items);
      logStep("Shipping resolved", shipping);
    }

    // ── SANDBOX MODE: Skip Stripe entirely ──
    if (sandboxMode) {
      logStep("Sandbox mode — creating order without payment");

      const subtotalCents = items.reduce(
        (sum, item) => sum + item.priceCents * item.quantity, 0
      );

      let discount: ResolvedDiscount | null = null;
      if (discountCode) {
        discount = await resolveDiscount(supabase, discountCode, subtotalCents, currency);
        logStep("Discount applied (sandbox)", discount);
      }
      const totalCents = customerPrice(subtotalCents - (discount?.discountCents ?? 0) + (shipping?.priceCents ?? 0));
      const vatMeta = vatMetadata(vat, totalCents);

      // A test-mode order is paid at once. The "pay in N days" dial (2026-11-19)
      // only ever left the order pending: nothing read sandbox_pay_at.
      const orderStatus = "paid" as const;

      const { data: order, error: orderError } = await supabase
        .from("orders")
        .insert({
          customer_email: customerEmail,
          customer_name: customerName,
          lang: orderLang,
          total_cents: totalCents,
          currency: currency,
          // Born pending, paid below once its lines are in — the way a Stripe
          // order is (pending, then the webhook). An order BORN paid raised no
          // order.paid: no receipt, no stock taken, and it was booked before
          // it had a single line.
          status: "pending",
          ...attribution,
          user_id: userId || null,
          discount_code: discount?.code ?? null,
          discount_cents: discount ? customerPrice(discount.discountCents) : null,
          discount_code_id: discount?.codeId ?? null,
          ...buildShippingColumns(shippingAddress, shipping && { ...shipping, priceCents: customerPrice(shipping.priceCents) }, customerName),
          metadata: {
            sandbox: true,
            booking_id: bookingId || null,
            ...(discount ? { discount: { code: discount.code, type: discount.type, value: discount.value, discount_cents: discount.discountCents } } : {}),
            ...(shipping ? { shipping: { rate_id: shipping.rateId, weight_grams: shipping.weightGrams } } : {}),
            ...(vatMeta ? { vat: vatMeta } : {}),
          },
        })
        .select()
        .single();

      if (orderError) {
        logStep("Sandbox order error", orderError);
        throw new Error("Could not create sandbox order");
      }

      // Create order items
      const orderItems = items.map((item) => ({
        order_id: order.id,
        product_id: item.productId,
        variant_id: item.variantId ?? null,
        product_name: item.productName,
        price_cents: customerPrice(item.priceCents),
        quantity: item.quantity,
        ...(vat ? { tax_rate_pct: vat.ratePct } : {}),
      }));
      const { error: itemsError } = await supabase.from("order_items").insert(orderItems);
      if (itemsError) logStep("Sandbox order items error", itemsError);

      if (orderStatus === "paid") {
        const { error: paidError } = await supabase.from("orders").update({ status: "paid" }).eq("id", order.id);
        if (paidError) {
          logStep("Sandbox order could not be marked paid", paidError);
          throw new Error("Could not complete sandbox order");
        }
        // What the Stripe webhook does when a payment lands: the customer's
        // order confirmation. The receipt is the automation's, on order.paid.
        try {
          const mailed = await fetch(`${Deno.env.get("SUPABASE_URL")}/functions/v1/comms-send?kind=order_confirmation`, {
            method: "POST",
            headers: { "Content-Type": "application/json", Authorization: `Bearer ${Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")}` },
            body: JSON.stringify({ orderId: order.id }),
          });
          logStep("Order confirmation triggered (sandbox)", { status: mailed.status });
        } catch (mailError) {
          logStep("Order confirmation failed (sandbox)", { message: (mailError as Error).message });
        }
      }

      // Sandbox orders exist in the DB immediately — count the redemption now.
      if (discount) {
        const { error: redeemError } = await supabase.rpc("redeem_discount_code", {
          p_code_id: discount.codeId,
        });
        if (redeemError) logStep("Discount redeem error (sandbox)", redeemError);
      }

      logStep("Sandbox order created", { orderId: order.id, status: orderStatus });

      // Order webhooks are delivered from the event bus (the order's own
      // order.created / order.paid events) — not posted here a second time.


      return new Response(
        JSON.stringify({
          sandbox: true,
          orderId: order.id,
          status: orderStatus,
          redirectUrl: `${resolvedSuccessUrl}?order_id=${order.id}&sandbox=true`,
        }),
        { status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    // ── LIVE MODE: Stripe payment ──
    if (!stripeKey) {
      throw new Error("Stripe secret key not configured. Enable sandbox mode or configure Stripe.");
    }

    const stripe = new Stripe(stripeKey, {
      apiVersion: "2025-08-27.basil",
    });

    // Fetch all products from database to get their types and stripe_price_ids
    const productIds = items.map((item) => item.productId);
    const { data: products, error: productsError } = await supabase
      .from("products")
      .select("id, name, description, type, billing_interval, price_cents, currency, image_url, stripe_price_id")
      .in("id", productIds);

    if (productsError) {
      logStep("Error fetching products", productsError);
      throw new Error("Could not fetch product details");
    }

    logStep("Fetched products", { count: products?.length });

    // Create a map for quick lookup
    const productMap = new Map<string, Product>();
    for (const product of products || []) {
      productMap.set(product.id, product as Product);
    }

    // Determine checkout mode based on products
    // If ANY product is recurring, we use subscription mode
    const hasRecurring = items.some((item) => {
      const product = productMap.get(item.productId);
      return product?.type === "recurring";
    });
    const hasOneTime = items.some((item) => {
      const product = productMap.get(item.productId);
      return product?.type === "one_time";
    });

    logStep("Product types", { hasRecurring, hasOneTime });

    // For mixed carts, we need to handle this differently
    // Stripe subscription mode can include one-time items via price_data
    const mode = hasRecurring ? "subscription" : "payment";

    // Ensure all products have Stripe price IDs (create if missing)
    const lineItems: Stripe.Checkout.SessionCreateParams.LineItem[] = [];
    const productsToUpdate: { id: string; stripe_price_id: string }[] = [];

    for (const item of items) {
      const product = productMap.get(item.productId);
      if (!product) {
        logStep("Product not found", { productId: item.productId });
        throw new Error(`Product ${item.productId} not found`);
      }

      // Variant items: charge the variant's server-resolved price via inline
      // price_data (the product's stripe_price_id knows nothing about deltas).
      if (item.variantId) {
        const variant = variantMap.get(item.variantId)!;
        const priceData: Stripe.Checkout.SessionCreateParams.LineItem.PriceData = {
          currency: product.currency.toLowerCase(),
          unit_amount: toStripeAmount(item.priceCents, product.currency),
          product_data: {
            name: item.productName || product.name,
            metadata: {
              flowwink_product_id: product.id,
              flowwink_variant_id: variant.id,
              ...(variant.sku ? { sku: variant.sku } : {}),
            },
          },
        };
        if (product.type === "recurring") {
          priceData.recurring = { interval: stripeInterval(product) };
        }
        lineItems.push({ price_data: priceData, quantity: item.quantity });
        continue;
      }

      // Keep the order row honest: non-variant items are charged at the DB
      // price (via the Stripe price id), so the order total must use it too.
      item.priceCents = product.price_cents;

      let stripePriceId = product.stripe_price_id;

      // A stored price of a recurring product must bill on the product's own
      // period. Prices created before 2026-11-07 were all monthly, so a yearly
      // product would keep charging its yearly price every month. A price
      // whose interval does not match (or that cannot be read) is replaced;
      // the old one stays in Stripe for the subscriptions already on it.
      if (stripePriceId && product.type === "recurring") {
        try {
          const stored = await stripe.prices.retrieve(stripePriceId);
          if (stored.recurring?.interval !== stripeInterval(product)) {
            logStep("Stored Stripe price bills on the wrong period — replacing it", {
              productId: product.id, stored: stored.recurring?.interval ?? "one_time", want: stripeInterval(product),
            });
            stripePriceId = null;
          }
        } catch (e) {
          logStep("Stored Stripe price unreadable — replacing it", { productId: product.id, error: (e as Error).message });
          stripePriceId = null;
        }
      }

      // If no Stripe price ID, create product and price in Stripe
      if (!stripePriceId) {
        logStep("Creating Stripe product", { productName: product.name });

        // Create Stripe product
        const stripeProduct = await stripe.products.create({
          name: product.name,
          description: product.description || undefined,
          images: product.image_url ? [product.image_url] : undefined,
          metadata: {
            flowwink_product_id: product.id,
          },
        });

        logStep("Created Stripe product", { stripeProductId: stripeProduct.id });

        // Create Stripe price
        const priceData: Stripe.PriceCreateParams = {
          product: stripeProduct.id,
          unit_amount: toStripeAmount(product.price_cents, product.currency),
          currency: product.currency.toLowerCase(),
        };

        if (product.type === "recurring") {
          priceData.recurring = { interval: stripeInterval(product) };
        }

        const stripePrice = await stripe.prices.create(priceData);
        stripePriceId = stripePrice.id;

        logStep("Created Stripe price", { stripePriceId });

        // Queue update to save back to database
        productsToUpdate.push({ id: product.id, stripe_price_id: stripePriceId! });
      }

      lineItems.push({
        price: stripePriceId,
        quantity: item.quantity,
      });
    }

    // Update products with new Stripe price IDs
    for (const update of productsToUpdate) {
      const { error: updateError } = await supabase
        .from("products")
        .update({ stripe_price_id: update.stripe_price_id })
        .eq("id", update.id);

      if (updateError) {
        logStep("Error updating product with stripe_price_id", updateError);
      } else {
        logStep("Updated product with stripe_price_id", update);
      }
    }

    // Calculate total for order (server-resolved prices)
    const subtotalCents = items.reduce(
      (sum, item) => sum + item.priceCents * item.quantity,
      0
    );

    // Validate + price the discount against the server-side subtotal
    let discount: ResolvedDiscount | null = null;
    if (discountCode) {
      discount = await resolveDiscount(supabase, discountCode, subtotalCents, currency);
      logStep("Discount applied (live)", discount);
    }
    let totalCents = customerPrice(subtotalCents - (discount?.discountCents ?? 0) + (shipping?.priceCents ?? 0));

    // Shipping is charged as its own Stripe line item so the customer sees it
    // separately in Checkout; the server-resolved price keeps it honest.
    if (shipping && shipping.priceCents > 0) {
      lineItems.push({
        price_data: {
          currency: currency.toLowerCase(),
          unit_amount: toStripeAmount(shipping.priceCents, currency),
          product_data: {
            name: `Shipping — ${shipping.carrierName} (${shipping.rateName})`,
            metadata: { flowwink_shipping_rate_id: shipping.rateId },
          },
        },
        quantity: 1,
      });
    }

    // Net prices: every line (shipping too) carries the exclusive VAT rate, so
    // Stripe charges net + VAT and shows the VAT as its own line.
    if (addVat) {
      const taxRateId = await exclusiveTaxRateId(stripe, vat.ratePct, home.country);
      for (const line of lineItems) line.tax_rates = [taxRateId];
      logStep("VAT added on top", { ratePct: vat.ratePct, taxRateId });
    }

    // Create order in database. total_cents is what the customer pays: net of
    // discount, shipping and VAT included (corrected to Stripe's own total once
    // the session exists); use_count is incremented by stripe-webhook when the
    // payment actually completes.
    const { data: order, error: orderError } = await supabase
      .from("orders")
      .insert({
        customer_email: customerEmail,
        customer_name: customerName,
        lang: orderLang,
        total_cents: totalCents,
        currency: currency.toUpperCase(),
        status: "pending",
        ...attribution,
        user_id: userId || null,
        discount_code: discount?.code ?? null,
        discount_cents: discount ? customerPrice(discount.discountCents) : null,
        discount_code_id: discount?.codeId ?? null,
        ...buildShippingColumns(shippingAddress, shipping && { ...shipping, priceCents: customerPrice(shipping.priceCents) }, customerName),
        metadata: {
          mode,
          hasRecurring,
          hasOneTime,
          booking_id: bookingId || null,
          ...(discount ? { discount: { code: discount.code, type: discount.type, value: discount.value, discount_cents: discount.discountCents } } : {}),
          ...(shipping ? { shipping: { rate_id: shipping.rateId, weight_grams: shipping.weightGrams } } : {}),
          ...(vat ? { vat: vatMetadata(vat, totalCents) } : {}),
        },
      })
      .select()
      .single();

    if (orderError) {
      logStep("Error creating order", orderError);
      throw new Error("Could not create order");
    }

    logStep("Created order", { orderId: order.id });

    // Create order items
    const orderItems = items.map((item) => ({
      order_id: order.id,
      product_id: item.productId,
      variant_id: item.variantId ?? null,
      product_name: item.productName,
      price_cents: customerPrice(item.priceCents),
      quantity: item.quantity,
      ...(vat ? { tax_rate_pct: vat.ratePct } : {}),
    }));

    const { error: itemsError } = await supabase
      .from("order_items")
      .insert(orderItems);

    if (itemsError) {
      logStep("Error creating order items", itemsError);
    }

    // Check for existing Stripe customer
    const customers = await stripe.customers.list({
      email: customerEmail,
      limit: 1,
    });

    let customerId: string | undefined;
    if (customers.data.length > 0) {
      customerId = customers.data[0].id;
      logStep("Found existing Stripe customer", { customerId });
    }

    // Create Stripe Checkout Session
    const sessionParams: Stripe.Checkout.SessionCreateParams = {
      payment_method_types: ["card"],
      line_items: lineItems,
      mode: mode,
      success_url: `${resolvedSuccessUrl}?session_id={CHECKOUT_SESSION_ID}`,
      cancel_url: cancelUrl,
      metadata: {
        order_id: order.id,
        booking_id: bookingId || undefined,
      },
    };

    // Apply the discount as a one-off Stripe coupon. Always amount_off (even
    // for percent codes) so the Stripe charge matches the discounted
    // total_cents we stored on the order to the cent — percent_off would let
    // Stripe do its own rounding.
    if (discount && discount.discountCents > 0) {
      const coupon = await stripe.coupons.create({
        name: discount.code,
        duration: "once",
        amount_off: toStripeAmount(discount.discountCents, currency),
        currency: currency.toLowerCase(),
      });
      sessionParams.discounts = [{ coupon: coupon.id }];
      logStep("Created Stripe coupon", { couponId: coupon.id });
    }

    // Add customer info
    if (customerId) {
      sessionParams.customer = customerId;
    } else {
      sessionParams.customer_email = customerEmail;
    }

    const session = await stripe.checkout.sessions.create(sessionParams);

    logStep("Created Stripe session", { sessionId: session.id, mode });

    // Stripe rounds the VAT per line; the order keeps the total it charges, to
    // the öre, so the ledger books what the payment provider will pay out.
    const orderUpdate: Record<string, unknown> = { stripe_checkout_id: session.id };
    if (addVat && typeof session.amount_total === "number") {
      const charged = fromStripeAmount(session.amount_total, currency);
      if (charged !== totalCents) {
        totalCents = charged;
        orderUpdate.total_cents = charged;
        orderUpdate.metadata = { ...(order.metadata ?? {}), vat: vatMetadata(vat, charged) };
      }
    }
    await supabase
      .from("orders")
      .update(orderUpdate)
      .eq("id", order.id);

    return new Response(
      JSON.stringify({ url: session.url, sessionId: session.id }),
      {
        status: 200,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      }
    );
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : "Unknown error";
    logStep("Checkout error", { error: message });
    return new Response(
      JSON.stringify({ error: message }),
      {
        status: 400,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      }
    );
  }
});
