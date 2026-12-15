import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  Table, TableBody, TableCell, TableHead, TableHeader, TableRow,
} from '@/components/ui/table';
import { Tabs, TabsList, TabsTrigger, TabsContent } from '@/components/ui/tabs';
import { RenewalsPanel } from '@/components/admin/subscriptions/RenewalsPanel';
import { BillingCronBanner } from '@/components/admin/subscriptions/BillingCronBanner';
import { Skeleton } from '@/components/ui/skeleton';
import {
  useSubscriptions, useSubscriptionMetrics, useSubscriptionAction,
  openCustomerPortal, type SubscriptionStatus, type Subscription,
} from '@/hooks/useSubscriptions';
import { ExternalLink, MoreHorizontal, RefreshCw, XCircle, ArrowUpDown, PlayCircle, FileText, Truck, Gauge, UserPlus, Trash2 } from 'lucide-react';
import { AdminLayout } from '@/components/admin/AdminLayout';
import { AdminPageContainer } from '@/components/admin/AdminPageContainer';
import { AdminPageHeader } from '@/components/admin/AdminPageHeader';
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { ChangePlanDialog } from '@/components/admin/subscriptions/ChangePlanDialog';
import { UsageDialog } from '@/components/admin/subscriptions/UsageDialog';
import { CohortRetentionCard } from '@/components/admin/subscriptions/CohortRetentionCard';
import { SubscriptionPlansTab } from '@/components/admin/subscriptions/SubscriptionPlansTab';
import { useSubscriptionPlans, useConvertTrial } from '@/hooks/useSubscriptionPlans';
import { differenceInDays, differenceInCalendarMonths } from 'date-fns';
import { usePlatformFormat } from '@/hooks/usePlatformFormat';

const STATUS_LABEL: Record<SubscriptionStatus, { label: string; variant: 'default' | 'secondary' | 'destructive' | 'outline' }> = {
  provisioning: { label: 'Being set up', variant: 'secondary' },
  active: { label: 'Active', variant: 'default' },
  trialing: { label: 'Trialing', variant: 'secondary' },
  past_due: { label: 'Past due', variant: 'destructive' },
  canceled: { label: 'Canceled', variant: 'outline' },
  paused: { label: 'Paused', variant: 'outline' },
  incomplete: { label: 'Incomplete', variant: 'outline' },
  incomplete_expired: { label: 'Expired', variant: 'outline' },
  unpaid: { label: 'Unpaid', variant: 'destructive' },
};

