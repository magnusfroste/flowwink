import { useEffect, useState } from 'react';
import { toast } from 'sonner';
import { SubjectReports } from '@/components/admin/reports/SubjectReports';
import { useParams, useNavigate, Link } from 'react-router-dom';
import { AdminLayout } from '@/components/admin/AdminLayout';
import { Button } from '@/components/ui/button';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { useDeal, useUpdateDeal, useDeleteDeal, getDealStageInfo, type DealStage } from '@/hooks/useDeals';
import { useAuth } from '@/hooks/useAuth';
import { useDealStageOptions } from '@/hooks/usePipelineStages';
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
import { useLead } from '@/hooks/useLeads';
import { useDealActivities, useAddDealActivity, useUpdateDealActivity, type ActivityType } from '@/hooks/useActivities';
import { ActivityTimeline } from '@/components/admin/ActivityTimeline';
import { EntityActivityTimeline } from '@/components/admin/EntityActivityTimeline';
import { EntityTags } from '@/components/admin/EntityTags';
import { EntityFollowers } from '@/components/admin/EntityFollowers';
import { DealTrailCard } from '@/components/admin/deals/DealTrailCard';
import { DealValueCard } from '@/components/admin/deals/DealValueCard';
import { dealProductsLabel, dealValue, dealValueContext } from '@/lib/recurring-value';
import { CrmTasksCard } from '@/components/admin/crm/CrmTasksCard';
import { DealHistoryTimeline } from '@/components/admin/deals/DealHistoryTimeline';
import { LostReasonDialog, lostReasonLabel } from '@/components/admin/crm/LostReasonDialog';
import { SidePanel, type SidePanelSection } from '@/components/admin/side-panel/SidePanel';
import { RecordTitleMenu } from '@/components/admin/side-panel/RecordTitleMenu';
import { AgentWorkList } from '@/components/admin/crm/RecordAgentWork';
import { useCrmTasks } from '@/hooks/useCrmTasks';
import { ReadingColumn } from '@/components/admin/side-panel/ReadingColumn';
import { AskTab } from '@/components/admin/side-panel/AskTab';
import { useSidePanelState } from '@/hooks/useSidePanelState';
import { useDealTeams, useLatestExchangeRates, useBaseCurrency, convertAmount, useDealHistory } from '@/hooks/useDealsParity';
import { Activity, Building, Calendar, DollarSign, Package, PanelRight, Share, User, Users } from 'lucide-react';
import { cn } from '@/lib/utils';
import { usePlatformFormat } from '@/hooks/usePlatformFormat';
import { homeCurrency } from '@/lib/platform-fallbacks';

/** Two panels beside the deal only on a window this wide; below, one at a time. */
const BOTH_FIT = 1600;

/**
 * A deal, on the contact's pattern (docs/contributing/admin-surfaces.md, "Two
 * panels on a record", 2026-12-14 — Magnus: "kör på den som en standard"):
 * the deal itself in the middle — where it stands, the notes, the quotes; its
 * Activity panel (tasks, the log, notes, what the agents changed, the change
 * history) open by default; what we know ABOUT it (value, team, contact,
 * tags, followers, reports) and Ask in the side panel, closed. The deal's
 * name in the breadcrumb is its menu; delete is last there, for admins.
 */
