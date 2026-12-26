/**
 * Recurring value — the derivations that turn dimensioned quote lines into the
 * named rollups. Pure functions of the line facts; nothing here is ever typed in
 * by a user. See docs/architecture/recurring-value-model.md.
 *
 * A price is (amount, cadence, term). One-time is the degenerate case where
 * cadence = once and term = 1, so MRR = 0 and TCV = the amount — which is why a
 * pure product quote collapses to the plain total and this module stays silent.
 */

export type Recurrence = 'one_time' | 'month' | 'year';

/** The subset of a quote line these derivations need. */
export interface RecurringLineInput {
  qty: number;
  unit_price_cents: number;
  discount_pct?: number | null;
  /** undefined/null is treated as one_time (the degenerate case). */
  recurrence?: Recurrence | null;
  /** per-line binding term; falls back to the quote's default term. */
  term_months?: number | null;
}

export interface RecurringRollup {
  /** Σ effective amount of the one-time lines. */
  oneTimeCents: number;
  /** Monthly recurring revenue — Σ recurring lines normalised to a month. */
  mrrCents: number;
  /** Annual recurring revenue — mrr × 12. */
  arrCents: number;
  /** Total contract value — one-time + Σ(monthly × term) over each line's term. */
  tcvCents: number;
  /** Are there any recurring lines at all? Drives whether the UI shows this. */
  hasRecurring: boolean;
  /** True when a recurring line has no term (line or quote default) — TCV is
   *  then understated and the UI should prompt for a binding term. */
  termMissing: boolean;
}

/** qty × unit price × (1 − discount), rounded to whole cents. */
export function effectiveCents(line: RecurringLineInput): number {
  const disc = 1 - (line.discount_pct ?? 0) / 100;
  return Math.round(line.qty * line.unit_price_cents * disc);
}

/** The line's amount expressed per month (0 for one-time). */
export function monthlyCents(line: RecurringLineInput): number {
  const eff = effectiveCents(line);
  switch (line.recurrence) {
    case 'month': return eff;
    case 'year': return Math.round(eff / 12);
    default: return 0; // one_time or unset
  }
}

const isRecurring = (r?: Recurrence | null): r is 'month' | 'year' =>
  r === 'month' || r === 'year';

/**
 * Roll a set of lines up to { one-time, MRR, ARR, TCV }. `defaultTermMonths` is
 * the quote-level binding term used for any recurring line without its own.
 */
export function computeRecurringRollup(
  lines: RecurringLineInput[],
  defaultTermMonths?: number | null,
): RecurringRollup {
  let oneTimeCents = 0;
  let mrrCents = 0;
  let tcvCents = 0;
  let hasRecurring = false;
  let termMissing = false;

  for (const line of lines) {
    if (isRecurring(line.recurrence)) {
      hasRecurring = true;
      const monthly = monthlyCents(line);
      mrrCents += monthly;
      const term = line.term_months ?? defaultTermMonths ?? null;
      if (term == null) termMissing = true;
      tcvCents += monthly * (term ?? 0);
    } else {
      const eff = effectiveCents(line);
      oneTimeCents += eff;
      tcvCents += eff; // a one-time line contributes its face value to TCV
    }
  }

  return {
    oneTimeCents,
    mrrCents,
    arrCents: mrrCents * 12,
    tcvCents,
    hasRecurring,
    termMissing,
  };
}

// ── the deal's value ────────────────────────────────────────────────────────

/** Which derived figure headlines a recurring deal. Site-configurable
 *  (sales_pipeline.deal_value_basis) — data, not a code branch. */
export type DealValueBasis = 'per_period' | 'arr' | 'tcv';

/** A line as a deal keeps it: the quote's line shape (deals.line_items). */
export interface DealLine extends RecurringLineInput {
  description?: string | null;
  product_id?: string | null;
  /** The product's variant that is sold; kept with the line to the quote, agreement and service. */
  variant_id?: string | null;
  /** What is known at the order: {field key: value} for the product's order fields. */
  facts?: Record<string, string> | null;
  unit_price_locked?: boolean;
}

