/**
 * One invoice — /admin/invoices/:id.
 *
 * On the admin-surface rule (docs/contributing/admin-surfaces.md, 2026-12-13):
 * the invoice is the middle — its number, ONE line (customer, company, where
 * it stands, due, total), the lines, totals, what is paid, due date, notes and
 * the buyer's reference, with Save changes under them. Credit notes, the
 * e-invoice and Ask are tabs of the side panel, closed until asked for. Top
 * right the next step — Send on a draft, Record payment once it is out — then
 * Share, the panel and ··· (PDF, the status steps, credit note; delete last,
 * drafts only). It replaces the sheet over the list, and every action of the
 * sheet is here (the nightly staff path clicks Save changes, Send and Record
 * Payment by name).
 */
import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { Loader2, MoreHorizontal, PanelRight, Plus, Share, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { useQueryClient } from '@tanstack/react-query';
import { AdminLayout } from '@/components/admin/AdminLayout';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Progress } from '@/components/ui/progress';
import { Skeleton } from '@/components/ui/skeleton';
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { SidePanel, type SidePanelTab } from '@/components/admin/side-panel/SidePanel';
import { ReadingColumn } from '@/components/admin/side-panel/ReadingColumn';
import { AskTab } from '@/components/admin/side-panel/AskTab';
import { useSidePanelState } from '@/hooks/useSidePanelState';
import { useAuth } from '@/hooks/useAuth';
import { supabase } from '@/integrations/supabase/client';
import {
  useInvoice, useUpdateInvoice, useDeleteInvoice, computeInvoiceTotals,
  getInvoiceCustomerName, getInvoiceCustomerEmail, getInvoiceCompanyName,
  useCreditNotesForInvoice,
  type InvoiceLineItem, type InvoiceStatus,
} from '@/hooks/useInvoices';
import { usePlatformFormat } from '@/hooks/usePlatformFormat';
import { EinvoicePanel } from '@/components/admin/invoices/EinvoicePanel';
import { CreditNoteDialog } from '@/components/admin/invoices/CreditNoteDialog';
import { RecordPaymentDialog } from '@/components/admin/invoices/RecordPaymentDialog';
import { homeCurrency } from '@/lib/platform-fallbacks';
import { cn } from '@/lib/utils';

const STATUS_ACTIONS: Record<InvoiceStatus, { label: string; next: InvoiceStatus }[]> = {
  draft: [
    { label: 'Mark as Sent', next: 'sent' },
    { label: 'Cancel', next: 'cancelled' },
  ],
  sent: [
    { label: 'Mark as Paid', next: 'paid' },
    { label: 'Cancel', next: 'cancelled' },
  ],
  partially_paid: [
    { label: 'Mark as Paid', next: 'paid' },
    { label: 'Cancel', next: 'cancelled' },
  ],
  overdue: [
    { label: 'Mark as Paid', next: 'paid' },
    { label: 'Cancel', next: 'cancelled' },
  ],
  paid: [],
  cancelled: [{ label: 'Revert to Draft', next: 'draft' }],
};

const STATUS_WORDS: Record<InvoiceStatus, string> = {
  draft: 'Draft',
  sent: 'Sent',
  partially_paid: 'Partly paid',
  overdue: 'Overdue',
  paid: 'Paid',
  cancelled: 'Cancelled',
};

const errorText = (err: unknown, fallback: string) => (err instanceof Error && err.message) || fallback;