export default function SubscriptionsPage() {
  const { formatCurrency, formatNumber } = usePlatformFormat();
  // Aggregate metrics can span several currencies — keep the explicit
  // "(mixed)" rendering instead of stamping one currency symbol on the sum.
  const formatMoney = (cents: number, currency: string) =>
    currency === 'mixed'
      ? `${formatNumber(cents / 100, { minimumFractionDigits: 2, maximumFractionDigits: 2 })} (mixed)`
      : formatCurrency(cents, currency, { maximumFractionDigits: 0 });
  const [filter, setFilter] = useState<SubscriptionStatus | 'all'>('all');
  const { data: subs, isLoading } = useSubscriptions(filter === 'all' ? undefined : filter);
  const { data: metrics } = useSubscriptionMetrics();
  const action = useSubscriptionAction();
  const qc = useQueryClient();

  return (
    <AdminLayout>
    <AdminPageContainer>
      <AdminPageHeader
        title="Subscriptions"
        description="Stripe subs sync via webhook; manual subs billed nightly"
      >
        <NewManualSubscriptionButton />
      </AdminPageHeader>

      {/* Metrics */}
      <div className="grid gap-4 md:grid-cols-4">
        <MetricCard
          label="MRR"
          value={metrics ? formatMoney(metrics.mrrCents, metrics.currency) : '—'}
          hint={metrics ? `${metrics.activeCount} active` : ''}
        />
        <MetricCard
          label="ARR"
          value={metrics ? formatMoney(metrics.arrCents, metrics.currency) : '—'}
          hint="Annualized"
        />
        <MetricCard
          label="Trialing"
          value={metrics?.trialing?.toString() ?? '—'}
          hint="In trial period"
        />
        <MetricCard
          label="Churn (30d)"
          value={metrics?.canceled30?.toString() ?? '—'}
          hint={metrics?.pastDue ? `${metrics.pastDue} past due` : 'Last 30 days'}
        />
      </div>

      <BillingCronBanner />

      <Tabs defaultValue="list" className="space-y-4">
        <TabsList>
          <TabsTrigger value="list">Subscriptions</TabsTrigger>
          <TabsTrigger value="renewals">Renewals & Risk</TabsTrigger>
          <TabsTrigger value="plans">Plan templates</TabsTrigger>
        </TabsList>

        <TabsContent value="list" className="space-y-4">
          <Tabs value={filter} onValueChange={(v) => setFilter(v as any)}>
            <TabsList>
              <TabsTrigger value="all">All</TabsTrigger>
              <TabsTrigger value="active">Active</TabsTrigger>
              <TabsTrigger value="trialing">Trialing</TabsTrigger>
              <TabsTrigger value="past_due">Past due</TabsTrigger>
              <TabsTrigger value="canceled">Canceled</TabsTrigger>
            </TabsList>
          </Tabs>

          <Card>
            <CardHeader>
              <CardTitle>{subs?.length ?? 0} subscription(s)</CardTitle>
            </CardHeader>
            <CardContent>
              {isLoading ? (
                <div className="space-y-2">
                  {[...Array(3)].map((_, i) => <Skeleton key={i} className="h-12 w-full" />)}
                </div>
              ) : !subs || subs.length === 0 ? (
                <EmptyState />
              ) : (
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Customer</TableHead>
                      <TableHead>Plan</TableHead>
                      <TableHead>Amount</TableHead>
                      <TableHead>Status</TableHead>
                      <TableHead>Renews</TableHead>
                      <TableHead className="w-12" />
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {subs.map((s) => (
                      <SubscriptionRow
                        key={s.id}
                        sub={s}
                        onCancel={async () => {
                          if (s.provider === 'manual') {
                            const { error } = await supabase.rpc('cancel_manual_subscription', {
                              _subscription_id: s.id,
                              _reason: null,
                              _effective_date: null,
                            });
                            if (error) { toast.error(error.message); return; }
                            toast.success('Subscription canceled');
                            await Promise.all([
                              qc.invalidateQueries({ queryKey: ['subscriptions'] }),
                              qc.invalidateQueries({ queryKey: ['subscription-metrics'] }),
                            ]);
                          } else {
                            action.mutate({ action: 'cancel', subscriptionId: s.id, atPeriodEnd: true });
                          }
                        }}
                        onResume={() => action.mutate({ action: 'resume', subscriptionId: s.id })}
                        onPortal={() => openCustomerPortal(s.id)}
                        onInvite={async () => {
                          const { data, error } = await supabase.functions.invoke('agent-execute', {
                            body: { skill_name: 'invite_customer_to_portal', arguments: { subscription_id: s.id }, agent_type: 'flowpilot' },
                          });
                          const r = ((data as { result?: Record<string, unknown> } | null)?.result ?? data) as Record<string, unknown> | null;
                          if (error || !r || r.error) { toast.error(String(r?.error ?? error?.message ?? 'Could not invite the customer')); return; }
                          if (r.status === 'invited') toast.success(`Invitation sent to ${s.customer_email}`);
                          else if (r.status === 'existing') toast.info(`${s.customer_email} already has an account — they can sign in and see the service`);
                          else if (r.status === 'invited_no_mail') {
                            toast.warning('No e-mail provider: the account exists, but no mail went out. The link has been copied — send it to the customer.');
                            if (typeof r.action_link === 'string') void navigator.clipboard?.writeText(r.action_link);
                          } else toast.error(String(r.hint ?? r.reason ?? 'Not invited'));
                        }}
                        onDeliver={async () => {
                          const { error } = await supabase.rpc('mark_service_delivered' as never, {
                            p_subscription_id: s.id,
                          } as never);
                          if (error) { toast.error(error.message); return; }
                          toast.success('Service marked as delivered');
                          await Promise.all([
                            qc.invalidateQueries({ queryKey: ['subscriptions'] }),
                            qc.invalidateQueries({ queryKey: ['subscription-metrics'] }),
                          ]);
                        }}
                        onDelete={async () => {
                          // Only a subscription that was never invoiced, and not
                          // one still live at Stripe — delete_subscription says
                          // no in words otherwise (migration 20261209120000).
                          const ok = confirm(
                            `Delete the subscription for ${s.customer_name ?? s.customer_email ?? 'this customer'} permanently? `
                            + 'Only a subscription that was never invoiced can be deleted. This cannot be undone.',
                          );
                          if (!ok) return;
                          const { error } = await supabase.rpc('delete_subscription' as never, {
                            p_subscription_id: s.id,
                          } as never);
                          if (error) { toast.error(error.message); return; }
                          toast.success('Subscription deleted');
                          await Promise.all([
                            qc.invalidateQueries({ queryKey: ['subscriptions'] }),
                            qc.invalidateQueries({ queryKey: ['subscription-metrics'] }),
                          ]);
                        }}
                      />
                    ))}
                  </TableBody>
                </Table>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="renewals" className="space-y-4">
          <RenewalsPanel />
          <CohortRetentionCard />
        </TabsContent>

        <TabsContent value="plans">
          <SubscriptionPlansTab />
        </TabsContent>
      </Tabs>
    </AdminPageContainer>
    </AdminLayout>
  );
}

function MetricCard({ label, value, hint }: { label: string; value: string; hint?: string }) {
  return (
    <Card>
      <CardContent className="pt-6">
        <p className="text-sm text-muted-foreground">{label}</p>
        <p className="text-3xl font-bold mt-1">{value}</p>
        {hint && <p className="text-xs text-muted-foreground mt-1">{hint}</p>}
      </CardContent>
    </Card>
  );
}

function SubscriptionRow({
  sub, onCancel, onResume, onPortal, onDeliver, onInvite, onDelete,
}: {
  sub: Subscription;
  onCancel: () => void;
  onResume: () => void;
  onPortal: () => void;
  onDeliver: () => void;
  onInvite: () => void;
  onDelete: () => void;
}) {
  const { formatCurrency, formatDate } = usePlatformFormat();
  const status = STATUS_LABEL[sub.status];
  const isManual = sub.provider === 'manual';
  const nextInvoice = (sub as any).next_invoice_date as string | null | undefined;
  // `current_period_end` is a timestamptz, but a renewal is read as a DAY —
  // rendering a 00:00 clock time next to it is noise, not information.
  const renews = formatDate(sub.current_period_end);
  const [changeOpen, setChangeOpen] = useState(false);
  const [usageOpen, setUsageOpen] = useState(false);
  const canChangePlan = isManual && sub.status === 'active';
  const convertTrial = useConvertTrial();

  const trialDaysLeft = sub.trial_end
    ? Math.max(0, differenceInDays(new Date(sub.trial_end), new Date()))
    : null;
  const commitmentMonthsLeft = sub.commitment_end
    ? Math.max(0, differenceInCalendarMonths(new Date(sub.commitment_end), new Date()))
    : null;
  const isEarly = sub.commitment_end && new Date(sub.commitment_end) > new Date();

  const handleCancel = () => {
    if (isEarly) {
      const ok = confirm(
        `Early termination: this subscription has a commitment until ${formatDate(sub.commitment_end)} (${commitmentMonthsLeft} month(s) remaining). Continue?`
      );
      if (!ok) return;
    }
    onCancel();
  };

  return (
    <TableRow>
      <TableCell>
        <div className="font-medium">{sub.customer_name ?? sub.customer_email ?? 'Unknown'}</div>
        {sub.customer_email && sub.customer_name && (
          <div className="text-xs text-muted-foreground">{sub.customer_email}</div>
        )}
      </TableCell>
      <TableCell>
        <div className="font-medium">{sub.product_name ?? '—'}</div>
        <div className="text-xs text-muted-foreground">
          {sub.quantity > 1 ? `${sub.quantity} × ` : ''}
          {sub.billing_interval ? `per ${sub.billing_interval}` : ''}
          {isManual ? ' · invoice-billed' : sub.provider === 'contract' ? ' · billed by its contract' : ' · Stripe'}
        </div>
      </TableCell>
      <TableCell>{formatCurrency(sub.unit_amount_cents * sub.quantity, sub.currency, { maximumFractionDigits: 0 })}</TableCell>
      <TableCell>
        <div className="flex flex-wrap items-center gap-1.5">
          <Badge variant={status.variant}>{status.label}</Badge>
          {sub.cancel_at_period_end && <Badge variant="outline">Ends soon</Badge>}
          {sub.status === 'trialing' && trialDaysLeft !== null && (
            <Badge variant="outline" className="text-[10px]">Trial · {trialDaysLeft}d left</Badge>
          )}
          {isEarly && (
            <Badge variant="outline" className="text-[10px]">Committed · {commitmentMonthsLeft}mo</Badge>
          )}
        </div>
      </TableCell>
      <TableCell>
        {isManual && nextInvoice ? (
          <div>
            <div>{formatDate(nextInvoice)}</div>
            <div className="text-xs text-muted-foreground">Auto-invoice at 06:00 UTC</div>
          </div>
        ) : (
          renews
        )}
      </TableCell>
      <TableCell>
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button variant="ghost" size="icon"><MoreHorizontal className="h-4 w-4" /></Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            {/* Delivery is a status, not an order. A contract-born service
                starts 'provisioning' (signed, not yet delivered); staff flip it
                to active when the fibre is pulled / the server installed. */}
            {sub.status === 'provisioning' && (
              <DropdownMenuItem onClick={() => onDeliver()}>
                <Truck className="h-4 w-4 mr-2" />Mark as delivered
              </DropdownMenuItem>
            )}
            {/* "Customer portal" is Stripe's hosted billing portal — it needs
                a Stripe customer. A contract-billed service has none, so the
                button silently did nothing (Magnus clicked it and nothing
                happened). Show it only when there's a Stripe customer; a
                contract service links to its agreement instead. */}
            {sub.provider_customer_id ? (
              <DropdownMenuItem onClick={onPortal}>
                <ExternalLink className="h-4 w-4 mr-2" />Customer portal
              </DropdownMenuItem>
            ) : sub.contract_id ? (
              <DropdownMenuItem asChild>
                <Link to={`/admin/contracts/${sub.contract_id}`}>
                  <FileText className="h-4 w-4 mr-2" />View contract
                </Link>
              </DropdownMenuItem>
            ) : null}
            {/* The customer sees the service in their portal once they have an
                account; a service made by hand gave them none. */}
            {sub.customer_email && sub.status !== 'canceled' && (
              <DropdownMenuItem onClick={() => onInvite()}>
                <UserPlus className="h-4 w-4 mr-2" />Invite to the portal
              </DropdownMenuItem>
            )}
            {sub.status === 'trialing' && (
              <DropdownMenuItem onClick={() => convertTrial.mutate(sub.id)}>
                <PlayCircle className="h-4 w-4 mr-2" />Convert trial → active
              </DropdownMenuItem>
            )}
            {canChangePlan && (
              <DropdownMenuItem onClick={() => setChangeOpen(true)}>
                <ArrowUpDown className="h-4 w-4 mr-2" />Change plan
              </DropdownMenuItem>
            )}
            {isManual && (
              <DropdownMenuItem onClick={() => setUsageOpen(true)}>
                <Gauge className="h-4 w-4 mr-2" />Usage & meters
              </DropdownMenuItem>
            )}
            {sub.cancel_at_period_end ? (
              <DropdownMenuItem onClick={onResume}>
                <RefreshCw className="h-4 w-4 mr-2" />Resume
              </DropdownMenuItem>
            ) : (
              ['active', 'trialing', 'past_due'].includes(sub.status) && (
                <DropdownMenuItem onClick={handleCancel} className="text-destructive">
                  <XCircle className="h-4 w-4 mr-2" />
                  {isEarly ? 'Cancel (early termination)' : 'Cancel at period end'}
                </DropdownMenuItem>
              )
            )}
            <DropdownMenuItem onClick={onDelete} className="text-destructive">
              <Trash2 className="h-4 w-4 mr-2" />Delete (never invoiced)
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
        {canChangePlan && (
          <ChangePlanDialog open={changeOpen} onOpenChange={setChangeOpen} sub={sub} />
        )}
        {isManual && usageOpen && (
          <UsageDialog open={usageOpen} onOpenChange={setUsageOpen} sub={sub} />
        )}
      </TableCell>
    </TableRow>
  );
}

function EmptyState() {
  return (
    <div className="text-center py-12">
      <p className="text-muted-foreground">No subscriptions yet.</p>
      <p className="text-sm text-muted-foreground mt-2 max-w-md mx-auto">
        Subscriptions appear here automatically when customers subscribe via your
        payment provider. Make sure your Stripe webhook points to{' '}
        <code className="text-xs bg-muted px-1 py-0.5 rounded">stripe-webhook</code>{' '}
        and listens to <code className="text-xs bg-muted px-1 py-0.5 rounded">customer.subscription.*</code> events.
      </p>
    </div>
  );
}

// ----------------------------------------------------------------------
// New manual subscription — for B2B customers paying by invoice.
// Calls create_manual_subscription RPC; daily cron then generates invoices.
// ----------------------------------------------------------------------
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter, DialogTrigger } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Switch } from '@/components/ui/switch';
import { Plus } from 'lucide-react';
import { toast } from 'sonner';
import { supabase } from '@/integrations/supabase/client';
import { useQueryClient } from '@tanstack/react-query';
import { homeCurrency, businessToday } from '@/lib/platform-fallbacks';