/** The minimal product facts a deal without stored lines is read through. */
export interface DealProductFacts {
  type?: 'one_time' | 'recurring' | null;
  billing_interval?: 'month' | 'year' | null;
  default_term_months?: number | null;
}

/** What `dealValue` reads off a deal. */
export interface DealValueInput {
  /** The order value while the deal has lines; the typed estimate without. */
  value_cents?: number | null;
  line_items?: DealLine[] | null;
  term_months?: number | null;
  /** Only read when the row carries no `line_items` at all (a database that has
   *  not taken the lines yet): the deal is then its product at value_cents per period. */
  product?: DealProductFacts | null;
}

export interface DealValue {
  /** The headline amount, in the configured basis. */
  cents: number;
  /** What the headline is: '' for a plain amount, '/mo', '/yr', 'ARR',
   *  'first year' (ARR plus the one-time lines) or 'TCV'. */
  suffix: string;
  /** The recurring price as context under a rolled-up headline; null when the
   *  headline already is that price or nothing recurs. */
  secondaryCents: number | null;
  secondarySuffix: string;
  /** The contract term, when something recurs and it is known. */
  termMonths: number | null;
  /** Σ one-time lines. */
  oneTimeCents: number;
  /** Σ recurring lines per month. */
  monthlyCents: number;
  /** monthly × 12. */
  yearlyCents: number;
  /** The whole order: one-time + monthly × term (twelve months where no term
   *  is stated) — what deals.value_cents holds while the deal has lines. */
  orderValueCents: number;
  /** True when the term is not known and the order value assumes twelve months. */
  termAssumed: boolean;
  hasRecurring: boolean;
  /** Does the deal say what is being sold, or is it only an estimate? */
  hasLines: boolean;
}

/** The lines a deal is read through: its own, or — on a row that carries none
 *  at all — its product at value_cents per period. */
export function dealLines(deal: DealValueInput): DealLine[] {
  if (Array.isArray(deal.line_items)) return deal.line_items;
  if (!deal.product) return [];
  const recurring = deal.product.type === 'recurring';
  return [{
    qty: 1,
    unit_price_cents: deal.value_cents ?? 0,
    recurrence: recurring ? (deal.product.billing_interval === 'year' ? 'year' : 'month') : 'one_time',
  }];
}

/**
 * What a deal is worth, and what the figure IS. One reader for every place a
 * deal's value is shown or summed: the lines and the term decide; a deal
 * without lines is the plain amount somebody typed.
 *
 *   per_period  the recurring price per month (per year when every recurring
 *               line is yearly)
 *   arr         a year of it: one-time lines + 12 × monthly
 *   tcv         the order value over the term; without a term, the year
 */
export function dealValue(deal: DealValueInput, basis: DealValueBasis): DealValue {
  const lines = dealLines(deal);
  const stored = deal.value_cents ?? 0;
  const term = deal.term_months
    ?? (Array.isArray(deal.line_items) ? null : deal.product?.default_term_months ?? null);
  const plain: DealValue = {
    cents: stored, suffix: '', secondaryCents: null, secondarySuffix: '', termMonths: null,
    oneTimeCents: stored, monthlyCents: 0, yearlyCents: 0, orderValueCents: stored,
    termAssumed: false, hasRecurring: false, hasLines: lines.length > 0,
  };
  if (lines.length === 0) return plain;

  const r = computeRecurringRollup(lines, term);
  if (!r.hasRecurring) {
    return { ...plain, cents: r.oneTimeCents, oneTimeCents: r.oneTimeCents, orderValueCents: r.oneTimeCents };
  }
  const orderValueCents = r.termMissing ? computeRecurringRollup(lines, term ?? 12).tcvCents : r.tcvCents;
  const allYearly = lines.every((l) => l.recurrence !== 'month');
  const period = allYearly
    ? { cents: r.arrCents, suffix: '/yr' }
    : { cents: r.mrrCents, suffix: '/mo' };
  const base = {
    termMonths: term ?? null,
    oneTimeCents: r.oneTimeCents, monthlyCents: r.mrrCents, yearlyCents: r.arrCents,
    orderValueCents, termAssumed: r.termMissing, hasRecurring: true, hasLines: true,
  };
  const year = {
    cents: r.oneTimeCents + r.arrCents,
    suffix: r.oneTimeCents > 0 ? 'first year' : 'ARR',
    secondaryCents: period.cents, secondarySuffix: period.suffix,
  };
  if (basis === 'per_period') {
    return { ...base, cents: period.cents, suffix: period.suffix, secondaryCents: null, secondarySuffix: '' };
  }
  // Without a term the order value is unknowable — the year rather than a guess.
  if (basis === 'tcv' && !r.termMissing) {
    return { ...base, cents: r.tcvCents, suffix: 'TCV', secondaryCents: period.cents, secondarySuffix: period.suffix };
  }
  return { ...base, ...year };
}