export default function DealDetailPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { data: deal, isLoading } = useDeal(id);
  const { data: lead } = useLead(deal?.lead_id);
  const { data: activities, isLoading: activitiesLoading } = useDealActivities(id);
  const updateDeal = useUpdateDeal();
  const deleteDeal = useDeleteDeal();
  const { isAdmin, isWriter } = useAuth();
  const addActivity = useAddDealActivity();
  const updateActivity = useUpdateDealActivity();
  const { data: teams = [] } = useDealTeams();
  const { data: rates = [] } = useLatestExchangeRates();
  const { data: baseCurrency = homeCurrency() } = useBaseCurrency();
  const { formatCurrency, formatDate, formatDateTime } = usePlatformFormat();
  const [showLostDialog, setShowLostDialog] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  // Activity (what happens) open by default, details (what we know) closed —
  // the details panel keeps the old 'deal' key, so a remembered choice holds.
  const panel = useSidePanelState('deal-activity', 'tasks', true);
  const detailsPanel = useSidePanelState('deal', 'info');
  const { data: openTasks = [] } = useCrmTasks({ dealId: id });
  const stageOptions = useDealStageOptions();
  // Why the deal stands where it does, when a fact moved it there (a quote
  // sent or accepted, an agreement signed) and nobody has moved it since.
  const { data: history = [] } = useDealHistory(id);
  const lastMove = history.find((h) => h.field === 'stage');
  const movedBecause = lastMove?.reason && lastMove.new_value === deal?.stage ? lastMove.reason : null;
  // Both remembered open, then the window shrank: keep the Activity panel.
  useEffect(() => {
    if (panel.open && detailsPanel.open && window.innerWidth < BOTH_FIT) detailsPanel.setOpen(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  if (isLoading) {
    return (
      <AdminLayout>
        <div className="flex items-center justify-center h-64">
          <p>Loading...</p>
        </div>
      </AdminLayout>
    );
  }

  if (!deal) {
    return (
      <AdminLayout>
        <div className="flex flex-col items-center justify-center h-64 gap-4">
          <p>Deal not found</p>
          <Button variant="outline" onClick={() => navigate('/admin/deals')}>
            Back to deals
          </Button>
        </div>
      </AdminLayout>
    );
  }

  // The amount says what it is: the order value, with the price per month and
  // the term beside it when something recurs; an estimate is called one.
  const worth = dealValue(deal, 'tcv');
  const money = (cents: number) => formatCurrency(cents, deal.currency, { minimumFractionDigits: 0 });
  const formattedValue = money(worth.orderValueCents);
  const valueKind = !worth.hasLines ? 'estimated' : worth.termAssumed ? 'order value over 12 months' : 'order value';
  const valueContext = dealValueContext(worth, money);
  const convertedCents =
    deal.currency && deal.currency.toUpperCase() !== baseCurrency.toUpperCase()
      ? convertAmount(worth.orderValueCents, deal.currency, baseCurrency, rates)
      : null;
  const convertedLabel =
    convertedCents != null
      ? formatCurrency(convertedCents, baseCurrency, { minimumFractionDigits: 0 })
      : null;
  const dealTeamId = (deal as any).team_id as string | null | undefined;

  const handleStageChange = (newStage: DealStage) => {
    if (newStage === 'closed_lost' && deal.stage !== 'closed_lost') {
      // Lost discipline: capture the reason before committing the transition.
      setShowLostDialog(true);
      return;
    }
    updateDeal.mutate({ id: deal.id, stage: newStage });
  };

  const handleAddActivity = (activity: { type: ActivityType; title?: string; description?: string; scheduledAt?: string }) => {
    addActivity.mutate({
      dealId: deal.id,
      type: activity.type,
      title: activity.title,
      description: activity.description,
      scheduledAt: activity.scheduledAt || undefined,
    });
  };

  const handleMarkComplete = (activityId: string) => {
    updateActivity.mutate({
      id: activityId,
      dealId: deal.id,
      completedAt: new Date().toISOString(),
    });
  };

  const title = dealProductsLabel(deal, deal.product?.name) || 'Unnamed Deal';
  const contactName = lead?.name || lead?.email || null;
  const iconBtn = 'h-8 w-8 p-0 text-muted-foreground hover:text-foreground';
  // A timestamp as a short day ("3 dec") — the line under the title is a glance.
  const day = (ts: string) => formatDateTime(ts, { year: 'numeric', month: 'short', day: 'numeric', hour: undefined, minute: undefined });
  const copyLink = async () => {
    await navigator.clipboard.writeText(window.location.href);
    toast.success('Link copied — colleagues with access open this deal');
  };
  // Opening one panel closes the other unless the window holds both beside
  // the deal (BOTH_FIT); a sheet on a phone is one at a time anyway.
  const togglePanel = (which: 'activity' | 'details') => {
    const [mine, other] = which === 'activity' ? [panel, detailsPanel] : [detailsPanel, panel];
    if (!mine.open && other.open && window.innerWidth < BOTH_FIT) other.setOpen(false);
    mine.toggle();
  };
  const showHistory = () => {
    if (detailsPanel.open && window.innerWidth < BOTH_FIT) detailsPanel.setOpen(false);
    panel.show('history');
  };

  /*
   * The Activity panel: what HAPPENS with the deal over time — the tasks
   * ahead, the log of calls and meetings, the notes, what the agents changed
   * and the change history. Open by default on a wide screen.
   */
  const sections: SidePanelSection[] = [
    {
      id: 'tasks',
      label: 'Tasks',
      count: openTasks.length || null,
      content: <CrmTasksCard dealId={deal.id} bare />,
    },
    {
      // Calls, emails, meetings and notes on the deal (deal_activities).
      id: 'log',
      label: 'Log',
      content: (
        <ActivityTimeline
          activities={activities || []}
          onAddActivity={handleAddActivity}
          onMarkComplete={handleMarkComplete}
          isLoading={activitiesLoading}
          bare
        />
      ),
    },
    {
      // Notes, to-dos, calls and meetings (the universal entity activity).
      id: 'notes',
      label: 'Notes',
      content: <EntityActivityTimeline entityType="deal" entityId={deal.id} bare />,
    },
    {
      // What FlowPilot and the connected agents changed on the deal.
      id: 'agents',
      label: 'Agents',
      content: <AgentWorkList scope={{ dealId: deal.id }} empty="No agent has changed anything on this deal yet." />,
    },
    {
      // What moved, when, by whom.
      id: 'history',
      label: 'Change history',
      collapsed: true,
      content: <DealHistoryTimeline dealId={deal.id} />,
    },
  ];

  /*
   * The side panel: what we KNOW about the deal, closed until asked for.
   */
  const detailSections: SidePanelSection[] = [
    {
      id: 'info',
      label: 'Deal',
      content: (
        <div className="space-y-2.5 text-[13px]">
            {(deal.line_items?.length || deal.product) && (
              <div className="flex items-center gap-2.5">
                <Package className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
                <span>{dealProductsLabel(deal, deal.product?.name)}</span>
              </div>
            )}
            <div className="flex items-start gap-2.5">
              <DollarSign className="mt-0.5 h-3.5 w-3.5 shrink-0 text-muted-foreground" />
              <span className="tabular-nums">
                {formattedValue} <span className="text-muted-foreground">{valueKind}</span>
                {valueContext && <span className="block text-muted-foreground">{valueContext}</span>}
                {convertedLabel && <span className="block text-muted-foreground">≈ {convertedLabel} ({baseCurrency})</span>}
              </span>
            </div>
            <div className="flex items-center gap-2.5">
              <Calendar className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
              <span>Created {formatDateTime(deal.created_at, { year: 'numeric', month: 'long', day: 'numeric', hour: undefined, minute: undefined })}</span>
            </div>
            {deal.closed_at && (
              <div className="flex items-center gap-2.5">
                <Calendar className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
                <span>Closed {formatDateTime(deal.closed_at, { year: 'numeric', month: 'long', day: 'numeric', hour: undefined, minute: undefined })}</span>
              </div>
            )}
            <div className="flex items-center gap-2.5">
              <Users className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
              <Select
                value={dealTeamId || 'none'}
                onValueChange={(v) => updateDeal.mutate({ id: deal.id, team_id: v === 'none' ? null : v } as any)}
              >
                <SelectTrigger className="h-8 text-xs" aria-label="Team"><SelectValue placeholder="No team" /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="none">No team</SelectItem>
                  {teams.map((t) => <SelectItem key={t.id} value={t.id}>{t.name}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
                  </div>
      ),
    },
    {
      id: 'contact',
      label: 'Contact',
      hidden: !lead,
      content: lead ? (
        <div className="space-y-2.5 text-[13px]">
              <div className="flex items-center gap-2.5">
                <User className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
                <Link to={`/admin/leads/${lead.id}`} className="truncate hover:underline">{contactName}</Link>
              </div>
              {lead.companies?.name && (
                <div className="flex items-center gap-2.5">
                  <Building className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
                  <span>{lead.companies.name}</span>
                </div>
              )}
                    </div>
      ) : null,
    },
    {
      id: 'tags',
      label: 'Tags',
      content: <EntityTags entityType="deal" entityId={deal.id} scope="deal" />,
    },
    {
      id: 'followers',
      label: 'Followers',
      content: <EntityFollowers entityType="deal" entityId={deal.id} compact />,
    },
    {
      // What agents worked out about this deal.
      id: 'reports',
      label: 'Reports',
      collapsed: true,
      content: id ? <SubjectReports subjectType="deal" subjectId={id} /> : null,
    },
  ];

  // Ask is a conversation, not a part of the record: the button in the
  // panel's head turns the panel into it, and back.
  const ask = isWriter ? (
    <AskTab
      subject={`the deal "${title}" (deal id ${deal.id})`}
      intro="Ask FlowPilot about this deal. Your question opens in FlowChat, where it reads the deal, its quotes, tasks and the contact's history."
      suggestions={[
        'Summarise where this deal stands',
        'What is the next step to close it, and why?',
        'Draft a follow-up email to the contact',
      ]}
    />
  ) : undefined;

  return (
    <AdminLayout>
      {/* The top bar: the deal and its menu on the left, what you do next
          and the two panels on the right. */}
      <div className="mb-6 flex flex-wrap items-center justify-between gap-2">
        <nav aria-label="Breadcrumb" className="flex min-w-0 items-center gap-1 text-[13px] text-muted-foreground">
          <Link to="/admin/deals" className="shrink-0 hover:text-foreground">Deals</Link>
          <span aria-hidden="true">/</span>
          <RecordTitleMenu name={title} label={`${title} — actions`}>
            {lead && (
              <DropdownMenuItem onSelect={() => navigate(`/admin/leads/${lead.id}`)}>Open contact</DropdownMenuItem>
            )}
            <DropdownMenuItem onSelect={showHistory}>Change history</DropdownMenuItem>
            <DropdownMenuItem onSelect={copyLink}>Copy link</DropdownMenuItem>
            {/* Admin-only hard delete, for test and training data. A real lost
                deal is moved to closed_lost — deleting rewrites funnel history,
                which is why the agent surface refuses this verb entirely. */}
            {isAdmin && (
              <>
                <DropdownMenuSeparator />
                <DropdownMenuItem onSelect={() => setConfirmDelete(true)} className="text-destructive focus:text-destructive">
                  Delete deal
                </DropdownMenuItem>
              </>
            )}
          </RecordTitleMenu>
        </nav>
        <div className="flex items-center gap-1">
          {lead && (
            <Button variant="ghost" size="sm" onClick={() => navigate(`/admin/leads/${lead.id}`)}>Open contact</Button>
          )}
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
            className={cn(iconBtn, panel.open && 'bg-muted text-foreground')}
            onClick={() => togglePanel('activity')}
            aria-label={panel.open ? 'Hide activity' : 'Show activity'}
            aria-pressed={panel.open}
            title="Activity — tasks, log, notes, agents, history"
          >
            <Activity className="h-4 w-4" />
          </Button>
          <Button
            variant="ghost"
            size="sm"
            className={cn(iconBtn, detailsPanel.open && 'bg-muted text-foreground')}
            onClick={() => togglePanel('details')}
            aria-label={detailsPanel.open ? 'Hide deal details' : 'Show deal details'}
            aria-pressed={detailsPanel.open}
            title="Details — value, team, contact, tags, followers, reports, Ask"
          >
            <PanelRight className="h-4 w-4" />
          </Button>
        </div>
      </div>

      <div className="flex items-start gap-6">
        <main className="min-w-0 flex-1">
          <ReadingColumn width="record" className="space-y-10 pb-24">
          <header>
            <h1 className="text-3xl font-semibold leading-tight tracking-tight">{title}</h1>
            {/* ONE line: with whom, how much, by when. */}
            <p className="mt-2 flex flex-wrap items-center gap-x-1.5 text-[13px] text-muted-foreground">
              {lead && (
                <>
                  <Link to={`/admin/leads/${lead.id}`} className="hover:text-foreground">{contactName}</Link>
                  <span aria-hidden="true">·</span>
                </>
              )}
              <span className="tabular-nums" data-testid="deal-header-value">
                {formattedValue} {valueKind}{valueContext ? ` (${valueContext})` : ''}
              </span>
              {deal.expected_close && (
                <>
                  <span aria-hidden="true">·</span>
                  <span>Expected {formatDate(deal.expected_close, { year: 'numeric', month: 'short', day: 'numeric' })}</span>
                </>
              )}
              <span aria-hidden="true">·</span>
              <span>Created {day(deal.created_at)}</span>
            </p>
            <div className="mt-4 flex flex-wrap items-center gap-3">
              <span className="text-[13px] text-muted-foreground">Stage:</span>
              <Select value={deal.stage} onValueChange={handleStageChange}>
                <SelectTrigger className="h-8 w-40 text-[13px]" aria-label="Stage">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {/* The business's own board — the columns of the kanban. */}
                  {stageOptions.map((s) => (
                    <SelectItem key={s.key} value={s.key}>{s.name}</SelectItem>
                  ))}
                  {/* A stage taken off the board still names the deals left in it. */}
                  {!stageOptions.some((s) => s.key === deal.stage) && (
                    <SelectItem value={deal.stage}>{getDealStageInfo(deal.stage).label}</SelectItem>
                  )}
                </SelectContent>
              </Select>
              {movedBecause && (
                <span className="text-[13px] text-muted-foreground" data-testid="deal-moved-because">
                  Moved here by itself: {movedBecause}
                </span>
              )}
            </div>
          </header>

          {deal.notes && <p className="whitespace-pre-wrap text-[15px] leading-relaxed">{deal.notes}</p>}

          {/* Lost reason (Odoo lost discipline) — shown while the deal is lost */}
          {deal.stage === 'closed_lost' && (deal.lost_reason || deal.lost_note) && (
            <section className="rounded-lg bg-destructive/5 px-4 py-3 text-sm">
              <p className="font-medium">
                Lost{deal.lost_reason ? ` · ${lostReasonLabel(deal.lost_reason)}` : ''}
              </p>
              {deal.lost_note && <p className="mt-1 text-muted-foreground">{deal.lost_note}</p>}
              <p className="mt-1 text-xs text-muted-foreground">Re-opening (moving to an active stage) clears the lost reason.</p>
            </section>
          )}

          {/* What is being sold: lines, term, the calculation, and whether the
              figures are the seller's estimate or a quote's. */}
          <DealValueCard deal={deal} canEdit={isWriter} />

          {/* The deal's chain — quotes, the agreement, the services, the
              invoices — and the step that is next: part of the deal itself.
              Its tasks, log and notes are the Activity panel's. */}
          <DealTrailCard
            dealId={deal.id}
            leadId={deal.lead_id}
            canEdit={isWriter}
            agreementStart={{
              counterparty_name: deal.lead?.company?.name || deal.lead?.name || '',
              counterparty_email: deal.lead?.email ?? '',
              company_id: deal.lead?.company?.id,
              currency: deal.currency,
              term_months: deal.term_months ?? null,
              value_cents: deal.value_cents,
            }}
          />
          </ReadingColumn>
        </main>

        <SidePanel
          label="Deal activity"
          title="Activity"
          sections={sections}
          active={panel.tab}
          onActiveChange={panel.setTab}
          open={panel.open}
          onOpenChange={panel.setOpen}
        />
        <SidePanel
          label="Deal details"
          title="Details"
          sections={detailSections}
          ask={ask}
          active={detailsPanel.tab}
          onActiveChange={detailsPanel.setTab}
          open={detailsPanel.open}
          onOpenChange={detailsPanel.setOpen}
        />
      </div>

      <AlertDialog open={confirmDelete} onOpenChange={setConfirmDelete}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete this deal?</AlertDialogTitle>
            <AlertDialogDescription>
              This permanently removes the deal from the pipeline and its
              history from funnel statistics. Use it for test and training
              data. For a real deal that didn't close, choose{' '}
              <strong>Closed Lost</strong> instead — that keeps your
              win-rate honest.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              onClick={() =>
                deleteDeal.mutate(
                  { id: deal.id, lead_id: deal.lead_id },
                  { onSuccess: () => navigate('/admin/deals') },
                )
              }
            >
              Delete deal
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Lost reason prompt (Odoo lost discipline) */}
      <LostReasonDialog
        open={showLostDialog}
        entityLabel="deal"
        isPending={updateDeal.isPending}
        onCancel={() => setShowLostDialog(false)}
        onConfirm={(reason, note) => {
          updateDeal.mutate(
            {
              id: deal.id,
              stage: 'closed_lost',
              lost_reason: reason,
              lost_note: note || null,
            },
            { onSettled: () => setShowLostDialog(false) },
          );
        }}
      />
    </AdminLayout>
  );
}
