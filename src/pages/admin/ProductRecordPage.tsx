import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Activity, Package, PanelRight, Share } from 'lucide-react';
import { toast } from 'sonner';
import { supabase } from '@/integrations/supabase/client';
import { AdminLayout } from '@/components/admin/AdminLayout';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { Switch } from '@/components/ui/switch';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { SidePanel, type SidePanelSection } from '@/components/admin/side-panel/SidePanel';
import { RecordTitleMenu } from '@/components/admin/side-panel/RecordTitleMenu';
import { ReadingColumn } from '@/components/admin/side-panel/ReadingColumn';
import { AskTab } from '@/components/admin/side-panel/AskTab';
import { AgentWorkList } from '@/components/admin/crm/RecordAgentWork';
import { EntityActivityTimeline } from '@/components/admin/EntityActivityTimeline';
import { ProductDialog } from '@/components/admin/ProductDialog';
import { ProductDeliveryFields } from '@/components/admin/products/ProductDeliveryFields';
import { useSidePanelState } from '@/hooks/useSidePanelState';
import { TechnicalDetails } from '@/components/admin/side-panel/TechnicalDetails';
import { useAuth } from '@/hooks/useAuth';
import { usePlatformFormat } from '@/hooks/usePlatformFormat';
import { getStockStatus, useDeleteProduct, useProduct, useUpdateProduct, type Product } from '@/hooks/useProducts';
import { useProductCategories } from '@/hooks/useProductCategories';
import { SERVICE_STATUS } from '@/lib/service-actions';
import { pricePeriod } from '@/lib/price-period';
import { cn } from '@/lib/utils';

/*
 * A product is a record, like a contact (docs/contributing/admin-surfaces.md):
 * the middle is what is sold — the price and its period, the description, the
 * customers who have it as a service, the quotes it is on, the documents that
 * describe it; Activity — notes and tasks, what the agents did — open by
 * default; the side panel — sale settings, stock, codes — with Ask in its head.
 * Below BOTH_FIT one at a time. Until 2026-12-19 a product was a card in a list
 * and a dialog, with no address of its own.
 */
const BOTH_FIT = 1600;

const STOCK_LABEL = {
  in_stock: 'In stock',
  low_stock: 'Low stock',
  out_of_stock: 'Out of stock',
  untracked: 'Not tracked',
} as const;