/**
 * The context line under a deal's amount: "24 000 kr/mo · 36 months" — the
 * price per period (unless the headline already is it), what is paid once, and
 * the term. Null for a deal that is one plain amount.
 */
export function dealValueContext(v: DealValue, money: (cents: number) => string): string | null {
  if (!v.hasRecurring) return null;
  const parts: string[] = [];
  if (v.secondaryCents != null) parts.push(`${money(v.secondaryCents)}${v.secondarySuffix}`);
  if (v.oneTimeCents > 0) parts.push(`${money(v.oneTimeCents)} once`);
  if (v.termMonths) parts.push(v.termMonths === 1 ? '1 month' : `${v.termMonths} months`);
  return parts.length ? parts.join(' · ') : null;
}

/**
 * The calculation a seller is shown while pricing a deal, one sentence per
 * fact: "24 000 kr per month × 36 months = 864 000 kr", what is paid once, the
 * order value and the yearly figure. Empty for a deal with nothing recurring
 * and one line (the amount speaks for itself).
 */
export function dealCalculation(v: DealValue, money: (cents: number) => string): string[] {
  if (!v.hasLines) return [];
  if (!v.hasRecurring) return [`Order value ${money(v.orderValueCents)}`];
  const months = v.termMonths ?? 12;
  const out = [
    `${money(v.monthlyCents)} per month × ${months} months = ${money(v.monthlyCents * months)}`
      + (v.termAssumed ? ' (no term stated: counted as twelve months)' : ''),
  ];
  if (v.oneTimeCents > 0) out.push(`${money(v.oneTimeCents)} once`);
  out.push(`Order value ${money(v.orderValueCents)} · ${money(v.yearlyCents)} per year`);
  return out;
}

/** "Internet Services +1": what a deal sells, in the space a card has. */
export function dealProductsLabel(deal: { line_items?: DealLine[] | null }, fallback?: string | null): string | null {
  const named = (deal.line_items ?? []).map((l) => (l.description ?? '').trim()).filter(Boolean);
  if (named.length === 0) return fallback?.trim() || null;
  return named.length === 1 ? named[0] : `${named[0]} +${named.length - 1}`;
}

// ── quote → contract inheritance ────────────────────────────────────────────

export interface ContractBillingSeed {
  billing_amount_cents: number;
  billing_interval: 'month' | 'year';
}

/**
 * What the agreement should bill, derived from the quote's recurring lines.
 * If every recurring line shares one cadence, bill the per-period sum in that
 * cadence (10 000/mo stays 10 000/mo). Mixed cadences normalise to monthly —
 * the only honest common denominator. One-time lines are NOT part of the
 * recurring billing (they belong on the first invoice). Null when nothing recurs.
 */
export function deriveContractBilling(lines: RecurringLineInput[]): ContractBillingSeed | null {
  const recurring = lines.filter((l) => l.recurrence === 'month' || l.recurrence === 'year');
  if (recurring.length === 0) return null;
  const cadences = new Set(recurring.map((l) => l.recurrence));
  if (cadences.size === 1) {
    const interval = recurring[0].recurrence as 'month' | 'year';
    const amount = recurring.reduce((sum, l) => sum + effectiveCents(l), 0);
    return { billing_amount_cents: amount, billing_interval: interval };
  }
  const monthly = recurring.reduce((sum, l) => sum + monthlyCents(l), 0);
  return { billing_amount_cents: monthly, billing_interval: 'month' };
}
