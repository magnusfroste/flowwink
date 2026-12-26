/**
 * The one dialog a deal is made and changed in (2026-12-16).
 *
 * There were two, one on the contact and one on the Deals page, and neither
 * said what "Value" meant: for a service at 24 000 kr a month the seller typed
 * 24 000, the board showed twelve times that, and the months were first asked
 * for on the quote. A deal is now priced as it is sold: lines (product,
 * quantity, price, paid once / per month / per year) and, when something
 * recurs, the contract term — with the calculation in view while typing. A
 * deal can still be only a number: take the lines away and type an estimate.
 *
 * The row derives the order value from the lines (deal_value_follows_its_lines);
 * what is shown here is the same arithmetic, `dealValue`.
 */
import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { Plus, Trash2 } from 'lucide-react';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { MoneyInput } from '@/components/ui/money-input';
import { Textarea } from '@/components/ui/textarea';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { CustomerPicker } from '@/components/admin/crm/CustomerPicker';
import { EMPTY_CUSTOMER, customerChosen, ensureCustomerLead, type CustomerChoice } from '@/lib/customer-choice';
import { useProducts, type Product } from '@/hooks/useProducts';
import { useProductVariants } from '@/hooks/useProductVariants';
import { useLeadsForPicker } from '@/hooks/useInvoices';
import { useCreateDeal, useUpdateDeal, type Deal } from '@/hooks/useDeals';
import { usePlatformFormat } from '@/hooks/usePlatformFormat';
import { dealCalculation, dealValue, type DealLine, type Recurrence } from '@/lib/recurring-value';
import { readDeliveryFields, type DeliveryField } from '@/lib/delivery-fields';
import { logger } from '@/lib/logger';

interface DealDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** The contact the deal is for, when the dialog is opened from one. Without it the dialog asks. */
  leadId?: string;
  /** The deal to change. Without it a deal is created. */
  deal?: Deal | null;
}

/** One line as it is typed. */
interface Row {
  key: string;
  /** A product's id, or '' for a line written by hand. */
  productId: string;
  /** The product's variant that is sold (Trusted Core, Gold …), or '' for none. */
  variantId: string;
  description: string;
  qty: string;
  unitPriceCents: number;
  recurrence: Recurrence;
  discountPct?: number;
  /** What is known at the order, by the product's fields with known_at "order". */
  facts: Record<string, string>;
}

const CUSTOM = 'custom';
const NO_VARIANT = 'none';
let rowSeq = 0;
const emptyRow = (): Row => ({ key: `row-${++rowSeq}`, productId: '', variantId: '', description: '', qty: '1', unitPriceCents: 0, recurrence: 'one_time', facts: {} });

const PRICE_LABEL: Record<Recurrence, string> = {
  one_time: 'Price',
  month: 'Price per month',
  year: 'Price per year',
};

const productRecurrence = (p: Product): Recurrence =>
  p.type === 'recurring' ? (p.billing_interval === 'year' ? 'year' : 'month') : 'one_time';

const rowsFromDeal = (deal: Deal): Row[] =>
  (deal.line_items ?? []).map((l) => ({
    key: `row-${++rowSeq}`,
    productId: l.product_id ?? '',
    variantId: l.variant_id ?? '',
    description: l.description ?? '',
    qty: String(l.qty ?? 1),
    unitPriceCents: l.unit_price_cents ?? 0,
    recurrence: l.recurrence === 'month' || l.recurrence === 'year' ? l.recurrence : 'one_time',
    ...(l.discount_pct ? { discountPct: l.discount_pct } : {}),
    facts: { ...(l.facts ?? {}) },
  }));

/** The product's fields that are known when it is ordered. */
const orderFields = (p: Product | undefined): DeliveryField[] =>
  readDeliveryFields(p?.delivery_fields).filter((f) => f.known_at === 'order');

/** A row that says nothing yet is not a line. */
const isBlank = (r: Row) => !r.productId && !r.description.trim() && r.unitPriceCents === 0;

