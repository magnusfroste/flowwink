/**
 * A deal's lines and what they add up to (2026-12-16).
 *
 * A deal keeps what is being sold in `deals.line_items`, in the shape a quote
 * keeps its lines, and the contract term in `deals.term_months`. While it has
 * lines, `deals.value_cents` is derived by the row itself
 * (`deal_value_follows_its_lines`): the order value. This file is the agent
 * surface's side of that: it reads the lines an agent sends (refusing what
 * cannot be counted, in words) and tells the figures back. The arithmetic is
 * `computeRecurringRollup`'s (src/lib/recurring-value.ts) and the database's
 * `deal_lines_value`; a test holds the three together.
 *
 * Pure. No imports.
 */

export type DealRecurrence = 'one_time' | 'month' | 'year';

export interface DealLine {
  description: string;
  qty: number;
  unit_price_cents: number;
  discount_pct?: number;
  recurrence: DealRecurrence;
  product_id?: string;
  /** The product's variant that is sold. The row refuses one that is not the product's. */
  variant_id?: string;
  /** What is known at the order for this line: {field key: value}, by the product's delivery fields with known_at "order". The row checks each value. */
  facts?: Record<string, string>;
  unit_price_locked?: boolean;
}

export interface DealBreakdown {
  /** What is paid once. */
  one_time_cents: number;
  /** What is paid every month (a yearly line counts a twelfth). */
  monthly_cents: number;
  /** The contract term; null when nothing recurs or it is not stated. */
  term_months: number | null;
  /** One-time + monthly × term (twelve months where no term is stated). */
  order_value_cents: number;
  /** True when the order value assumes twelve months. */
  term_assumed: boolean;
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * The names a line is read by — its own and the aliases a quote line goes by.
 * Any other key is refused: `period: "month"` was dropped in silence and the
 * line became a one-off, so the deal was worth 12 000 kr instead of 432 000
 * (optic, 2026-12-28). `id` is what a line read back from a quote carries.
 */
const LINE_KEYS = new Set([
  'description', 'name', 'qty', 'quantity', 'unit_price_cents', 'discount_pct',
  'recurrence', 'billing_interval', 'product_id', 'variant_id', 'facts', 'unit_price_locked', 'id',
]);

/** What a near miss means: the key the caller most likely meant. */
const MEANT: Record<string, string> = {
  period: 'recurrence', interval: 'recurrence', billing_period: 'recurrence', frequency: 'recurrence', recurring: 'recurrence',
  price: 'unit_price_cents', unit_price: 'unit_price_cents', price_cents: 'unit_price_cents', amount_cents: 'unit_price_cents', amount: 'unit_price_cents',
  count: 'qty', units: 'qty', antal: 'qty',
  discount: 'discount_pct', discount_percent: 'discount_pct',
  product: 'product_id', variant: 'variant_id', title: 'description',
};

/** The keys of a line that the line is not read by, each with what was likely meant. */
export function unknownLineKeys(raw: Record<string, unknown>): { key: string; meant?: string }[] {
  return Object.keys(raw).filter((k) => !LINE_KEYS.has(k))
    .map((k) => (MEANT[k.toLowerCase()] ? { key: k, meant: MEANT[k.toLowerCase()] } : { key: k }));
}

const num = (v: unknown): number | null => {
  if (typeof v === 'number') return Number.isFinite(v) ? v : null;
  if (typeof v === 'string' && v.trim() !== '' && Number.isFinite(Number(v))) return Number(v);
  return null;
};

/**
 * The lines an agent sent, as the deal keeps them — or what is wrong with them.
 * Accepts the names a quote line goes by (`qty` | `quantity`, `description` |
 * `name`, `recurrence` | `billing_interval`).
 */
export function readDealLines(input: unknown): { lines: DealLine[] } | { error: string } {
  if (!Array.isArray(input)) {
    return { error: 'line_items is a list of lines: [{ description, qty, unit_price_cents, recurrence, product_id?, variant_id? }]' };
  }
  const lines: DealLine[] = [];
  for (let i = 0; i < input.length; i++) {
    const raw = input[i] as Record<string, unknown> | null;
    const at = `line_items[${i}]`;
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return { error: `${at} is not a line object` };
    const unknown = unknownLineKeys(raw);
    if (unknown.length) {
      const said = unknown.map((u) => (u.meant ? `${u.key} (did you mean ${u.meant}?)` : u.key)).join(', ');
      return { error: `${at} has fields a line does not have: ${said}. A line is { description, qty, unit_price_cents, recurrence: one_time|month|year, discount_pct?, product_id?, variant_id?, facts? }` };
    }
    const qty = raw.qty ?? raw.quantity ?? 1;
    const q = num(qty);
    if (q == null || q < 0) return { error: `${at}.qty must be a number (got ${JSON.stringify(qty)})` };
    const unit = num(raw.unit_price_cents);
    if (unit == null) {
      return { error: `${at}.unit_price_cents is required: the price of one unit in minor units (24 000 kr = 2400000), per period for a recurring line` };
    }
    const disc = raw.discount_pct == null ? 0 : num(raw.discount_pct);
    if (disc == null || disc < 0 || disc > 100) return { error: `${at}.discount_pct must be between 0 and 100` };
    const rec = raw.recurrence ?? raw.billing_interval ?? 'one_time';
    if (rec !== 'one_time' && rec !== 'month' && rec !== 'year') {
      return { error: `${at}.recurrence must be one_time, month or year (got ${JSON.stringify(rec)})` };
    }
    const productId = raw.product_id == null || raw.product_id === '' ? undefined : String(raw.product_id);
    if (productId && !UUID.test(productId)) return { error: `${at}.product_id must be a product's id (a UUID)` };
    const variantId = raw.variant_id == null || raw.variant_id === '' ? undefined : String(raw.variant_id);
    if (variantId && !UUID.test(variantId)) return { error: `${at}.variant_id must be a variant's id (a UUID) — manage_variant list shows the product's` };
    if (variantId && !productId) return { error: `${at}.variant_id needs the line's product_id: a variant is one of a product's` };
    let facts: Record<string, string> | undefined;
    if (raw.facts != null) {
      if (typeof raw.facts !== 'object' || Array.isArray(raw.facts)) return { error: `${at}.facts is an object of field key → value, e.g. {"handover_point": "ODF 3"}` };
      if (!productId) return { error: `${at}.facts needs the line's product_id: the fields are the product's (delivery_fields, known_at "order")` };
      facts = {};
      for (const [k, v] of Object.entries(raw.facts as Record<string, unknown>)) {
        if (v == null || String(v).trim() === '') continue;
        if (typeof v === 'object') return { error: `${at}.facts.${k} is a value (text, a number or a date), not ${JSON.stringify(v)}` };
        facts[k] = String(v).trim();
      }
      if (Object.keys(facts).length === 0) facts = undefined;
    }
    const description = String(raw.description ?? raw.name ?? '').trim();
    if (!description && !productId) return { error: `${at} needs a description or a product_id` };
    lines.push({
      description,
      qty: q,
      unit_price_cents: Math.round(unit),
      ...(disc ? { discount_pct: disc } : {}),
      recurrence: rec,
      ...(productId ? { product_id: productId.toLowerCase() } : {}),
      ...(variantId ? { variant_id: variantId.toLowerCase() } : {}),
      ...(facts ? { facts } : {}),
      ...(raw.unit_price_locked === false ? {} : { unit_price_locked: true }),
    });
  }
  return { lines };
}

/** qty × unit price × (1 − discount), in whole minor units. */
const effective = (l: { qty?: unknown; quantity?: unknown; unit_price_cents?: unknown; discount_pct?: unknown }): number =>
  Math.round((num(l.qty ?? l.quantity) ?? 1) * (num(l.unit_price_cents) ?? 0) * (1 - Math.min(100, Math.max(0, num(l.discount_pct) ?? 0)) / 100));

/** What a deal's stored lines add up to. Lenient: it reads rows, it does not judge them. */
export function dealBreakdown(lineItems: unknown, termMonths: unknown): DealBreakdown {
  const lines = Array.isArray(lineItems) ? lineItems as Record<string, unknown>[] : [];
  const stated = num(termMonths);
  const term = stated != null && stated > 0 ? stated : null;
  let oneTime = 0;
  let monthly = 0;
  let recurringTotal = 0;
  let recurs = false;
  for (const l of lines) {
    if (!l || typeof l !== 'object') continue;
    const eff = effective(l);
    if (l.recurrence === 'month' || l.recurrence === 'year') {
      recurs = true;
      const perMonth = l.recurrence === 'year' ? Math.round(eff / 12) : eff;
      monthly += perMonth;
      const own = num(l.term_months);
      recurringTotal += perMonth * (own != null && own > 0 ? own : term ?? 12);
    } else {
      oneTime += eff;
    }
  }
  return {
    one_time_cents: oneTime,
    monthly_cents: monthly,
    term_months: recurs ? term : null,
    order_value_cents: oneTime + recurringTotal,
    term_assumed: recurs && term == null,
  };
}
