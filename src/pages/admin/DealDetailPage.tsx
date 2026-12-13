import { useState } from 'react';
import { toast } from 'sonner';
import { SubjectReports } from '@/components/admin/reports/SubjectReports';
import { useParams, useNavigate, Link } from 'react-router-dom';
import { AdminLayout } from '@/components/admin/AdminLayout';
import { Button } from '@/components/ui/button';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { useDeal, useUpdateDeal, useDeleteDeal, type DealStage } from '@/hooks/useDeals';
import { useAuth } from '@/hooks/useAuth';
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
import { DealQuotesCard } from '@/components/admin/deals/DealQuotesCard';
import { CrmTasksCard } from '@/components/admin/crm/CrmTasksCard';
import { DealHistoryTimeline } from '@/components/admin/deals/DealHistoryTimeline';
import { LostReasonDialog, lostReasonLabel } from '@/components/admin/crm/LostReasonDialog';
import { SidePanel, type SidePanelTab } from '@/components/admin/side-panel/SidePanel';
import { ReadingColumn } from '@/components/admin/side-panel/ReadingColumn';
import { AskTab } from '@/components/admin/side-panel/AskTab';
import { useSidePanelState } from '@/hooks/useSidePanelState';
import { useDealTeams, useLatestExchangeRates, useBaseCurrency, convertAmount } from '@/hooks/useDealsParity';
import { Building, Calendar, DollarSign, MoreHorizontal, Package, PanelRight, Share, User, Users } from 'lucide-react';
import { cn } from '@/lib/utils';
import { usePlatformFormat } from '@/hooks/usePlatformFormat';
import { homeCurrency } from '@/lib/platform-fallbacks';

/**
 * A deal, on the admin-surface rule (docs/contributing/admin-surfaces.md,
 * 2026-12-13): the work in the middle — where it stands, quotes, next steps,
 * what happened — and what the page knows ABOUT the deal (value details, team,
 * tags, followers, the contact, its change history, reports) in the side
 * panel, closed until asked for. Delete is behind ···, never beside the work.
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
  const panel = useSidePanelState('deal', 'info');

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

  const formattedValue = formatCurrency(deal.value_cents, deal.currency, { minimumFractionDigits: 0 });
  const convertedCents =
    deal.currency && deal.currency.toUpperCase() !== baseCurrency.toUpperCase()
      ? convertAmount(deal.value_cents, deal.currency, baseCurrency, rates)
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

  const title = deal.product?.name || 'Unnamed Deal';
  const contactName = lead?.name || lead?.email || null;
  const iconBtn = 'h-8 w-8 p-0 text-muted-foreground hover:text-foreground';
  // A timestamp as a short day ("3 dec") — the line under the title is a glance.
  const day = (ts: string) => formatDateTime(ts, { year: 'numeric', month: 'short', day: 'numeric', hour: undefined, minute: undefined });
  const copyLink = async () => {
    await navigator.clipboard.writeText(window.location.href);
    toast.success('Link copied — colleagues with access open this deal');
  };

  /*
   * The side panel: what this page knows ABOUT the deal, closed until asked
   * for. The middle keeps the work — stage, quotes, tasks, activity.
   */
  const tabs: SidePanelTab[] = [
    {
      id: 'info',
      label: 'Info',
      content: (
        <div className="space-y-6 text-[13px]">
          <section className="space-y-2.5">
            <h4 className="text-xs font-medium text-muted-foreground">Deal</h4>
            {deal.product && (
              <div className="flex items-center gap-2.5">
                <Package className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
                <span>{deal.product.name}</span>
              </div>
            )}
            <div className="flex items-center gap-2.5">
              <DollarSign className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
              <span className="tabular-nums">
                {formattedValue}
                {convertedLabel && <span className="text-muted-foreground"> · ≈ {convertedLabel} ({baseCurrency})</span>}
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
          </section>

          {lead && (
            <section className="space-y-2.5">
              <h4 className="text-xs font-medium text-muted-foreground">Contact</h4>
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
            </section>
          )}

          <section className="space-y-2">
            <h4 className="text-xs font-medium text-muted-foreground">Tags</h4>
            <EntityTags entityType="deal" entityId={deal.id} scope="deal" />
          </section>

          <section className="space-y-2">
            <h4 className="text-xs font-medium text-muted-foreground">Followers</h4>
            <EntityFollowers entityType="deal" entityId={deal.id} compact />
          </section>
        </div>
      ),
    },
    {
      // Change history — what moved, when, by whom.
      id: 'history',
      label: 'History',
      content: <DealHistoryTimeline dealId={deal.id} />,
    },
    {
      // What agents worked out about this deal.
      id: 'reports',
      label: 'Reports',
      content: id ? <SubjectReports subjectType="deal" subjectId={id} /> : null,
    },
    {
      id: 'ask',
      label: 'Ask',
      hidden: !isWriter,
      content: (
        <AskTab
          subject={`the deal "${title}" (deal id ${deal.id})`}
          intro="Ask FlowPilot about this deal. Your question opens in FlowChat, where it reads the deal, its quotes, tasks and the contact's history."
          suggestions={[
            'Summarise where this deal stands',
            'What is the next step to close it, and why?',
            'Draft a follow-up email to the contact',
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
          <Link to="/admin/deals" className="shrink-0 hover:text-foreground">Deals</Link>
          <span aria-hidden="true">/</span>
          <span className="truncate text-foreground">{title}</span>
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
            onClick={panel.toggle}
            aria-label={panel.open ? 'Hide deal details' : 'Show deal details'}
            aria-pressed={panel.open}
            title="Info, history, reports"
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
              <DropdownMenuItem onSelect={() => panel.show('history')}>Change history</DropdownMenuItem>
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
            </DropdownMenuContent>
          </DropdownMenu>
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
              <span className="tabular-nums">{formattedValue}</span>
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
                  <SelectItem value="proposal">Proposal</SelectItem>
                  <SelectItem value="negotiation">Negotiation</SelectItem>
                  <SelectItem value="closed_won">Closed Won</SelectItem>
                  <SelectItem value="closed_lost">Closed Lost</SelectItem>
                </SelectContent>
              </Select>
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

          {/* Quotes attached to this deal */}
          <DealQuotesCard dealId={deal.id} leadId={deal.lead_id} />

          {/* The deal's next steps — the same crm_tasks the kanban chip and the
              overdue stripe read, so what is scheduled here is what the board
              shows. Schedule activity, as Odoo has it, on the deal itself. */}
          <CrmTasksCard dealId={deal.id} />

          {/* Activity Timeline (legacy deal_activities) */}
          <ActivityTimeline
            activities={activities || []}
            onAddActivity={handleAddActivity}
            onMarkComplete={handleMarkComplete}
            isLoading={activitiesLoading}
          />

          {/* Universal activity timeline (notes / todos / calls / meetings) */}
          <EntityActivityTimeline entityType="deal" entityId={deal.id} title="Notes & Tasks" />
          </ReadingColumn>
        </main>

        <SidePanel
          label="Deal details"
          tabs={tabs}
          active={panel.tab}
          onActiveChange={panel.setTab}
          open={panel.open}
          onOpenChange={panel.setOpen}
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
