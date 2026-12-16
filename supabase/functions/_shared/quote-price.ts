/**
 * What a quote's price IS, in words: per month, per year or once, and for how
 * long. The figures come from one place, the database's `quote_price_split()`
 * (the customer's page, the portal and the certificate are handed it; the mails
 * ask for it through `loadPriceSplit`), and the words are visitor texts.
 *
 * A monthly and a one-time sum are never added together as they stand: that is a
 * number nobody pays. Over a stated contract term they are: that is the whole deal
 * (`termTotal`). Pure — shared by the app and the edge.
 */
import type { UiText } from './locale/ui-text.ts';

export type QuoteRecurrence = 'month' | 'year' | 'one_time';

/** One cadence of a quote: what it costs each month, each year, or once. */
export interface PriceGroup {
  recurrence: QuoteRecurrence;
  subtotal_cents: number;
  tax_cents: number;
  total_cents: number;
}

export function recurrenceOf(v: unknown): QuoteRecurrence {
  return v === 'month' || v === 'year' ? v : 'one_time';
}

/** A catalogue line's period is its product's — the rule of `_quote_agreed_lines`. */
export function productRecurrence(product: { type?: string | null; billing_interval?: string | null } | null | undefined): QuoteRecurrence {
  if (product?.type !== 'recurring') return 'one_time';
  return product.billing_interval === 'year' ? 'year' : 'month';
}

/** The split as the database answered it; null when it did not (an older database). */
export function readPriceSplit(v: unknown): PriceGroup[] | null {
  if (!Array.isArray(v) || v.length === 0) return null;
  return v.map((g) => ({
    recurrence: recurrenceOf(g?.recurrence),
    subtotal_cents: Number(g?.subtotal_cents ?? 0),
    tax_cents: Number(g?.tax_cents ?? 0),
    total_cents: Number(g?.total_cents ?? 0),
  }));
}

export async function loadPriceSplit(supabase: unknown, quoteId: string): Promise<PriceGroup[] | null> {
  const client = supabase as { rpc(fn: string, args: Record<string, unknown>): PromiseLike<{ data: unknown; error: { message: string } | null }> };
  const { data, error } = await client.rpc('quote_price_split', { p_quote_id: quoteId });
  if (error) console.warn('[quote-price] could not read the price per period:', error.message);
  return error ? null : readPriceSplit(data);
}

export function isRecurringPrice(split: readonly PriceGroup[] | null | undefined): boolean {
  return (split ?? []).some((g) => g.recurrence !== 'one_time');
}

/** " / month" after an amount; nothing for a one-time amount. */
export function perPeriod(t: UiText, recurrence: unknown): string {
  const r = recurrenceOf(recurrence);
  if (r === 'month') return ` ${t('quote.perMonth', '/ month')}`;
  if (r === 'year') return ` ${t('quote.perYear', '/ year')}`;
  return '';
}

/**
 * One figure of the quote, per period: ["30 000 kr / month", "6 250 kr one-time"].
 * A quote with one-time lines only reads as it always has: the plain amount.
 */
export function priceParts(
  split: readonly PriceGroup[] | null | undefined,
  field: 'subtotal_cents' | 'tax_cents' | 'total_cents',
  money: (cents: number) => string,
  t: UiText,
  headerCents: number,
): string[] {
  if (!split || !isRecurringPrice(split)) return [money(headerCents)];
  return split.map((g) => `${money(g[field])}${perPeriod(t, g.recurrence) || ` ${t('quote.oneTime', 'one-time')}`}`);
}

/**
 * The price of the whole deal: the one-time sums once, the recurring ones for
 * every month of the term the customer is told (`tcvCents` in the app's
 * recurring-value.ts, rounded once so that a yearly price keeps its cents). Null
 * when nothing recurs or no term is stated: then there is no such total.
 */
export function termTotal(split: readonly PriceGroup[] | null | undefined, months: unknown): { net_cents: number; gross_cents: number } | null {
  const n = Number(months);
  if (!split || !isRecurringPrice(split) || !Number.isFinite(n) || n <= 0) return null;
  const over = (field: 'subtotal_cents' | 'total_cents') => Math.round(split.reduce(
    (sum, g) => sum + g[field] * (g.recurrence === 'month' ? n : g.recurrence === 'year' ? n / 12 : 1), 0));
  return { net_cents: over('subtotal_cents'), gross_cents: over('total_cents') };
}

/** The term and the price of the whole deal, labelled, for a page, a mail or a record. */
export function termFacts(split: readonly PriceGroup[] | null | undefined, months: unknown, money: (cents: number) => string, t: UiText): { label: string; value: string }[] {
  const term = termText(t, split, months);
  const whole = termTotal(split, months);
  if (!term || !whole) return [];
  return [
    { label: t('quote.term', 'Contract term'), value: term },
    { label: t('quote.termTotalNet', 'Total over the contract term, excl. VAT'), value: money(whole.net_cents) },
    { label: t('quote.termTotalGross', 'Total over the contract term, incl. VAT'), value: money(whole.gross_cents) },
  ];
}

/** "36 months" — only when something recurs; a one-off has no term. */
export function termText(t: UiText, split: readonly PriceGroup[] | null | undefined, months: unknown): string | null {
  const n = Number(months);
  if (!isRecurringPrice(split) || !Number.isFinite(n) || n <= 0) return null;
  return n === 1 ? t('quote.oneMonth', '1 month') : t('quote.months', '{months} months').replace('{months}', String(n));
}