function NewManualSubscriptionButton() {
  const { formatCurrency } = usePlatformFormat();
  const [open, setOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const qc = useQueryClient();
  const { data: plans = [] } = useSubscriptionPlans(true);
  const [f, setF] = useState({
    plan_id: '' as string,
    customer_email: '',
    customer_name: '',
    product_name: '',
    unit_amount: '',
    currency: homeCurrency(),
    billing_interval: 'month',
    billing_interval_count: '1',
    quantity: '1',
    payment_terms: 'invoice_30',
    start_date: businessToday(),
    billing_contact_email: '',
    po_number: '',
    auto_finalize: false,
    trial_days: '0',
    commitment_months: '0',
  });
  const set = <K extends keyof typeof f>(k: K, v: (typeof f)[K]) => setF((x) => ({ ...x, [k]: v }));

  const applyPlan = (planId: string) => {
    set('plan_id', planId);
    if (!planId) return;
    const p = plans.find((x) => x.id === planId);
    if (!p) return;
    setF((x) => ({
      ...x,
      plan_id: planId,
      product_name: p.product_name,
      unit_amount: (p.unit_amount_cents / 100).toString(),
      currency: p.currency.toUpperCase(),
      billing_interval: p.billing_interval,
      billing_interval_count: String(p.billing_interval_count),
      trial_days: String(p.trial_days ?? 0),
      commitment_months: String(p.commitment_months ?? 0),
    }));
  };

  const submit = async () => {
    if (!f.customer_email || !f.product_name || !f.unit_amount) {
      toast.error('Customer email, product name and price are required');
      return;
    }
    setSaving(true);
    try {
      const { data, error } = await supabase.rpc('create_manual_subscription', {
        _customer_email: f.customer_email,
        _customer_name: f.customer_name || null,
        _product_name: f.product_name,
        _unit_amount_cents: Math.round(Number(f.unit_amount) * 100),
        _currency: f.currency,
        _billing_interval: f.billing_interval,
        _billing_interval_count: Number(f.billing_interval_count),
        _quantity: Number(f.quantity),
        _payment_terms: f.payment_terms,
        _start_date: f.start_date,
        _billing_contact_email: f.billing_contact_email || null,
        _po_number: f.po_number || null,
        _auto_finalize: f.auto_finalize,
        _plan_id: f.plan_id || null,
        _trial_days: Number(f.trial_days || 0),
        _commitment_months: Number(f.commitment_months || 0),
      } as never);
      if (error) throw error;
      toast.success('Manual subscription created');
      qc.invalidateQueries({ queryKey: ['subscriptions'] });
      qc.invalidateQueries({ queryKey: ['subscription-metrics'] });
      setOpen(false);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Failed to create subscription');
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button>
          <Plus className="h-4 w-4 mr-2" /> New manual subscription
        </Button>
      </DialogTrigger>
      <DialogContent className="max-w-2xl max-h-[85vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>New invoice-billed subscription</DialogTitle>
        </DialogHeader>
        <div className="grid md:grid-cols-2 gap-3">
          {plans.length > 0 && (
            <div className="md:col-span-2 space-y-1 rounded-lg border p-3 bg-muted/30">
              <Label>Start from plan template (optional)</Label>
              <Select value={f.plan_id || 'none'} onValueChange={(v) => applyPlan(v === 'none' ? '' : v)}>
                <SelectTrigger><SelectValue placeholder="No template — fill fields manually" /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="none">No template — fill fields manually</SelectItem>
                  {plans.map((p) => (
                    <SelectItem key={p.id} value={p.id}>
                      {p.name} — {formatCurrency(p.unit_amount_cents, p.currency)}/{p.billing_interval}
                      {p.trial_days > 0 ? ` · ${p.trial_days}d trial` : ''}
                      {p.commitment_months > 0 ? ` · ${p.commitment_months}mo commit` : ''}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <p className="text-xs text-muted-foreground">Picking a template fills the fields below; you can still tweak them.</p>
            </div>
          )}
          <div className="md:col-span-2 grid grid-cols-2 gap-3">

            <div className="space-y-1">
              <Label>Customer email *</Label>
              <Input value={f.customer_email} onChange={(e) => set('customer_email', e.target.value)} placeholder="ap@acme.com" />
            </div>
            <div className="space-y-1">
              <Label>Customer name</Label>
              <Input value={f.customer_name} onChange={(e) => set('customer_name', e.target.value)} placeholder="ACME AB" />
            </div>
          </div>
          <div className="md:col-span-2 space-y-1">
            <Label>Plan / product name *</Label>
            <Input value={f.product_name} onChange={(e) => set('product_name', e.target.value)} placeholder="Business Mobile 100GB" />
          </div>
          <div className="space-y-1">
            <Label>Price per period *</Label>
            <Input type="number" step="0.01" value={f.unit_amount} onChange={(e) => set('unit_amount', e.target.value)} placeholder="199.00" />
          </div>
          <div className="space-y-1">
            <Label>Currency</Label>
            <Select value={f.currency} onValueChange={(v) => set('currency', v)}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="EUR">EUR</SelectItem>
                <SelectItem value="SEK">SEK</SelectItem>
                <SelectItem value="USD">USD</SelectItem>
                <SelectItem value="GBP">GBP</SelectItem>
                <SelectItem value="NOK">NOK</SelectItem>
                <SelectItem value="DKK">DKK</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1">
            <Label>Billing interval</Label>
            <Select value={f.billing_interval} onValueChange={(v) => set('billing_interval', v)}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="month">Monthly</SelectItem>
                <SelectItem value="year">Yearly</SelectItem>
                <SelectItem value="week">Weekly</SelectItem>
                <SelectItem value="day">Daily</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1">
            <Label>Interval count</Label>
            <Input type="number" min="1" value={f.billing_interval_count} onChange={(e) => set('billing_interval_count', e.target.value)} />
          </div>
          <div className="space-y-1">
            <Label>Quantity</Label>
            <Input type="number" min="1" value={f.quantity} onChange={(e) => set('quantity', e.target.value)} />
          </div>
          <div className="space-y-1">
            <Label>Trial (days)</Label>
            <Input type="number" min="0" value={f.trial_days} onChange={(e) => set('trial_days', e.target.value)} />
            <p className="text-xs text-muted-foreground">Starts as <strong>trialing</strong>; first invoice pushed to trial end.</p>
          </div>
          <div className="space-y-1">
            <Label>Commitment (months)</Label>
            <Input type="number" min="0" value={f.commitment_months} onChange={(e) => set('commitment_months', e.target.value)} />
            <p className="text-xs text-muted-foreground">Minimum term; cancellations before the end are flagged as early termination.</p>
          </div>
          <div className="space-y-1">
            <Label>Payment terms</Label>
            <Select value={f.payment_terms} onValueChange={(v) => set('payment_terms', v)}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="invoice_30">Invoice — Net 30</SelectItem>
                <SelectItem value="invoice_14">Invoice — Net 14</SelectItem>
                <SelectItem value="invoice_7">Invoice — Net 7</SelectItem>
                <SelectItem value="direct_debit">Direct debit</SelectItem>
                <SelectItem value="manual">Manual / other</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1">
            <Label>Start date</Label>
            <Input type="date" value={f.start_date} onChange={(e) => set('start_date', e.target.value)} />
            <p className="text-xs text-muted-foreground">First invoice is generated automatically by the daily 06:00 UTC billing job once this date is reached.</p>
          </div>
          <div className="space-y-1">
            <Label>Billing contact (optional)</Label>
            <Input value={f.billing_contact_email} onChange={(e) => set('billing_contact_email', e.target.value)} placeholder="ap-team@acme.com" />
          </div>
          <div className="space-y-1">
            <Label>PO number (optional)</Label>
            <Input value={f.po_number} onChange={(e) => set('po_number', e.target.value)} placeholder="PO-2026-0042" />
          </div>
          <div className="md:col-span-2 flex items-start gap-3 rounded-lg border p-3 bg-muted/30">
            <Switch
              id="auto-finalize"
              checked={f.auto_finalize}
              onCheckedChange={(v) => set('auto_finalize', v)}
            />
            <div className="flex-1 space-y-0.5">
              <Label htmlFor="auto-finalize" className="cursor-pointer">Auto-finalize invoices</Label>
              <p className="text-xs text-muted-foreground">
                When on, the daily billing cron issues invoices as <strong>sent</strong> immediately. When off,
                invoices land as <strong>draft</strong> for manual review before sending.
              </p>
            </div>
          </div>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => setOpen(false)}>Cancel</Button>
          <Button onClick={submit} disabled={saving}>
            {saving ? 'Creating…' : 'Create subscription'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