export default function ProductRecordPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const qc = useQueryClient();
  const { formatCurrency, formatDate } = usePlatformFormat();
  const { isWriter } = useAuth();
  const { data: product, isLoading } = useProduct(id);
  const { data: categories = [] } = useProductCategories();
  const updateProduct = useUpdateProduct();
  const deleteProduct = useDeleteProduct();
  const [editOpen, setEditOpen] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const panel = useSidePanelState('product', 'product');
  const activity = useSidePanelState('product-activity', 'timeline', true);

  // Both remembered open on a window too narrow for both: the record wins.
  useEffect(() => {
    if (panel.open && activity.open && window.innerWidth < BOTH_FIT) panel.setOpen(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const togglePanel = (which: 'activity' | 'details') => {
    const [mine, other] = which === 'activity' ? [activity, panel] : [panel, activity];
    if (!mine.open && other.open && window.innerWidth < BOTH_FIT) other.setOpen(false);
    mine.toggle();
  };
  const showPanel = (which: 'activity' | 'details', section: string) => {
    const [mine, other] = which === 'activity' ? [activity, panel] : [panel, activity];
    if (other.open && window.innerWidth < BOTH_FIT) other.setOpen(false);
    mine.show(section);
  };

  // Who has it: the services (subscriptions) born on this product.
  const { data: services = [] } = useQuery({
    queryKey: ['product', id, 'services'],
    enabled: !!id,
    queryFn: async () => {
      const { data, error } = await supabase
        .from('subscriptions')
        .select('id, customer_name, customer_email, status, quantity, created_at')
        .eq('product_id', id!)
        .order('created_at', { ascending: false })
        .limit(50);
      if (error) return [];
      return data ?? [];
    },
  });

  // Where it is offered: the quotes that carry it on a line.
  const { data: quotes = [] } = useQuery({
    queryKey: ['product', id, 'quotes'],
    enabled: !!id,
    queryFn: async () => {
      const { data, error } = await supabase
        .from('quote_items')
        .select('quote_id, quotes!inner(id, quote_number, title, status, customer_name, created_at)')
        .eq('product_id', id!)
        .limit(50);
      if (error) return [];
      const seen = new Map<string, { id: string; quote_number: string; title: string | null; status: string; customer_name: string | null; created_at: string }>();
      for (const row of (data ?? []) as unknown as Array<{ quotes: { id: string; quote_number: string; title: string | null; status: string; customer_name: string | null; created_at: string } }>) {
        if (row.quotes && !seen.has(row.quotes.id)) seen.set(row.quotes.id, row.quotes);
      }
      return [...seen.values()].sort((a, b) => b.created_at.localeCompare(a.created_at));
    },
  });

  // What describes it: the agreement texts that follow this product (contract_templates.product_ids).
  const { data: documents = [] } = useQuery({
    queryKey: ['product', id, 'documents'],
    enabled: !!id,
    queryFn: async () => {
      const { data, error } = await supabase
        .from('contract_templates')
        .select('id, name, language, is_active')
        .contains('product_ids', [id!]);
      if (error) return [];
      return (data ?? []) as Array<{ id: string; name: string; language: string; is_active: boolean }>;
    },
  });

  if (isLoading) {
    return (
      <AdminLayout>
        <div className="space-y-6">
          <Skeleton className="h-8 w-48" />
          <Skeleton className="h-64 w-full" />
        </div>
      </AdminLayout>
    );
  }

  if (!product) {
    return (
      <AdminLayout>
        <div className="py-12 text-center">
          <Package className="mx-auto mb-4 h-12 w-12 text-muted-foreground opacity-50" />
          <p className="text-muted-foreground">Product not found</p>
          <Button variant="outline" className="mt-4" asChild>
            <Link to="/admin/products">Back to products</Link>
          </Button>
        </div>
      </AdminLayout>
    );
  }

  const p = product as Product;
  const period = pricePeriod(p);
  const category = categories.find((c) => c.id === p.category_id);
  const stock = getStockStatus(p);
  const running = services.filter((s) => s.status !== 'canceled' && s.status !== 'incomplete_expired');
  const iconBtn = 'h-8 w-8 p-0 text-muted-foreground hover:text-foreground';
  const dateOnly = (d: string) => formatDate(d, { year: 'numeric', month: 'short', day: 'numeric' });

  const copyLink = async () => {
    await navigator.clipboard.writeText(window.location.href);
    toast.success('Link copied — colleagues with access open this product');
  };
  const remove = async () => {
    setConfirmDelete(false);
    await deleteProduct.mutateAsync(p.id);
    qc.removeQueries({ queryKey: ['product', id] });
    navigate('/admin/products');
  };

  /* The Activity panel: notes and tasks, what the agents did. */
  const activitySections: SidePanelSection[] = [
    {
      id: 'timeline',
      label: 'Notes & tasks',
      content: <EntityActivityTimeline entityType="product" entityId={p.id} compact bare />,
    },
    {
      id: 'agents',
      label: 'Agents',
      content: <AgentWorkList scope={{ productId: p.id }} empty="No agent has changed anything on this product yet." />,
    },
  ];

  /* The side panel: how it is sold and kept, closed until asked for. */
  const fact = (label: string, value: React.ReactNode) => (
    <div className="flex justify-between gap-4">
      <span className="text-muted-foreground">{label}</span>
      <span className="min-w-0 truncate text-right">{value}</span>
    </div>
  );
  const sections: SidePanelSection[] = [
    {
      id: 'product',
      label: 'Product',
      content: (
        <div className="space-y-6 text-[13px]">
          <section className="space-y-3">
            <label className="flex items-center justify-between gap-4">
              <span>
                <span className="block">Active</span>
                <span className="block text-xs text-muted-foreground">Offered in quotes, the shop and the POS</span>
              </span>
              <Switch
                checked={p.is_active}
                onCheckedChange={(v) => updateProduct.mutate({ id: p.id, is_active: v })}
                aria-label="Active"
              />
            </label>
          </section>

          <section className="space-y-1.5">
            <p className="font-sans text-xs font-medium text-muted-foreground">Sale</p>
            {fact('Kind', p.type === 'recurring' ? 'Recurring' : 'One-time')}
            {p.default_term_months ? fact('Suggested term', `${p.default_term_months} months`) : null}
            {category && fact('Category', category.name)}
            {typeof p.cost_cents === 'number' && fact('Cost', formatCurrency(p.cost_cents, p.currency))}
            {fact('In the POS', p.available_in_pos ? 'Yes' : 'No')}
          </section>

          <section className="space-y-1.5">
            <p className="font-sans text-xs font-medium text-muted-foreground">Stock</p>
            {fact('Status', STOCK_LABEL[stock])}
            {p.track_inventory && p.stock_quantity !== null && fact('On hand', p.stock_quantity)}
            {p.track_inventory && fact('Backorders', p.allow_backorder ? 'Allowed' : 'Not allowed')}
            {fact('Shipping', typeof p.weight_grams === 'number' ? `${p.weight_grams} g` : 'Not shipped')}
          </section>

          {p.barcode && (
            <section className="space-y-1.5">
              <p className="font-sans text-xs font-medium text-muted-foreground">Codes</p>
              {fact('Barcode', <code className="text-xs">{p.barcode}</code>)}
            </section>
          )}
          <TechnicalDetails items={[['Product id', p.id], ['Stripe price', p.stripe_price_id]]} />
        </div>
      ),
    },
  ];
  const ask = isWriter ? (
    <AskTab
      subject={`the product ${p.id} — ${p.name}`}
      intro="Ask FlowPilot about this product. Your question opens in FlowChat, where it reads the product, who has it and the quotes it is on."
      suggestions={[
        'Who are the customers for this product?',
        'Improve the description for customers',
        'How has this product sold lately?',
      ]}
    />
  ) : undefined;

  return (
    <AdminLayout>
      {/* The top bar: where you are on the left, what you can do on the right. */}
      <div className="mb-6 flex flex-wrap items-center justify-between gap-2">
        <nav aria-label="Breadcrumb" className="flex min-w-0 items-center gap-1.5 text-[13px] text-muted-foreground">
          <Link to="/admin/products" className="shrink-0 hover:text-foreground">Products</Link>
          <span aria-hidden="true">/</span>
          {/* The product's name is its menu (RecordTitleMenu), as a contact's is. */}
          <RecordTitleMenu name={p.name} label={`${p.name} — actions`}>
            <DropdownMenuItem onSelect={copyLink}>Copy link</DropdownMenuItem>
            <DropdownMenuItem onSelect={() => setEditOpen(true)}>Edit product</DropdownMenuItem>
            <DropdownMenuItem onSelect={() => updateProduct.mutate({ id: p.id, is_active: !p.is_active })}>
              {p.is_active ? 'Deactivate' : 'Activate'}
            </DropdownMenuItem>
            <DropdownMenuSeparator />
            <DropdownMenuItem onSelect={() => setConfirmDelete(true)} className="text-destructive focus:text-destructive">
              Delete product
            </DropdownMenuItem>
          </RecordTitleMenu>
        </nav>
        <div className="flex items-center gap-1">
          <Button variant="ghost" size="sm" onClick={() => setEditOpen(true)}>Edit</Button>
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="outline" size="sm" className="h-8 rounded-full px-3">
                <Share className="mr-1.5 h-3.5 w-3.5" /> Share
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              <DropdownMenuItem onSelect={copyLink}>Copy link</DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
          <span aria-hidden="true" className="mx-1 h-5 w-px bg-border" />
          <Button
            variant="ghost"
            size="sm"
            className={cn(iconBtn, activity.open && 'bg-muted text-foreground')}
            onClick={() => togglePanel('activity')}
            aria-label={activity.open ? 'Hide activity' : 'Show activity'}
            aria-pressed={activity.open}
            title="Activity — notes and tasks, agents"
          >
            <Activity className="h-4 w-4" />
          </Button>
          <Button
            variant="ghost"
            size="sm"
            className={cn(iconBtn, panel.open && 'bg-muted text-foreground')}
            onClick={() => togglePanel('details')}
            aria-label={panel.open ? 'Hide product details' : 'Show product details'}
            aria-pressed={panel.open}
            title="Details — sale, stock, codes, Ask"
          >
            <PanelRight className="h-4 w-4" />
          </Button>
        </div>
      </div>

      <div className="flex items-start gap-6">
        <main className="min-w-0 flex-1">
          <ReadingColumn width="record" className="space-y-10 pb-24">
            <header className="flex items-start gap-4">
              {p.image_url && (
                <img src={p.image_url} alt={p.name} className="h-16 w-16 shrink-0 rounded-lg border border-border object-cover" />
              )}
              <div className="min-w-0">
                <h1 className="text-3xl font-semibold leading-tight tracking-tight">{p.name}</h1>
                {/* ONE line: what kind, whether it is offered, who has it. */}
                <p className="mt-2 flex flex-wrap items-center gap-x-1.5 text-[13px] text-muted-foreground">
                  <span>{p.type === 'recurring' ? 'Recurring' : 'One-time'}</span>
                  <span aria-hidden="true">·</span>
                  <button type="button" onClick={() => showPanel('details', 'product')} className={cn('hover:underline', !p.is_active && 'text-amber-600 dark:text-amber-500')}>
                    {p.is_active ? 'Active' : 'Inactive'}
                  </button>
                  {running.length > 0 && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span>{running.length} {running.length === 1 ? 'customer has it' : 'customers have it'}</span>
                    </>
                  )}
                  {category && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span>{category.name}</span>
                    </>
                  )}
                </p>
              </div>
            </header>

            {/* The price. */}
            <section>
              <p className="text-xl font-medium tabular-nums">
                {formatCurrency(p.price_cents, p.currency)}
                {period && <span className="ml-1.5 text-[15px] font-normal text-muted-foreground">per {period}</span>}
              </p>
              {p.default_term_months ? (
                <p className="mt-1 text-[15px] text-muted-foreground">Usually for {p.default_term_months} months</p>
              ) : null}
            </section>

            {p.description && (
              <section>
                <p className="whitespace-pre-wrap text-[15px] leading-relaxed">{p.description}</p>
              </section>
            )}

            <ProductDeliveryFields productId={p.id} raw={(p as Product & { delivery_fields?: unknown }).delivery_fields} canEdit={isWriter} />

            {services.length > 0 && (
              <section data-product-services>
                <p className="mb-2 font-sans text-xs font-medium text-muted-foreground">Customers who have it</p>
                <ul className="divide-y divide-border text-[15px]">
                  {services.map((s) => (
                    <li key={s.id}>
                      <Link to={`/admin/subscriptions/${s.id}`} className="flex items-center justify-between gap-4 py-2 hover:bg-muted/40">
                        <span className="min-w-0 truncate">
                          {s.customer_name || s.customer_email || 'No customer given'}
                          {s.quantity > 1 && <span className="text-muted-foreground"> · {s.quantity}</span>}
                        </span>
                        <span className="shrink-0 text-[13px] text-muted-foreground">
                          {SERVICE_STATUS[s.status as keyof typeof SERVICE_STATUS]?.label ?? s.status}
                        </span>
                      </Link>
                    </li>
                  ))}
                </ul>
              </section>
            )}

            {quotes.length > 0 && (
              <section data-product-quotes>
                <p className="mb-2 font-sans text-xs font-medium text-muted-foreground">On quotes</p>
                <ul className="divide-y divide-border text-[15px]">
                  {quotes.map((q) => (
                    <li key={q.id}>
                      <Link to={`/admin/quotes/${q.id}`} className="flex items-center justify-between gap-4 py-2 hover:bg-muted/40">
                        <span className="min-w-0 truncate">
                          {q.quote_number}
                          {(q.customer_name || q.title) && <span className="text-muted-foreground"> · {q.customer_name ?? q.title}</span>}
                        </span>
                        <span className="shrink-0 text-[13px] text-muted-foreground">{q.status} · {dateOnly(q.created_at)}</span>
                      </Link>
                    </li>
                  ))}
                </ul>
              </section>
            )}

            {documents.length > 0 && (
              <section data-product-documents>
                <p className="mb-2 font-sans text-xs font-medium text-muted-foreground">Agreement texts for this product</p>
                <ul className="space-y-1.5 text-[15px]">
                  {documents.map((d) => (
                    <li key={d.id}>
                      <Link to={`/admin/contracts/templates/${d.id}`} className="underline">{d.name}</Link>
                      <span className="text-[13px] text-muted-foreground"> · {d.language}{d.is_active ? '' : ' · inactive'}</span>
                    </li>
                  ))}
                </ul>
              </section>
            )}
          </ReadingColumn>
        </main>

        <SidePanel
          label="Product activity"
          title="Activity"
          sections={activitySections}
          active={activity.tab}
          onActiveChange={activity.setTab}
          open={activity.open}
          onOpenChange={activity.setOpen}
        />
        <SidePanel
          label="Product details"
          title="Details"
          sections={sections}
          ask={ask}
          active={panel.tab}
          onActiveChange={panel.setTab}
          open={panel.open}
          onOpenChange={panel.setOpen}
        />
      </div>

      <ProductDialog open={editOpen} onOpenChange={setEditOpen} product={p} />

      <AlertDialog open={confirmDelete} onOpenChange={setConfirmDelete}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete product?</AlertDialogTitle>
            <AlertDialogDescription>
              {running.length > 0
                ? `${running.length} ${running.length === 1 ? 'customer has' : 'customers have'} it as a service. Their services and existing deals keep their price but lose the product link. To stop offering it, deactivate it instead.`
                : 'Existing deals keep their value but lose the product link. To stop offering it, deactivate it instead.'}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Keep it</AlertDialogCancel>
            <AlertDialogAction onClick={remove} className="bg-destructive text-destructive-foreground hover:bg-destructive/90">
              Delete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </AdminLayout>
  );
}