export default function InvoiceDetailPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { data: invoice, isLoading } = useInvoice(id);
  const updateInvoice = useUpdateInvoice();
  const deleteInvoice = useDeleteInvoice();
  const { formatCurrency, formatDate } = usePlatformFormat();
  const { isWriter } = useAuth();
  const panel = useSidePanelState('invoice', 'credit');
  const queryClient = useQueryClient();

  const [lineItems, setLineItems] = useState<InvoiceLineItem[]>([]);
  const [taxRate, setTaxRate] = useState(0.25);
  const [notes, setNotes] = useState('');
  const [buyerReference, setBuyerReference] = useState('');
  const [dueDate, setDueDate] = useState('');
  const [pdfLoading, setPdfLoading] = useState(false);
  const [sendLoading, setSendLoading] = useState(false);
  const [creditNoteOpen, setCreditNoteOpen] = useState(false);
  const [recordPaymentOpen, setRecordPaymentOpen] = useState(false);

  const { data: creditNotes = [] } = useCreditNotesForInvoice(invoice?.id);

  useEffect(() => {
    if (invoice) {
      setLineItems(invoice.line_items || []);
      setTaxRate(invoice.tax_rate);
      setNotes(invoice.notes || '');
      setBuyerReference(invoice.buyer_reference || '');
      setDueDate(invoice.due_date || '');
    }
  }, [invoice]);

  const totals = computeInvoiceTotals(lineItems, taxRate);
  const formatAmount = (cents: number) => formatCurrency(cents, invoice?.currency);

  const handleSave = useCallback(() => {
    if (!invoice) return;
    updateInvoice.mutate({
      id: invoice.id,
      line_items: lineItems,
      tax_rate: taxRate,
      notes: notes || null,
      buyer_reference: buyerReference.trim() || null,
      due_date: dueDate || null,
      ...totals,
    });
  }, [invoice, lineItems, taxRate, notes, dueDate, buyerReference, totals, updateInvoice]);

  const handleStatusChange = (next: InvoiceStatus) => {
    if (!invoice) return;
    updateInvoice.mutate({
      id: invoice.id,
      status: next,
      ...(next === 'paid' ? { paid_at: new Date().toISOString() } : {}),
    });
  };

  const handleDelete = () => {
    if (!invoice) return;
    if (confirm('Delete this invoice?')) {
      deleteInvoice.mutate(invoice.id, { onSuccess: () => navigate('/admin/invoices') });
    }
  };

  const handleDownloadPdf = async () => {
    if (!invoice) return;
    setPdfLoading(true);
    try {
      const { data, error } = await supabase.functions.invoke('generate-invoice-pdf', {
        body: { invoice_id: invoice.id },
      });
      if (error) throw error;
      const blob = data instanceof Blob ? data : new Blob([data], { type: 'application/pdf' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${invoice.invoice_number}.pdf`;
      a.click();
      URL.revokeObjectURL(url);
    } catch (err) {
      toast.error(errorText(err, 'Failed to generate PDF'));
    } finally {
      setPdfLoading(false);
    }
  };

  /** The public link the customer is sent — read fresh, the token may be new. */
  const publicLink = async (): Promise<string> => {
    const { data: fresh, error } = await supabase
      .from('invoices')
      .select('public_token')
      .eq('id', invoice!.id)
      .single();
    if (error || !fresh?.public_token) throw new Error('No public link available');
    return `${window.location.origin}/invoice/${fresh.public_token}`;
  };

  const handleSendInvoice = async () => {
    if (!invoice) return;
    if (!customerEmail) {
      toast.error('Invoice has no customer email');
      return;
    }
    if (!confirm(`Send invoice ${invoice.invoice_number} to ${customerEmail}?`)) return;
    setSendLoading(true);
    try {
      const publicUrl = await publicLink();
      const { error } = await supabase.functions.invoke('comms-send', {
        body: { kind: 'invoice_email', invoice_id: invoice.id, public_url: publicUrl },
      });
      if (error) throw error;
      toast.success('Invoice sent');
      // Sending issues it (draft → sent): read it again, so the next step —
      // Record payment — is the one on offer.
      await queryClient.invalidateQueries({ queryKey: ['invoice', invoice.id] });
      await queryClient.invalidateQueries({ queryKey: ['invoices'] });
    } catch (err) {
      toast.error(errorText(err, 'Failed to send invoice'));
    } finally {
      setSendLoading(false);
    }
  };

  const handleCopyLink = async () => {
    if (!invoice) return;
    try {
      await navigator.clipboard.writeText(await publicLink());
      toast.success('Public link copied');
    } catch (err) {
      toast.error(errorText(err, 'No public link available'));
    }
  };

  const updateLineItem = (index: number, field: keyof InvoiceLineItem, value: string | number) => {
    setLineItems((prev) => prev.map((item, i) => (i === index ? { ...item, [field]: value } : item)));
  };
  const addLineItem = () => setLineItems((prev) => [...prev, { description: '', qty: 1, unit_price_cents: 0 }]);
  const removeLineItem = (index: number) => setLineItems((prev) => prev.filter((_, i) => i !== index));

  if (isLoading) {
    return (
      <AdminLayout>
        <ReadingColumn width="record" className="space-y-4">
          <Skeleton className="h-10 w-1/2" />
          <Skeleton className="h-64" />
        </ReadingColumn>
      </AdminLayout>
    );
  }

  if (!invoice) {
    return (
      <AdminLayout>
        <ReadingColumn width="record" className="py-16 text-center">
          <p className="text-muted-foreground">This invoice does not exist, or you may not open it.</p>
          <Button variant="outline" className="mt-4" asChild>
            <Link to="/admin/invoices">Back to invoices</Link>
          </Button>
        </ReadingColumn>
      </AdminLayout>
    );
  }

  const customerName = getInvoiceCustomerName(invoice);
  const customerEmail = getInvoiceCustomerEmail(invoice);
  const companyName = getInvoiceCompanyName(invoice);
  const actions = STATUS_ACTIONS[invoice.status] || [];
  const isCreditNote = invoice.invoice_type === 'credit_note';
  const paidAmountCents = invoice.paid_amount_cents || 0;
  const remainingCents = Math.max(0, invoice.total_cents - paidAmountCents);
  const paidProgress = invoice.total_cents > 0 ? Math.min(100, (paidAmountCents / invoice.total_cents) * 100) : 0;
  const canRecordPayment = !isCreditNote && invoice.status !== 'cancelled' && remainingCents > 0;
  const canIssueCreditNote = !isCreditNote && invoice.status !== 'cancelled' && invoice.status !== 'draft';
  const iconBtn = 'h-8 w-8 p-0 text-muted-foreground hover:text-foreground';

  const tabs: SidePanelTab[] = [
    {
      id: 'credit',
      label: 'Credit notes',
      hidden: isCreditNote,
      content: (
        <div className="space-y-3 px-1 text-[13px]">
          {creditNotes.length === 0 ? (
            <p className="text-muted-foreground">No credit notes against this invoice.</p>
          ) : (
            <div className="divide-y rounded-md border">
              {creditNotes.map((cn) => (
                <div key={cn.id} className="flex items-center justify-between gap-2 p-2">
                  <div className="min-w-0">
                    <span className="font-mono">{cn.invoice_number}</span>
                    <p className="text-xs text-muted-foreground">
                      {formatDate(cn.issue_date)}
                      {cn.notes ? ` — ${cn.notes}` : ''}
                    </p>
                  </div>
                  <span className="shrink-0 font-mono text-destructive">{formatCurrency(cn.total_cents, cn.currency)}</span>
                </div>
              ))}
            </div>
          )}
          {canIssueCreditNote && (
            <Button variant="outline" size="sm" onClick={() => setCreditNoteOpen(true)}>Issue Credit Note</Button>
          )}
        </div>
      ),
    },
    {
      id: 'einvoice',
      label: 'E-invoice',
      content: <EinvoicePanel invoice={invoice} />,
    },
    {
      id: 'ask',
      label: 'Ask',
      hidden: !isWriter,
      content: (
        <AskTab
          subject={`invoice ${invoice.invoice_number} to ${customerName} (invoice id ${invoice.id})`}
          intro="Ask FlowPilot about this invoice. Your question opens in FlowChat, where it reads the invoice, its payments and the customer."
          suggestions={[
            'Has this customer paid on time before?',
            'Draft a friendly payment reminder',
            'Is this invoice booked correctly?',
          ]}
        />
      ),
    },
  ];

  return (
    <AdminLayout>
      {/* The top bar: where you are on the left, what you can do on the right. */}
      <div className="mb-6 flex flex-wrap items-center justify-between gap-2">
        <nav aria-label="Breadcrumb" className="flex min-w-0 items-center gap-1.5 text-[13px] text-muted-foreground">
          <Link to="/admin/invoices" className="shrink-0 hover:text-foreground">Invoices</Link>
          <span aria-hidden="true">/</span>
          <span className="truncate font-mono text-foreground">{invoice.invoice_number}</span>
        </nav>
        <div className="flex items-center gap-1">
          {invoice.status === 'draft' && !isCreditNote ? (
            <Button variant="ghost" size="sm" onClick={handleSendInvoice} disabled={sendLoading}>
              {sendLoading && <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />}
              Send
            </Button>
          ) : canRecordPayment ? (
            <Button variant="ghost" size="sm" onClick={() => setRecordPaymentOpen(true)}>Record Payment</Button>
          ) : null}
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
              <DropdownMenuItem onSelect={() => { void handleCopyLink(); }}>Copy the customer's link</DropdownMenuItem>
              <DropdownMenuItem onSelect={() => { void handleDownloadPdf(); }} disabled={pdfLoading}>Download PDF</DropdownMenuItem>
              {invoice.status !== 'draft' && !isCreditNote && (
                <DropdownMenuItem onSelect={() => { void handleSendInvoice(); }} disabled={sendLoading}>Send again by email</DropdownMenuItem>
              )}
            </DropdownMenuContent>
          </DropdownMenu>
          <span aria-hidden="true" className="mx-1 h-5 w-px bg-border" />
          <Button
            variant="ghost"
            size="sm"
            className={cn(iconBtn, panel.open && 'bg-muted text-foreground')}
            onClick={panel.toggle}
            aria-label={panel.open ? 'Hide invoice details' : 'Show invoice details'}
            aria-pressed={panel.open}
            title="Credit notes, e-invoice"
          >
            <PanelRight className="h-4 w-4" />
          </Button>
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="ghost" size="sm" className={iconBtn} aria-label="More actions">
                <MoreHorizontal className="h-4 w-4" />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              {canRecordPayment && invoice.status === 'draft' && (
                <DropdownMenuItem onSelect={() => setRecordPaymentOpen(true)}>Record payment</DropdownMenuItem>
              )}
              {canIssueCreditNote && (
                <DropdownMenuItem onSelect={() => setCreditNoteOpen(true)}>Issue credit note</DropdownMenuItem>
              )}
              {actions.map((action) => (
                <DropdownMenuItem
                  key={action.next}
                  className={action.next === 'cancelled' ? 'text-destructive focus:text-destructive' : undefined}
                  onSelect={() => handleStatusChange(action.next)}
                  disabled={updateInvoice.isPending}
                >
                  {action.label}
                </DropdownMenuItem>
              ))}
              {invoice.status === 'draft' && (
                <>
                  <DropdownMenuSeparator />
                  <DropdownMenuItem className="text-destructive focus:text-destructive" onSelect={handleDelete}>
                    Delete draft
                  </DropdownMenuItem>
                </>
              )}
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </div>

      <div className="flex items-start gap-6">
        <main className="min-w-0 flex-1">
          <ReadingColumn width="record" className="space-y-10 pb-24">
          <header>
            <h1 className="font-mono text-3xl font-semibold leading-tight tracking-tight">{invoice.invoice_number}</h1>
            {/* ONE line: to whom, where it stands, when it is due, how much. */}
            <p className="mt-2 flex flex-wrap items-center gap-x-1.5 text-[13px] text-muted-foreground">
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
              <span>{isCreditNote ? 'Credit note' : STATUS_WORDS[invoice.status] ?? invoice.status}</span>
              {invoice.due_date && !isCreditNote && (
                <>
                  <span aria-hidden="true">·</span>
                  <span>Due {formatDate(invoice.due_date)}</span>
                </>
              )}
              <span aria-hidden="true">·</span>
              <span className="font-mono">{formatAmount(invoice.total_cents)}</span>
            </p>
          </header>

          {/* Line items */}
          <section className="space-y-3">
            <Label>Line Items</Label>
            {lineItems.map((item, i) => (
              <div key={i} className="flex flex-wrap items-start gap-2 sm:flex-nowrap">
                <Input
                  placeholder="Description"
                  value={item.description}
                  onChange={(e) => updateLineItem(i, 'description', e.target.value)}
                  className="min-w-0 basis-full sm:flex-1 sm:basis-auto"
                />
                <Input
                  type="number"
                  inputMode="decimal"
                  placeholder="Qty"
                  value={item.qty === 0 ? '' : item.qty}
                  onChange={(e) => updateLineItem(i, 'qty', e.target.value === '' ? 0 : Number(e.target.value))}
                  className="w-16"
                />
                <Input
                  type="number"
                  inputMode="decimal"
                  step="0.01"
                  placeholder={`Price (${homeCurrency()})`}
                  value={item.unit_price_cents === 0 ? '' : item.unit_price_cents / 100}
                  onChange={(e) => {
                    const v = e.target.value;
                    updateLineItem(i, 'unit_price_cents', v === '' ? 0 : Math.round(Number(v) * 100));
                  }}
                  className="w-28"
                />
                <Button variant="ghost" size="icon" className="ml-auto sm:ml-0" onClick={() => removeLineItem(i)} aria-label="Remove line">
                  <Trash2 className="h-4 w-4" />
                </Button>
              </div>
            ))}
            <Button variant="outline" size="sm" onClick={addLineItem}>
              <Plus className="mr-1 h-3 w-3" /> Add Item
            </Button>
          </section>

          {/* Tax and totals */}
          <section className="space-y-3">
            <div className="flex items-center gap-3">
              <Label htmlFor="inv-tax" className="shrink-0">Tax Rate (%)</Label>
              <Input
                id="inv-tax"
                type="number"
                value={Math.round(taxRate * 100)}
                onChange={(e) => setTaxRate((parseInt(e.target.value) || 0) / 100)}
                className="w-24"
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
                <span>Total</span>
                <span className="font-mono">{formatAmount(totals.total_cents)}</span>
              </div>
              {/* A foreign-currency invoice is booked in the business's currency at
                  the issue-date rate (docs/architecture/locale-and-formatting.md §3b). */}
              {invoice.currency && invoice.currency.toUpperCase() !== homeCurrency() && (
                <div className="flex justify-between text-xs text-muted-foreground">
                  <span>
                    {invoice.fx_rate_source === 'missing'
                      ? `No ${invoice.currency.toUpperCase()} → ${homeCurrency()} rate yet — not booked`
                      : `Booked at ${Number(invoice.exchange_rate ?? 1).toFixed(4)} ${homeCurrency()}/${invoice.currency.toUpperCase()}`}
                  </span>
                  {invoice.fx_rate_source !== 'missing' && (
                    <span className="font-mono">{formatCurrency(Math.round(totals.total_cents * Number(invoice.exchange_rate ?? 1)), homeCurrency())}</span>
                  )}
                </div>
              )}
            </div>
          </section>

          {/* Payment progress */}
          {!isCreditNote && (
            <section className="space-y-2">
              <div className="flex justify-between text-sm">
                <span className="text-muted-foreground">Paid</span>
                <span className="font-mono">
                  {formatAmount(paidAmountCents)} / {formatAmount(invoice.total_cents)}
                </span>
              </div>
              <Progress value={paidProgress} />
              {remainingCents > 0 && (
                <p className="text-xs text-muted-foreground">{formatAmount(remainingCents)} outstanding</p>
              )}
            </section>
          )}

          <section className="grid gap-6 sm:grid-cols-2">
            <div className="space-y-2">
              <Label htmlFor="inv-due">Due Date</Label>
              <Input id="inv-due" type="date" value={dueDate} onChange={(e) => setDueDate(e.target.value)} />
            </div>
            <div className="space-y-2">
              <Label htmlFor="inv-buyer-ref">Buyer reference (Er referens)</Label>
              <Input
                id="inv-buyer-ref"
                value={buyerReference}
                onChange={(e) => setBuyerReference(e.target.value)}
                placeholder="PO number or the contact the buyer asked for"
              />
              <p className="text-xs text-muted-foreground">Required on a Peppol e-invoice (BT-10).</p>
            </div>
          </section>

          <section className="space-y-2">
            <Label htmlFor="inv-notes">Notes</Label>
            <Textarea id="inv-notes" value={notes} onChange={(e) => setNotes(e.target.value)} rows={3} />
            <p className="text-xs text-muted-foreground">Printed on the invoice the customer receives.</p>
            {invoice.origin_note && (
              <p className="whitespace-pre-line text-xs text-muted-foreground" data-testid="invoice-origin-note">
                <span className="font-medium">Where it came from (not shown to the customer):</span> {invoice.origin_note}
              </p>
            )}
          </section>

          <div>
            <Button variant="outline" onClick={handleSave} disabled={updateInvoice.isPending}>
              {updateInvoice.isPending && <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />}
              Save Changes
            </Button>
          </div>
          </ReadingColumn>
        </main>

        <SidePanel
          label="Invoice details"
          tabs={tabs}
          active={panel.tab}
          onActiveChange={panel.setTab}
          open={panel.open}
          onOpenChange={panel.setOpen}
        />
      </div>

      <CreditNoteDialog invoice={invoice} open={creditNoteOpen} onOpenChange={setCreditNoteOpen} />
      <RecordPaymentDialog invoice={invoice} open={recordPaymentOpen} onOpenChange={setRecordPaymentOpen} />
    </AdminLayout>
  );
}