export function DealDialog({ open, onOpenChange, leadId, deal }: DealDialogProps) {
  const { formatCurrency } = usePlatformFormat();
  const { data: products = [] } = useProducts({ activeOnly: true });
  const { data: leads = [] } = useLeadsForPicker();
  const queryClient = useQueryClient();
  const createDeal = useCreateDeal();
  const updateDeal = useUpdateDeal();
  const editing = !!deal;
  // What was sent to the customer is the deal: its lines are changed on the quote.
  const followsQuote = editing && deal.value_source !== 'estimate' && deal.value_source != null;

  const [customer, setCustomer] = useState<CustomerChoice>(EMPTY_CUSTOMER);
  const [rows, setRows] = useState<Row[]>([emptyRow()]);
  const [term, setTerm] = useState('');
  const [estimateCents, setEstimateCents] = useState(0);
  const [expectedClose, setExpectedClose] = useState('');
  const [notes, setNotes] = useState('');
  const [saving, setSaving] = useState(false);

  // Opened: the deal as it stands, or a blank one with one line to fill in.
  useEffect(() => {
    if (!open) return;
    setCustomer(leadId ? { mode: 'existing', leadId } : EMPTY_CUSTOMER);
    if (deal) {
      const existing = rowsFromDeal(deal);
      setRows(existing);
      setTerm(deal.term_months ? String(deal.term_months) : '');
      setEstimateCents(existing.length ? 0 : deal.value_cents ?? 0);
      setExpectedClose(deal.expected_close ?? '');
      setNotes(deal.notes ?? '');
    } else {
      setRows([emptyRow()]);
      setTerm('');
      setEstimateCents(0);
      setExpectedClose('');
      setNotes('');
    }
    // The deal is read when the dialog opens, not on every refetch behind it.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, deal?.id, leadId]);

  const currency = deal?.currency ?? null;
  const money = (cents: number) => formatCurrency(cents, currency, { minimumFractionDigits: 0 });

  const lines: DealLine[] = useMemo(() => rows.filter((r) => !isBlank(r)).map((r) => {
    const product = products.find((p) => p.id === r.productId);
    const qty = Number(r.qty.replace(',', '.'));
    return {
      description: r.description.trim() || product?.name || '',
      qty: Number.isFinite(qty) && qty > 0 ? qty : 1,
      unit_price_cents: r.unitPriceCents,
      recurrence: r.recurrence,
      ...(r.productId ? { product_id: r.productId } : {}),
      ...(r.productId && r.variantId ? { variant_id: r.variantId } : {}),
      ...(r.discountPct ? { discount_pct: r.discountPct } : {}),
      ...(() => {
        // Only the product's own order fields, and only those filled in.
        const keys = new Set(orderFields(product).map((f) => f.key));
        const facts = Object.fromEntries(Object.entries(r.facts).filter(([k, v]) => keys.has(k) && v.trim() !== '').map(([k, v]) => [k, v.trim()]));
        return r.productId && Object.keys(facts).length > 0 ? { facts } : {};
      })(),
      // A price the seller set is this customer's price, not the list's.
      ...(product && product.price_cents !== r.unitPriceCents ? { unit_price_locked: true } : {}),
    };
  }), [rows, products]);

  const recurs = lines.some((l) => l.recurrence === 'month' || l.recurrence === 'year');
  const termMonths = (() => {
    const n = Number(term);
    return recurs && Number.isInteger(n) && n > 0 ? n : null;
  })();
  const value = dealValue({ line_items: lines, term_months: termMonths, value_cents: estimateCents }, 'tcv');
  const calculation = dealCalculation(value, money);

  const setRow = (key: string, patch: Partial<Row>) =>
    setRows((prev) => prev.map((r) => (r.key === key ? { ...r, ...patch } : r)));

  const pickProduct = (key: string, id: string) => {
    if (id === CUSTOM) {
      setRow(key, { productId: '', variantId: '', facts: {} });
      return;
    }
    const product = products.find((p) => p.id === id);
    if (!product) return;
    const recurrence = productRecurrence(product);
    setRow(key, { productId: id, variantId: '', facts: {}, description: product.name, unitPriceCents: product.price_cents, recurrence });
    // The product's usual term is the starting point, never an overwrite.
    if (recurrence !== 'one_time' && product.default_term_months && term.trim() === '') {
      setTerm(String(product.default_term_months));
    }
  };

  // A priced line has to say what it is: the quote and the agreement print it.
  const unnamed = rows.some((r) => !isBlank(r) && !r.productId && !r.description.trim());
  const canSave = (editing || customerChosen(customer)) && !saving && !unnamed;

  const handleSave = async () => {
    if (!canSave) return;
    setSaving(true);
    try {
      const shared = {
        expected_close: expectedClose || null,
        notes: notes.trim() || null,
      };
      const priced = lines.length
        ? { line_items: lines, term_months: termMonths, value_cents: 0 }
        : { line_items: [] as DealLine[], term_months: null, value_cents: estimateCents };
      if (deal) {
        await updateDeal.mutateAsync({ id: deal.id, ...shared, ...(followsQuote ? {} : priced) });
      } else {
        let resolvedLeadId: string;
        try {
          const made = await ensureCustomerLead(customer, 'a new deal');
          resolvedLeadId = made.leadId;
          if (made.created) {
            queryClient.invalidateQueries({ queryKey: ['leads'] });
            queryClient.invalidateQueries({ queryKey: ['leads-picker'] });
          }
        } catch (error) {
          logger.error('Could not save the new customer:', error);
          toast.error('Could not save the new customer');
          return;
        }
        await createDeal.mutateAsync({ lead_id: resolvedLeadId, ...shared, ...priced });
      }
      onOpenChange(false);
    } catch (error) {
      // The mutation has told the person; the dialog stays open with what they typed.
      logger.warn('Deal was not saved:', error);
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      {/* The lines scroll; the sum and the buttons stay in view while typing. */}
      <DialogContent className="flex max-h-[90vh] flex-col overflow-hidden sm:max-w-[640px]" data-testid="deal-dialog">
        <DialogHeader>
          <DialogTitle>{editing ? 'Edit deal' : 'New deal'}</DialogTitle>
          <DialogDescription>
            What is being sold, and for how long. The pipeline is counted from this.
          </DialogDescription>
        </DialogHeader>

        <div className="-mx-1 min-h-0 flex-1 space-y-5 overflow-y-auto px-1">
          {!editing && !leadId && <CustomerPicker leads={leads} value={customer} onChange={setCustomer} made="the deal" />}

          {followsQuote ? (
            <div className="rounded-md border bg-muted/40 p-3 text-sm" data-testid="deal-follows-quote">
              {deal.value_source === 'signed' ? (
                <p>
                  The lines and the term are what the customer signed
                  {deal.value_quote_id && (
                    <> — <Link to={`/admin/quotes/${deal.value_quote_id}`} className="text-primary hover:underline">open the quote</Link> to read them</>
                  )}
                  .
                </p>
              ) : (
                deal.value_quote_id ? (
                  <p>
                    The lines and the term follow the quote the customer was sent
                    {' — '}<Link to={`/admin/quotes/${deal.value_quote_id}`} className="text-primary hover:underline">open the quote</Link> to change them.
                  </p>
                ) : (
                  // No quote: an agreement drafted straight from the deal is out for signature.
                  <p>
                    The lines and the term are what the customer was sent to sign. They are the agreement's: withdraw it to change them.
                  </p>
                )
              )}
              <ul className="mt-2 space-y-0.5 text-muted-foreground">
                {dealCalculation(dealValue(deal, 'tcv'), money).map((line) => <li key={line}>{line}</li>)}
              </ul>
            </div>
          ) : (
            <div className="space-y-3">
              {rows.map((row, index) => {
                const product = products.find((p) => p.id === row.productId);
                return (
                  <div key={row.key} className="space-y-2 rounded-md border p-3" data-testid="deal-line">
                    <div className="flex items-end gap-2">
                      <div className="min-w-0 flex-1 space-y-1.5">
                        <Label htmlFor={`${row.key}-product`}>{index === 0 ? 'Product' : `Product ${index + 1}`}</Label>
                        <Select value={row.productId || CUSTOM} onValueChange={(v) => pickProduct(row.key, v)}>
                          <SelectTrigger id={`${row.key}-product`} data-testid="deal-line-product">
                            <SelectValue placeholder="Select product…" />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value={CUSTOM}>Written by hand (no product)</SelectItem>
                            {products.map((p) => (
                              <SelectItem key={p.id} value={p.id}>
                                {p.name}
                                {p.price_cents > 0 && <> — {formatCurrency(p.price_cents, p.currency, { minimumFractionDigits: 0 })}{productRecurrence(p) === 'month' ? '/mo' : productRecurrence(p) === 'year' ? '/yr' : ''}</>}
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      </div>
                      <Button
                        type="button" variant="ghost" size="icon" className="shrink-0"
                        onClick={() => setRows((prev) => prev.filter((r) => r.key !== row.key))}
                        aria-label="Remove line"
                      >
                        <Trash2 className="h-4 w-4" />
                      </Button>
                    </div>
                    {product && (
                      <VariantPicker
                        product={product}
                        row={row}
                        money={money}
                        onPick={(variantId, label, deltaCents) => setRow(row.key, {
                          variantId,
                          description: label ? `${product.name} – ${label}` : product.name,
                          unitPriceCents: product.price_cents + deltaCents,
                        })}
                      />
                    )}
                    {product && orderFields(product).length > 0 && (
                      <OrderFacts
                        fields={orderFields(product)}
                        row={row}
                        onChange={(facts) => setRow(row.key, { facts })}
                      />
                    )}
                    {!product && (
                      <Input
                        value={row.description}
                        onChange={(e) => setRow(row.key, { description: e.target.value })}
                        placeholder="What is being sold"
                        aria-label="Description"
                        data-testid="deal-line-description"
                      />
                    )}
                    <div className="grid grid-cols-[5rem_1fr_9rem] gap-2">
                      <div className="space-y-1.5">
                        <Label htmlFor={`${row.key}-qty`} className="text-xs text-muted-foreground">Quantity</Label>
                        <Input
                          id={`${row.key}-qty`} inputMode="decimal" value={row.qty}
                          onChange={(e) => setRow(row.key, { qty: e.target.value })}
                          data-testid="deal-line-qty"
                        />
                      </div>
                      <div className="space-y-1.5">
                        <Label htmlFor={`${row.key}-price`} className="text-xs text-muted-foreground">{PRICE_LABEL[row.recurrence]}</Label>
                        <MoneyInput
                          id={`${row.key}-price`} value={row.unitPriceCents}
                          onChange={(c) => setRow(row.key, { unitPriceCents: c })}
                          placeholder="0" data-testid="deal-line-price"
                        />
                      </div>
                      <div className="space-y-1.5">
                        <Label htmlFor={`${row.key}-billing`} className="text-xs text-muted-foreground">Billing</Label>
                        <Select value={row.recurrence} onValueChange={(v) => setRow(row.key, { recurrence: v as Recurrence })}>
                          <SelectTrigger id={`${row.key}-billing`} data-testid="deal-line-billing"><SelectValue /></SelectTrigger>
                          <SelectContent>
                            <SelectItem value="one_time">Once</SelectItem>
                            <SelectItem value="month">Per month</SelectItem>
                            <SelectItem value="year">Per year</SelectItem>
                          </SelectContent>
                        </Select>
                      </div>
                    </div>
                  </div>
                );
              })}

              <div className="flex flex-wrap items-center gap-2">
                <Button type="button" variant="outline" size="sm" onClick={() => setRows((prev) => [...prev, emptyRow()])} data-testid="deal-add-line">
                  <Plus className="mr-1 h-4 w-4" /> Add line
                </Button>
                {rows.length > 0 && (
                  <Button type="button" variant="ghost" size="sm" className="text-muted-foreground" onClick={() => setRows([])}>
                    Only an estimated value
                  </Button>
                )}
              </div>

              {rows.length === 0 && (
                <div className="space-y-1.5">
                  <Label htmlFor="deal-estimate">Estimated value</Label>
                  <MoneyInput id="deal-estimate" value={estimateCents} onChange={setEstimateCents} placeholder="0" data-testid="deal-estimate" />
                  <p className="text-xs text-muted-foreground">
                    The whole order, excl. VAT. Add lines when you know what is being sold.
                  </p>
                </div>
              )}

              {recurs && (
                <div className="space-y-1.5">
                  <Label htmlFor="deal-term">Contract term (months)</Label>
                  <Input
                    id="deal-term" type="number" min={1} step={1} className="w-32"
                    value={term} onChange={(e) => setTerm(e.target.value)} placeholder="36"
                    data-testid="deal-term"
                  />
                </div>
              )}
            </div>
          )}

          <div className="space-y-1.5">
            <Label htmlFor="deal-expected-close">Expected close date</Label>
            <Input id="deal-expected-close" type="date" className="w-48" value={expectedClose} onChange={(e) => setExpectedClose(e.target.value)} />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="deal-notes">Notes</Label>
            <Textarea id="deal-notes" rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Details about the deal…" />
          </div>
        </div>

        {!followsQuote && calculation.length > 0 && (
          <div className="rounded-md bg-muted/50 px-3 py-2 text-sm" data-testid="deal-calculation">
            {calculation.map((line, i) => (
              <p key={line} className={i === calculation.length - 1 ? 'font-medium' : 'text-muted-foreground'}>{line}</p>
            ))}
            <p className="mt-1 text-xs text-muted-foreground">Excl. VAT.</p>
          </div>
        )}

        <DialogFooter>
          {unnamed && <p className="mr-auto self-center text-xs text-muted-foreground">Say what each priced line is, or choose a product.</p>}
          <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>Cancel</Button>
          <Button type="button" onClick={handleSave} disabled={!canSave} data-testid="deal-save">
            {saving ? 'Saving…' : editing ? 'Save' : 'Create deal'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/**
 * Which of the product's variants is sold (2026-12-25). A deal line that named
 * only the product lost it: the quote, the agreement and the service carry a
 * variant, and a deal had nowhere to keep one. Drawn only for a product that
 * has variants; the price is the product's plus the variant's difference.
 */
function VariantPicker({ product, row, money, onPick }: {
  product: Product;
  row: Row;
  money: (cents: number) => string;
  onPick: (variantId: string, label: string, deltaCents: number) => void;
}) {
  const { data } = useProductVariants(product.id);
  const variants = data?.variants ?? [];
  if (variants.length === 0) return null;
  return (
    <div className="space-y-1.5">
      <Label htmlFor={`${row.key}-variant`} className="text-xs text-muted-foreground">Variant</Label>
      <Select
        value={row.variantId || NO_VARIANT}
        onValueChange={(v) => {
          const variant = variants.find((x) => x.id === v);
          onPick(variant?.id ?? '', variant?.label ?? '', variant?.priceDeltaCents ?? 0);
        }}
      >
        <SelectTrigger id={`${row.key}-variant`} data-testid="deal-line-variant">
          <SelectValue placeholder="Select variant…" />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value={NO_VARIANT}>No variant chosen</SelectItem>
          {variants.map((v) => (
            <SelectItem key={v.id} value={v.id}>
              {v.label}
              {v.priceDeltaCents !== 0 && <> ({v.priceDeltaCents > 0 ? '+' : '−'}{money(Math.abs(v.priceDeltaCents))})</>}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  );
}

/**
 * What the product says is known when it is ordered (2026-12-25): a hand-over
 * point, a site, a model. Asked here, the agreement prints it and the service
 * starts with it, so nobody types it into the text and again at delivery.
 * Values are checked by the database by their type.
 */
function OrderFacts({ fields, row, onChange }: {
  fields: DeliveryField[];
  row: Row;
  onChange: (facts: Record<string, string>) => void;
}) {
  const set = (key: string, value: string) => onChange({ ...row.facts, [key]: value });
  return (
    <div className="grid gap-2 sm:grid-cols-2" data-testid="deal-line-facts">
      {fields.map((f) => (
        <div key={f.key} className="space-y-1.5">
          <Label htmlFor={`${row.key}-fact-${f.key}`} className="text-xs text-muted-foreground">
            {f.label}{f.required ? ' *' : ''}
          </Label>
          {f.type === 'choice' ? (
            <Select value={row.facts[f.key] || NO_VARIANT} onValueChange={(v) => set(f.key, v === NO_VARIANT ? '' : v)}>
              <SelectTrigger id={`${row.key}-fact-${f.key}`}>
                <SelectValue placeholder="Not decided" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value={NO_VARIANT}>Not decided</SelectItem>
                {(f.options ?? []).map((o) => <SelectItem key={o} value={o}>{o}</SelectItem>)}
              </SelectContent>
            </Select>
          ) : (
            <Input
              id={`${row.key}-fact-${f.key}`}
              type={f.type === 'date' ? 'date' : f.type === 'number' ? 'number' : 'text'}
              value={row.facts[f.key] ?? ''}
              onChange={(e) => set(f.key, e.target.value)}
              placeholder={f.required ? 'Needed before the agreement is sent' : 'Optional'}
            />
          )}
        </div>
      ))}
    </div>
  );
}
