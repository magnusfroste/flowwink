/**
 * One quote — /admin/quotes/:id.
 *
 * On the contact's pattern (docs/contributing/admin-surfaces.md, "Two panels
 * on a record", 2026-12-14): the middle is what the customer reads — the
 * title, ONE line (number, to whom, where it stands, valid until, total), the
 * introduction, the lines, totals, the recurring value, valid until and the
 * terms — with Save changes under them. The Activity panel (open by default)
 * is what happened: the timeline (sent, opened, accepted …), the revisions and
 * what the agents changed. The side panel (closed) is what we keep beside it:
 * prepayment and internal notes, files, and Ask. Top right is the next step
 * (Send to Customer on a draft, Send Reminder once it is out, the
 * follow-through once accepted), Share and the two panels; the quote's number
 * in the breadcrumb is its menu (approval, the status steps; delete last).
 * It replaces the sheet over the list; every action of the sheet is here, and
 * the nightly staff path still writes #quote-title, #quote-intro, the lines and
 * #quote-terms, then presses Save changes and Send to Customer.
 */
import { useState, useEffect, useCallback, useMemo } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Skeleton } from '@/components/ui/skeleton';
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { Activity, Trash2, Plus, PanelRight, Share, Repeat } from 'lucide-react';
import { AdminLayout } from '@/components/admin/AdminLayout';
import { TitleField } from '@/components/admin/TitleField';
import { SidePanel, type SidePanelSection } from '@/components/admin/side-panel/SidePanel';
import { RecordTitleMenu } from '@/components/admin/side-panel/RecordTitleMenu';
import { AgentWorkList } from '@/components/admin/crm/RecordAgentWork';
import { QuoteTimeline } from '@/components/admin/quotes/QuoteTimeline';
import { ReadingColumn } from '@/components/admin/side-panel/ReadingColumn';
import { AskTab } from '@/components/admin/side-panel/AskTab';
import { useSidePanelState } from '@/hooks/useSidePanelState';
import { useAuth } from '@/hooks/useAuth';
import { useIsModuleEnabled } from '@/hooks/useModules';
import { cn } from '@/lib/utils';
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from '@/components/ui/select';
import { computeInvoiceTotals, type InvoiceLineItem } from '@/hooks/useInvoices';
import { useProducts } from '@/hooks/useProducts';
import { useVariantChoices } from '@/hooks/useProductVariants';
import { pricePeriod } from '@/lib/price-period';
import { computeRecurringRollup, deriveContractBilling } from '@/lib/recurring-value';
import {
  useQuote, useQuoteItems, useUpdateQuote, useDeleteQuote, useConvertQuoteToInvoice,
  getQuoteCustomerName, getQuoteCustomerEmail, getQuoteCompanyName, getQuoteCounterparty,
  type QuoteStatus,
} from '@/hooks/useQuotes';
import { decideQuoteSave, resolveQuoteLines } from '@/lib/quote-lines';
import { useRequestQuoteApproval, useSendQuote, useSendQuoteReminder, publicQuoteUrl } from '@/hooks/useQuoteWorkflow';
import { useQuoteProcessSettings } from '@/hooks/useSiteSettings';
import { usePlatformFormat } from '@/hooks/usePlatformFormat';
import { NewContractDialog } from '@/components/admin/contracts/NewContractDialog';
import { QuoteAttachmentsPanel } from '@/components/admin/quotes/QuoteAttachmentsPanel';
import { QuoteRevisionsPanel } from '@/components/admin/quotes/QuoteRevisionsPanel';
import { toast } from 'sonner';
import { liveFormat } from '@/lib/live-format';
import { confirmAction } from "@/lib/confirm-action";

/** Two panels beside the quote only on a window this wide; below, one at a time. */
const BOTH_FIT = 1600;

type QuoteUpdate = Parameters<ReturnType<typeof useUpdateQuote>['mutate']>[0];

const STATUS_ACTIONS: Record<QuoteStatus, { label: string; next: QuoteStatus; destructive?: boolean }[]> = {
  draft: [
    { label: 'Mark as Sent', next: 'sent' },
    { label: 'Reject', next: 'rejected', destructive: true },
  ],
  sent: [
    { label: 'Accept', next: 'accepted' },
    { label: 'Reject', next: 'rejected', destructive: true },
  ],
  accepted: [],
  rejected: [{ label: 'Revert to Draft', next: 'draft' }],
  expired: [{ label: 'Revert to Draft', next: 'draft' }],
};

/** What the price on a line is, by how the line is billed — the words of the deal's dialog. */
const LINE_PRICE_LABEL: Record<string, string> = { one_time: 'Price', month: 'Price per month', year: 'Price per year' };
const STATUS_WORDS: Record<string, string> = {
  draft: 'Draft',
  pending_approval: 'Awaiting approval',
  sent: 'Sent',
  accepted: 'Accepted',
  rejected: 'Rejected',
  expired: 'Expired',
};

export default function QuoteDetailPage() {
  const { id: quoteId } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { isWriter } = useAuth();
  // Activity (what happened) open by default, details (what we keep beside
  // it) closed — the details keep the old 'quote' key, so a choice holds.
  const panel = useSidePanelState('quote-activity', 'timeline', true);
  const detailsPanel = useSidePanelState('quote', 'details');
  // Both remembered open, then the window shrank: keep the Activity panel.
  useEffect(() => {
    if (panel.open && detailsPanel.open && window.innerWidth < BOTH_FIT) detailsPanel.setOpen(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  // The page is Invoicing's (its nav item); the revision history is the Quotes
  // module's own table, so its tab asks whether that module is on.
  const quotesOn = useIsModuleEnabled('quotes');
  const { data: quote, isLoading } = useQuote(quoteId || undefined);
  // The lines may live in `quote_items` (agent/API path) instead of the
  // quotes.line_items JSONB this panel has always edited. Read that store too:
  // a Save that never loaded the real lines must not be allowed to rewrite the
  // totals. See src/lib/quote-lines.ts.
  const { data: quoteItemRows, isSuccess: itemsRead } = useQuoteItems(quoteId || undefined);
  const updateQuote = useUpdateQuote();
  const deleteQuote = useDeleteQuote();
  const convertToInvoice = useConvertQuoteToInvoice();
  const [contractOpen, setContractOpen] = useState(false);
  // The deal's next step lands here with the agreement dialog open
  // (?draft=agreement): once, so a reload or closing it does not reopen it.
  const [searchParams, setSearchParams] = useSearchParams();
  const wantsAgreement = searchParams.get('draft') === 'agreement';
  // The instance's accept model decides which follow-through is primary here:
  // contract mode leads with the agreement, invoice mode with Quote-to-Cash.
  const { data: quoteProcess } = useQuoteProcessSettings();
  const contractFirst = quoteProcess?.accept_behavior === 'contract';
  const requestApproval = useRequestQuoteApproval();
  const sendQuote = useSendQuote();
  const sendReminder = useSendQuoteReminder();

  const [lineItems, setLineItems] = useState<InvoiceLineItem[]>([]);
  /** How many lines were actually LOADED for this quote (before any editing).
   *  Zero-because-nothing-was-there and zero-because-the-user-deleted-them are
   *  different facts, and only the second one may be saved as a zero. */
  const [loadedLineCount, setLoadedLineCount] = useState<number | null>(null);
  // The dialog takes what it is opened with: the term gives the agreement its
  // dates and its value, the lines its fee. Opened when only the quote's row
  // had arrived (2026-12-17), it showed one month's total as the agreement's
  // value and no dates, and the services it started carried no commitment. So
  // it opens when the lines and the term are in the form, not before.
  const formSeeded = loadedLineCount !== null;
  useEffect(() => {
    if (!wantsAgreement || quote?.status !== 'accepted' || !formSeeded) return;
    setContractOpen(true);
    setSearchParams((p) => { p.delete('draft'); return p; }, { replace: true });
  }, [wantsAgreement, quote?.status, formSeeded, setSearchParams]);
  const [taxRate, setTaxRate] = useState(0.25);
  const [notes, setNotes] = useState('');
  // What the customer reads on the quote page: what the offer is, a few words
  // before the lines, and the terms they accept. A person could not write any
  // of the three here until 2026-11-17 — only an agent could (manage_quote).
  const [title, setTitle] = useState('');
  const [introText, setIntroText] = useState('');
  const [termsText, setTermsText] = useState('');
  const [validUntil, setValidUntil] = useState('');
  const [prepaymentPct, setPrepaymentPct] = useState('');
  const [defaultTerm, setDefaultTerm] = useState('');

  const { data: products = [] } = useProducts();
  const { data: variantChoices } = useVariantChoices();

  const resolvedLines = useMemo(
    () => resolveQuoteLines({
      itemsLoaded: !!quoteId && itemsRead,
      itemRows: quoteItemRows,
      jsonbLines: quote?.line_items,
    }),
    [quoteId, itemsRead, quoteItemRows, quote?.line_items],
  );
  const linesEditable = resolvedLines.editable;

  useEffect(() => {
    if (!quote) return;
    // Never seed the form from a half-read: an empty list here would look
    // exactly like a quote with no lines, and Save would believe it.
    if (resolvedLines.origin === 'unknown') return;
    setLineItems(resolvedLines.items);
    setLoadedLineCount(resolvedLines.items.length);
    setTaxRate(quote.tax_rate);
    setNotes(quote.notes || '');
    setTitle(quote.title || '');
    setIntroText(quote.intro_text || '');
    setTermsText(quote.terms_text || '');
    setValidUntil(quote.valid_until || '');
    setPrepaymentPct(quote.prepayment_pct != null ? String(quote.prepayment_pct) : '');
    setDefaultTerm(quote.default_term_months != null ? String(quote.default_term_months) : '');
  }, [quote, resolvedLines]);

  // Totals are only ours to compute when the lines are ours to edit. For a
  // quote whose lines live in `quote_items` the header totals are maintained by
  // the recalc_quote_totals trigger — show those, don't invent new ones.
  const totals = useMemo(
    () => (linesEditable
      ? computeInvoiceTotals(lineItems, taxRate)
      : {
          subtotal_cents: quote?.subtotal_cents ?? 0,
          tax_cents: quote?.tax_cents ?? 0,
          total_cents: quote?.total_cents ?? 0,
        }),
    [linesEditable, lineItems, taxRate, quote?.subtotal_cents, quote?.tax_cents, quote?.total_cents],
  );
  // Derived recurring rollup — silent for a pure one-time quote (the degenerate
  // case where every line is one_time). See recurring-value-model.md.
  const termMonths = defaultTerm.trim() === '' ? null : Number(defaultTerm);
  const rollup = computeRecurringRollup(lineItems, termMonths);

  const { formatCurrency, formatDate } = usePlatformFormat();

  const formatAmount = (cents: number) => formatCurrency(cents, quote?.currency);

  const handleSave = useCallback(() => {
    if (!quote) return;
    const pct = prepaymentPct.trim() === '' ? null : Number(prepaymentPct);
    if (pct !== null && (!Number.isFinite(pct) || pct < 1 || pct > 100)) {
      toast.error('Prepayment % must be between 1 and 100 (leave empty for full amount)');
      return;
    }
    // A Save must never delete lines it never loaded. This is the whole reason
    // the guard exists: an agent-written quote kept its lines in `quote_items`,
    // this panel loaded the empty JSONB column, recomputed 0 and wrote it back —
    // 2 247,50 kr became 0 kr with nothing edited.
    const decision = decideQuoteSave({
      origin: resolvedLines.origin,
      editedLineCount: lineItems.length,
      loadedLineCount: loadedLineCount ?? 0,
      currentTotalCents: quote.total_cents ?? 0,
    });
    if (!decision.allowed) {
      toast.error(decision.reason);
      return;
    }

    const payload: Record<string, unknown> = {
      id: quote.id,
      notes: notes || null,
      title: title.trim() || null,
      intro_text: introText.trim() || null,
      terms_text: termsText.trim() || null,
      valid_until: validUntil || null,
      prepayment_pct: pct,
      default_term_months: termMonths != null && Number.isFinite(termMonths) && termMonths > 0
        ? Math.round(termMonths) : null,
    };
    if (decision.writeLines) {
      payload.line_items = lineItems;
      payload.tax_rate = taxRate;
      Object.assign(payload, totals);
    } else {
      // Lines and totals belong to another store — say so instead of pretending
      // the save covered them.
      toast.warning(decision.reason);
    }
    updateQuote.mutate(payload as QuoteUpdate);
  }, [quote, lineItems, loadedLineCount, resolvedLines, taxRate, notes, title, introText, termsText, validUntil, prepaymentPct, termMonths, totals, updateQuote]);

  const handleStatusChange = (next: QuoteStatus) => {
    if (!quote) return;
    const extra: Record<string, string> = {};
    if (next === 'sent') extra.sent_at = new Date().toISOString();
    if (next === 'accepted') extra.accepted_at = new Date().toISOString();
    if (next === 'rejected') extra.rejected_at = new Date().toISOString();
    updateQuote.mutate({ id: quote.id, status: next, ...extra });
  };

  const handleConvert = () => {
    if (!quote) return;
    convertToInvoice.mutate(quote);
  };

  const handleDelete = async () => {
    if (!quote) return;
    if (await confirmAction('Delete this quote?')) {
      deleteQuote.mutate(quote.id);
      navigate('/admin/quotes');
    }
  };

  const updateLineItem = (index: number, field: keyof InvoiceLineItem, value: string | number) => {
    // A price typed here is the person's: no price list replaces it at Save.
    setLineItems((prev) => prev.map((item, i) => (i === index
      ? { ...item, [field]: value, ...(field === 'unit_price_cents' ? { unit_price_locked: true } : {}) }
      : item)));
  };

  const addLineItem = () => {
    // A hand-typed line defaults to one-time — the degenerate case.
    setLineItems(prev => [...prev, { description: '', qty: 1, unit_price_cents: 0, recurrence: 'one_time' }]);
  };

  // Product-driven: picking a product carries its dimension into the line —
  // recurring products inherit their cadence, one-time products stay one-time.
  // A product with variants is offered as its variants (`product:variant`).
  const addFromProduct = (choice: string) => {
    const [productId, variantId] = choice.split(':');
    const p = products.find((x) => x.id === productId);
    if (!p) return;
    const variant = variantId ? variantChoices?.get(p.id)?.find((v) => v.id === variantId) : undefined;
    const recurrence = p.type === 'recurring' ? (p.billing_interval ?? 'month') : 'one_time';
    setLineItems((prev) => [...prev, {
      description: variant ? `${p.name} – ${variant.label}` : p.name,
      qty: 1,
      unit_price_cents: p.price_cents + (variant?.priceDeltaCents ?? 0),
      product_id: p.id,
      ...(variant ? { variant_id: variant.id, variant_price_delta_cents: variant.priceDeltaCents } : {}),
      recurrence,
      ...(p.default_term_months ? { term_months: p.default_term_months } : {}),
    }]);
    // A recurring product with a suggested term pre-fills the quote's binding term.
    if (p.type === 'recurring' && p.default_term_months && defaultTerm.trim() === '') {
      setDefaultTerm(String(p.default_term_months));
    }
  };

  // A line that came from a deal, or was made before its product had variants.
  const chooseVariant = (index: number, variantId: string) => {
    setLineItems((prev) => prev.map((item, i) => {
      const p = i === index ? products.find((x) => x.id === item.product_id) : undefined;
      const choices = (p && variantChoices?.get(p.id)) || [];
      const next = choices.find((v) => v.id === variantId);
      if (!p || !next) return item;
      const before = choices.find((v) => v.id === item.variant_id);
      const named = before ? `${p.name} – ${before.label}` : p.name;
      return {
        ...item,
        variant_id: next.id,
        variant_price_delta_cents: next.priceDeltaCents,
        // Words and a price the person wrote stay.
        ...(item.description.trim() === named || !item.description.trim() ? { description: `${p.name} – ${next.label}` } : {}),
        ...(item.unit_price_locked ? {} : { unit_price_cents: item.unit_price_cents - (item.variant_price_delta_cents ?? 0) + next.priceDeltaCents }),
      };
    }));
  };

  const removeLineItem = (index: number) => {
    setLineItems(prev => prev.filter((_, i) => i !== index));
  };

  if (isLoading) {
    return (
      <AdminLayout>
        <ReadingColumn width="document" className="space-y-4">
          <Skeleton className="h-10 w-1/2" />
          <Skeleton className="h-64" />
        </ReadingColumn>
      </AdminLayout>
    );
  }

  if (!quote) {
    return (
      <AdminLayout>
        <ReadingColumn width="document" className="py-16 text-center">
          <p className="text-muted-foreground">This quote does not exist, or you may not open it.</p>
          <Button variant="outline" className="mt-4" asChild>
            <Link to="/admin/quotes">Back to quotes</Link>
          </Button>
        </ReadingColumn>
      </AdminLayout>
    );
  }

  const customerName = getQuoteCustomerName(quote);
  const customerEmail = getQuoteCustomerEmail(quote);
  const companyName = getQuoteCompanyName(quote);
  const counterparty = getQuoteCounterparty(quote);
  const actions = STATUS_ACTIONS[quote.status] || [];
  const token = (quote as unknown as { accept_token?: string | null }).accept_token || null;
  const status = quote.status as string;
  const canInvoice = quote.status === 'accepted' && !quote.invoice_id;
  const iconBtn = 'h-8 w-8 p-0 text-muted-foreground hover:text-foreground';

  /** The next step, the one button beside Share. */
  const primary = quote.status === 'draft'
    ? (
      <Button variant="ghost" size="sm" onClick={() => sendQuote.mutate(quote)} disabled={sendQuote.isPending}>
        Send to Customer
      </Button>
    )
    : quote.status === 'sent' && token
      ? (
        <Button variant="ghost" size="sm" onClick={() => sendReminder.mutate({ quote })} disabled={sendReminder.isPending}>
          Send Reminder
        </Button>
      )
      : quote.status === 'accepted'
        ? (contractFirst || !canInvoice
          ? <Button variant="ghost" size="sm" onClick={() => setContractOpen(true)}>Draft contract</Button>
          : <Button variant="ghost" size="sm" onClick={handleConvert} disabled={convertToInvoice.isPending}>Create Invoice</Button>)
        : null;

  // Opening one panel closes the other unless the window holds both beside
  // the quote (BOTH_FIT); a sheet on a phone is one at a time anyway.
  const togglePanel = (which: 'activity' | 'details') => {
    const [mine, other] = which === 'activity' ? [panel, detailsPanel] : [detailsPanel, panel];
    if (!mine.open && other.open && window.innerWidth < BOTH_FIT) other.setOpen(false);
    mine.toggle();
  };
  const copyLink = () => {
    void navigator.clipboard.writeText(window.location.href).then(() => toast.success('Link copied'));
  };

  /*
   * The Activity panel: what happened with the quote — its timeline, the
   * revisions sent, what the agents changed. Open by default on a wide screen.
   */
  const sections: SidePanelSection[] = [
    {
      id: 'timeline',
      label: 'Timeline',
      content: <QuoteTimeline quote={quote} />,
    },
    {
      id: 'revisions',
      label: 'Revisions',
      hidden: !quotesOn,
      content: (
        <QuoteRevisionsPanel
          quoteId={quote.id}
          currency={quote.currency}
          currentSnapshot={{ line_items: lineItems, tax_rate: taxRate, notes, valid_until: validUntil, ...totals }}
          currentTotalCents={totals.total_cents}
          isSent={quote.status === 'sent'}
        />
      ),
    },
    {
      // What FlowPilot and the connected agents changed on the quote.
      id: 'agents',
      label: 'Agents',
      content: <AgentWorkList scope={{ quoteId: quote.id }} empty="No agent has changed anything on this quote yet." />,
    },
  ];

  /*
   * The side panel: what we keep beside the quote, closed until asked for.
   */
  const detailSections: SidePanelSection[] = [
    {
      id: 'details',
      label: 'Prepayment and notes',
      content: (
        <div className="space-y-6 px-1">
          <div className="space-y-2">
            <Label htmlFor="quote-prepayment">Prepayment %</Label>
            <Input
              id="quote-prepayment"
              type="number"
              inputMode="numeric"
              min={1}
              max={100}
              step="1"
              placeholder="Full amount"
              value={prepaymentPct}
              onChange={(e) => setPrepaymentPct(e.target.value)}
              className="w-32"
            />
            <p className="text-xs text-muted-foreground">
              When set, the customer's "Pay now" after accepting charges only this share as a deposit — the
              invoice stays partially paid with the balance open. Leave empty to charge the full amount.
            </p>
          </div>
          <div className="space-y-2">
            <Label htmlFor="quote-notes">Internal notes</Label>
            <Textarea id="quote-notes" value={notes} onChange={(e) => setNotes(e.target.value)} rows={4} />
            <p className="text-xs text-muted-foreground">Not shown to the customer.</p>
          </div>
          <Button variant="outline" size="sm" onClick={handleSave} disabled={updateQuote.isPending || resolvedLines.origin === 'unknown'}>
            Save
          </Button>
        </div>
      ),
    },
    {
      id: 'attachments',
      label: 'Files',
      content: <QuoteAttachmentsPanel quoteId={quote.id} />,
    },
  ];

  // Ask is a conversation, not a part of the record: the button in the
  // panel's head turns the panel into it, and back.
  const ask = isWriter ? (
    <AskTab
      subject={`quote ${quote.quote_number} to ${customerName} (quote id ${quote.id})`}
      intro="Ask FlowPilot about this quote. Your question opens in FlowChat, where it reads the quote, the customer and the deal."
      suggestions={[
        'Is this price in line with what we usually quote?',
        'Draft a short follow-up to the customer',
        'What would the agreement look like?',
      ]}
    />
  ) : undefined;

  return (
    <AdminLayout>
      {/* The top bar: the quote and its menu on the left, the next step,
          Share and the two panels on the right. */}
      <div className="mb-6 flex flex-wrap items-center justify-between gap-2">
        <nav aria-label="Breadcrumb" className="flex min-w-0 items-center gap-1 text-[13px] text-muted-foreground">
          <Link to="/admin/quotes" className="shrink-0 hover:text-foreground">Quotes</Link>
          <span aria-hidden="true">/</span>
          <RecordTitleMenu name={quote.quote_number} label={`${quote.quote_number} — actions`}>
            {quote.status === 'draft' && (
              <DropdownMenuItem onSelect={() => requestApproval.mutate(quote)} disabled={requestApproval.isPending}>
                Request approval
              </DropdownMenuItem>
            )}
            {/* The follow-through the top bar does not carry. An accepted quote
                is exactly the moment an agreement gets drafted. */}
            {canInvoice && contractFirst && (
              <DropdownMenuItem onSelect={handleConvert} disabled={convertToInvoice.isPending}>Create invoice</DropdownMenuItem>
            )}
            {quote.status === 'accepted' && !contractFirst && canInvoice && (
              <DropdownMenuItem onSelect={() => setContractOpen(true)}>Draft contract</DropdownMenuItem>
            )}
            {actions.map((action) => (
              <DropdownMenuItem
                key={action.next}
                className={action.destructive ? 'text-destructive focus:text-destructive' : undefined}
                onSelect={() => handleStatusChange(action.next)}
                disabled={updateQuote.isPending}
              >
                {action.label}
              </DropdownMenuItem>
            ))}
            <DropdownMenuItem onSelect={copyLink}>Copy link</DropdownMenuItem>
            <DropdownMenuSeparator />
            <DropdownMenuItem className="text-destructive focus:text-destructive" onSelect={handleDelete}>
              Delete quote
            </DropdownMenuItem>
          </RecordTitleMenu>
        </nav>
        <div className="flex items-center gap-1">
          {primary}
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="outline" size="sm" className="h-8 rounded-full px-3">
                <Share className="mr-1.5 h-3.5 w-3.5" /> Share
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              <DropdownMenuItem onSelect={() => { void navigator.clipboard.writeText(window.location.href).then(() => toast.success('Link copied')); }}>
                Copy link
              </DropdownMenuItem>
              {token && (
                <>
                  <DropdownMenuItem onSelect={() => { void navigator.clipboard.writeText(publicQuoteUrl(token)).then(() => toast.success("Customer's link copied")); }}>
                    Copy the customer's link
                  </DropdownMenuItem>
                  <DropdownMenuItem onSelect={() => window.open(publicQuoteUrl(token), '_blank', 'noopener')}>
                    Open the customer's page
                  </DropdownMenuItem>
                </>
              )}
              {token && (quote.status === 'accepted' || quote.status === 'rejected') && (
                <DropdownMenuItem onSelect={() => window.open(`/quote/${token}/certificate`, '_blank', 'noopener')}>
                  Open signature certificate
                </DropdownMenuItem>
              )}
            </DropdownMenuContent>
          </DropdownMenu>
          <span aria-hidden="true" className="mx-1 h-5 w-px bg-border" />
          <Button
            variant="ghost"
            size="sm"
            className={cn(iconBtn, panel.open && 'bg-muted text-foreground')}
            onClick={() => togglePanel('activity')}
            aria-label={panel.open ? 'Hide activity' : 'Show activity'}
            aria-pressed={panel.open}
            title="Activity — timeline, revisions, agents"
          >
            <Activity className="h-4 w-4" />
          </Button>
          <Button
            variant="ghost"
            size="sm"
            className={cn(iconBtn, detailsPanel.open && 'bg-muted text-foreground')}
            onClick={() => togglePanel('details')}
            aria-label={detailsPanel.open ? 'Hide quote details' : 'Show quote details'}
            aria-pressed={detailsPanel.open}
            title="Details — prepayment, notes, files, Ask"
          >
            <PanelRight className="h-4 w-4" />
          </Button>
        </div>
      </div>

      <div className="flex items-start gap-6">
        <main className="min-w-0 flex-1">
          <ReadingColumn width="document" className="space-y-10 pb-24">
            <header>
              {/* What the offer is — the customer reads it as the quote page's heading. */}
              <TitleField
                id="quote-title"
                value={title}
                onChange={setTitle}
                placeholder="What the offer is, in a few words"
                aria-label="Quote title"
              />
              {/* ONE line: which quote, to whom, where it stands, until when, how much. */}
              <p className="mt-2 flex flex-wrap items-center gap-x-1.5 text-[13px] text-muted-foreground">
                <span className="font-mono">{quote.quote_number}</span>
                {quote.deal_id && (
                  <>
                    <span aria-hidden="true">·</span>
                    {/* The deal is the hub: every step from it has a way back to it. */}
                    <Link to={`/admin/deals/${quote.deal_id}`} className="underline-offset-2 hover:text-foreground hover:underline" data-testid="quote-back-to-deal">Open the deal</Link>
                  </>
                )}
                <span aria-hidden="true">·</span>
                <span>To {customerName}</span>
                {customerEmail && (
                  <>
                    <span aria-hidden="true">·</span>
                    <a href={`mailto:${customerEmail}`} className="hover:text-foreground">{customerEmail}</a>
                  </>
                )}
                {companyName && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span>{companyName}</span>
                  </>
                )}
                <span aria-hidden="true">·</span>
                <span>{STATUS_WORDS[status] ?? status}</span>
                {quote.invoice_id && (
                  <>
                    <span aria-hidden="true">·</span>
                    <Link to={`/admin/invoices/${quote.invoice_id}`} className="hover:text-foreground">
                      {quote.paid_at
                        ? `Paid online ${liveFormat().formatDateTime(quote.paid_at, { hour: undefined, minute: undefined })}`
                        : 'Invoiced'}
                    </Link>
                  </>
                )}
                {quote.valid_until && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span>Valid until {formatDate(quote.valid_until)}</span>
                  </>
                )}
                <span aria-hidden="true">·</span>
                {/* A service is its price per month and its term, as the deal says it; one period's
                    total with tax on it read as the price of the whole quote. */}
                {rollup.hasRecurring ? (
                  <span data-testid="quote-header-amount">
                    <span className="font-mono">{formatAmount(rollup.mrrCents)}</span> / month
                    {termMonths ? ` · ${termMonths} months` : ''} · excl. VAT
                  </span>
                ) : (
                  <span data-testid="quote-header-amount"><span className="font-mono">{formatAmount(totals.total_cents)}</span> incl. VAT</span>
                )}
              </p>
            </header>

            <section className="space-y-2">
              <Label htmlFor="quote-intro">Introduction</Label>
              <Textarea id="quote-intro" value={introText} onChange={(e) => setIntroText(e.target.value)} rows={2} placeholder="A few words to the customer, shown above the lines" />
            </section>

            {/* Line items */}
            <section className="space-y-3">
              <Label>Line Items</Label>
              {resolvedLines.origin === 'unknown' && (
                <p className="text-sm text-muted-foreground">Loading line items…</p>
              )}
              {resolvedLines.origin === 'quote_items' && (
                <p className="rounded-md border border-amber-500/40 bg-amber-500/10 p-2 text-xs text-amber-700 dark:text-amber-400">
                  These lines are stored on the quote itself (written by the agent/API path), not in this
                  editor. They are shown read-only — saving here leaves them and the totals untouched.
                </p>
              )}
              {lineItems.map((item, i) => (
                <div key={i} className="flex flex-wrap items-end gap-2" data-testid="quote-line">
                  {/* The description has its own row: beside five other fields it was a 25 px box. */}
                  <Input
                    placeholder="Description"
                    aria-label="Description"
                    value={item.description}
                    onChange={(e) => updateLineItem(i, 'description', e.target.value)}
                    className="basis-full"
                    disabled={!linesEditable}
                  />
                  {/* Each field says what it is (2026-12-17): a filled line read "1 · 12000 · · One-time",
                      four boxes with nothing over them, where the deal's dialog names every one. */}
                  <div className="space-y-1">
                  <Label htmlFor={`quote-line-${i}-qty`} className="text-xs text-muted-foreground">Quantity</Label>
                  <Input
                    id={`quote-line-${i}-qty`}
                    type="number"
                    inputMode="decimal"
                    min={0}
                    step="1"
                    placeholder="Qty"
                    value={item.qty === 0 ? '' : item.qty}
                    onChange={(e) => {
                      const v = e.target.value;
                      updateLineItem(i, 'qty', v === '' ? 0 : Number(v));
                    }}
                    onFocus={(e) => e.target.select()}
                    className="w-20"
                    disabled={!linesEditable}
                  />
                  </div>
                  <div className="space-y-1">
                  <Label htmlFor={`quote-line-${i}-price`} className="text-xs text-muted-foreground">
                    {LINE_PRICE_LABEL[item.recurrence ?? 'one_time'] ?? 'Price'}, excl. VAT
                  </Label>
                  <Input
                    id={`quote-line-${i}-price`}
                    type="number"
                    inputMode="decimal"
                    min={0}
                    step="0.01"
                    placeholder={quote?.currency ? `Price (${quote.currency})` : 'Price'}
                    value={item.unit_price_cents === 0 ? '' : (item.unit_price_cents / 100).toString()}
                    onChange={(e) => {
                      const v = e.target.value;
                      if (v === '') {
                        updateLineItem(i, 'unit_price_cents', 0);
                      } else {
                        const num = Number(v);
                        updateLineItem(i, 'unit_price_cents', Number.isFinite(num) ? Math.round(num * 100) : 0);
                      }
                    }}
                    onFocus={(e) => e.target.select()}
                    className="w-36"
                    disabled={!linesEditable}
                  />
                  </div>
                  <div className="space-y-1">
                  <Label htmlFor={`quote-line-${i}-discount`} className="text-xs text-muted-foreground">Discount %</Label>
                  <Input
                    id={`quote-line-${i}-discount`}
                    type="number"
                    inputMode="decimal"
                    min={0}
                    max={100}
                    step="1"
                    placeholder="0"
                    value={!item.discount_pct ? '' : item.discount_pct}
                    onChange={(e) => {
                      const v = e.target.value;
                      if (v === '') {
                        updateLineItem(i, 'discount_pct', 0);
                      } else {
                        const num = Number(v);
                        updateLineItem(i, 'discount_pct', Number.isFinite(num) ? Math.min(100, Math.max(0, num)) : 0);
                      }
                    }}
                    onFocus={(e) => e.target.select()}
                    className="w-24"
                    title="Line discount %"
                    disabled={!linesEditable}
                  />
                  </div>
                  <div className="space-y-1">
                  <Label htmlFor={`quote-line-${i}-billing`} className="text-xs text-muted-foreground">Billing</Label>
                  <Select
                    value={item.recurrence ?? 'one_time'}
                    onValueChange={(v) => updateLineItem(i, 'recurrence', v)}
                    disabled={!linesEditable}
                  >
                    <SelectTrigger id={`quote-line-${i}-billing`} className="w-[128px]" title="Billing cadence">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="one_time">Once</SelectItem>
                      <SelectItem value="month">Per month</SelectItem>
                      <SelectItem value="year">Per year</SelectItem>
                    </SelectContent>
                  </Select>
                  </div>
                  {!!item.product_id && !!variantChoices?.get(item.product_id)?.length && (
                    <div className="space-y-1">
                    <Label htmlFor={`quote-line-${i}-variant`} className="text-xs text-muted-foreground">Variant</Label>
                    <Select value={item.variant_id ?? ''} onValueChange={(v) => chooseVariant(i, v)} disabled={!linesEditable}>
                      <SelectTrigger id={`quote-line-${i}-variant`} className="w-[200px]" aria-label="Variant">
                        <SelectValue placeholder="Choose variant…" />
                      </SelectTrigger>
                      <SelectContent>
                        {variantChoices.get(item.product_id)!.map((v) => (
                          <SelectItem key={v.id} value={v.id}>{v.label}</SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    </div>
                  )}
                  <Button variant="ghost" size="icon" className="ml-auto" onClick={() => removeLineItem(i)} disabled={!linesEditable} aria-label="Remove line">
                    <Trash2 className="h-4 w-4" />
                  </Button>
                </div>
              ))}
              <div className="flex flex-wrap gap-2">
                <Button variant="outline" size="sm" onClick={addLineItem} disabled={!linesEditable}>
                  <Plus className="mr-1 h-3 w-3" /> Add item
                </Button>
                {products.length > 0 && (
                  <Select value="" onValueChange={addFromProduct} disabled={!linesEditable}>
                    <SelectTrigger className="h-8 w-[220px] text-sm">
                      <SelectValue placeholder="Add from product…" />
                    </SelectTrigger>
                    <SelectContent>
                      {products.filter((p) => p.is_active).flatMap((p) => {
                        const variants = variantChoices?.get(p.id) ?? [];
                        const per = { month: '/mo', year: '/yr' }[pricePeriod(p) as string] ?? '';
                        return (variants.length ? variants : [null]).map((v) => (
                          <SelectItem key={v?.id ?? p.id} value={v ? `${p.id}:${v.id}` : p.id}>
                            {v ? `${p.name} – ${v.label}` : p.name}
                            {` · ${formatCurrency(p.price_cents + (v?.priceDeltaCents ?? 0), p.currency)}${per}`}
                          </SelectItem>
                        ));
                      })}
                    </SelectContent>
                  </Select>
                )}
              </div>
            </section>

            {/* Tax and totals */}
            <section className="space-y-3">
              <div className="flex items-center gap-3">
                <Label htmlFor="quote-tax" className="shrink-0">Tax Rate (%)</Label>
                <Input
                  id="quote-tax"
                  type="number"
                  value={Math.round(taxRate * 100)}
                  onChange={(e) => setTaxRate((parseInt(e.target.value) || 0) / 100)}
                  className="w-24"
                  disabled={!linesEditable}
                />
              </div>
              <div className="space-y-1 border-t pt-3 text-sm">
                <div className="flex justify-between">
                  <span>Subtotal</span>
                  <span className="font-mono">{formatAmount(totals.subtotal_cents)}</span>
                </div>
                <div className="flex justify-between">
                  <span>Tax ({Math.round(taxRate * 100)}%)</span>
                  <span className="font-mono">{formatAmount(totals.tax_cents)}</span>
                </div>
                <div className="flex justify-between border-t pt-1 text-base font-medium">
                  <span>{rollup.hasRecurring ? 'Total for the first period, incl. VAT' : 'Total incl. VAT'}</span>
                  <span className="font-mono">{formatAmount(totals.total_cents)}</span>
                </div>
              </div>
            </section>

            {/* Recurring value — shown only when the quote has a recurring line.
                A pure one-time quote stays with the plain Total above. The number
                the customer signs up to is the cadence AND the binding term; TCV
                is the consequence. See recurring-value-model.md. */}
            {rollup.hasRecurring && (
              <section className="space-y-2 rounded-lg border bg-muted/30 p-3">
                <div className="flex items-center gap-2 text-sm font-medium">
                  <Repeat className="h-4 w-4 text-primary" /> Recurring service
                </div>
                <div className="flex items-center justify-between gap-2">
                  <Label htmlFor="binding-term" className="text-sm text-muted-foreground">
                    Contract term (months)
                  </Label>
                  <Input
                    id="binding-term"
                    type="number"
                    min={1}
                    placeholder="e.g. 36"
                    value={defaultTerm}
                    onChange={(e) => setDefaultTerm(e.target.value)}
                    className="w-24"
                  />
                </div>
                <div className="space-y-1 border-t pt-2 text-sm">
                  {rollup.oneTimeCents > 0 && (
                    <div className="flex justify-between">
                      <span className="text-muted-foreground">One-time</span>
                      <span className="font-mono">{formatAmount(rollup.oneTimeCents)}</span>
                    </div>
                  )}
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">Per month</span>
                    <span className="font-mono">{formatAmount(rollup.mrrCents)}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">Per year</span>
                    <span className="font-mono">{formatAmount(rollup.arrCents)}</span>
                  </div>
                  <div className="flex justify-between border-t pt-1 font-medium">
                    <span>Order value{termMonths ? ` · ${termMonths} months` : ''}</span>
                    <span className="font-mono">{rollup.termMissing ? '—' : formatAmount(rollup.tcvCents)}</span>
                  </div>
                  {rollup.termMissing && (
                    <p className="text-xs text-warning">
                      Set a contract term to see the order value. All amounts here are excl. VAT.
                    </p>
                  )}
                </div>
              </section>
            )}

            <section className="space-y-2">
              <Label htmlFor="quote-valid-until">Valid Until</Label>
              <Input
                id="quote-valid-until"
                type="date"
                value={validUntil}
                onChange={(e) => setValidUntil(e.target.value)}
                className="w-48"
              />
            </section>

            <section className="space-y-2">
              <Label htmlFor="quote-terms">Terms</Label>
              <Textarea id="quote-terms" value={termsText} onChange={(e) => setTermsText(e.target.value)} rows={3} placeholder="Payment and delivery terms the customer accepts with the quote" />
            </section>

            <div>
              <Button
                variant="outline"
                onClick={handleSave}
                disabled={updateQuote.isPending || resolvedLines.origin === 'unknown'}
              >
                Save Changes
              </Button>
            </div>
          </ReadingColumn>
        </main>

        <SidePanel
          label="Quote activity"
          title="Activity"
          sections={sections}
          active={panel.tab}
          onActiveChange={panel.setTab}
          open={panel.open}
          onOpenChange={panel.setOpen}
        />
        <SidePanel
          label="Quote details"
          title="Details"
          sections={detailSections}
          ask={ask}
          active={detailsPanel.tab}
          onActiveChange={detailsPanel.setTab}
          open={detailsPanel.open}
          onOpenChange={detailsPanel.setOpen}
        />
      </div>

      <NewContractDialog
        open={contractOpen}
        onOpenChange={setContractOpen}
        prefill={{
          counterparty_name: counterparty.name,
          counterparty_email: counterparty.email,
          // A recurring quote's agreement is worth its TCV, not one period's
          // total — the dimension travels instead of being re-invented. Falls
          // back to the plain total when nothing recurs or no term is set.
          value_cents: rollup.hasRecurring && !rollup.termMissing ? rollup.tcvCents : quote.total_cents,
          title: `Avtal — ${quote.quote_number}`,
          // The link, not just the label. The title has always mentioned the
          // quote; nothing could query on it.
          quote_id: quote.id,
          currency: quote.currency,
          // What the agreement bills, inherited from the recurring lines —
          // null for a pure one-time quote (nothing to bill recurringly).
          billing: deriveContractBilling(lineItems),
          term_months: rollup.hasRecurring && termMonths && Number.isFinite(termMonths)
            ? Math.round(termMonths) : null,
        }}
      />
    </AdminLayout>
  );
}
