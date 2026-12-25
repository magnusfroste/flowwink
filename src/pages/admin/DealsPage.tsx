import { useState, Fragment } from 'react';
import { Link } from 'react-router-dom';
import { AdminLayout } from '@/components/admin/AdminLayout';
import { AdminPageHeader } from '@/components/admin/AdminPageHeader';
import { LensToggle } from '@/components/admin/LensToggle';
import { useOwnershipLens } from '@/hooks/useOwnershipLens';
import { useDealStageOptions } from '@/hooks/usePipelineStages';
import { applyLens } from '@/lib/ownership';
import { AdminPageContainer } from '@/components/admin/AdminPageContainer';
import { StatCard } from '@/components/admin/StatCard';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { Label } from '@/components/ui/label';
import { Skeleton } from '@/components/ui/skeleton';
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group';
import { Plus, Briefcase, TrendingUp, Trophy, LayoutGrid, List, Target, Calendar, Settings2 } from 'lucide-react';
import { useDeals, useUpdateDeal, useDealStats, getDealStageInfo, type DealStage } from '@/hooks/useDeals';
import { DealKanban } from '@/components/admin/DealKanban';
import { StaleDealsCard } from '@/components/admin/deals/StaleDealsCard';
import { PipelineSummary } from '@/components/admin/deals/PipelineSummary';
import { ScheduleNextActivityDialog } from '@/components/admin/deals/ScheduleNextActivityDialog';
import { LostReasonDialog } from '@/components/admin/crm/LostReasonDialog';
import { SavedViewsMenu } from '@/components/admin/SavedViewsMenu';
import { groupRows } from '@/lib/group-by';
import { useTeamProfiles } from '@/hooks/useFlowtable';
import { DealTeamsPanel } from '@/components/admin/deals/DealTeamsPanel';
import { OdooLensCard } from '@/components/admin/crm/OdooLensCard';
import { DealTemplatesPanel } from '@/components/admin/deals/DealTemplatesPanel';
import { useDealTeams, useLatestExchangeRates, useBaseCurrency, convertAmount } from '@/hooks/useDealsParity';
import { usePlatformFormat } from '@/hooks/usePlatformFormat';
import { useSalesPipelineSettings, useUpdateSalesPipelineSettings, type SalesPipelineSettings } from '@/hooks/useSiteSettings';
import { dealProductsLabel, dealValue, dealValueContext } from '@/lib/recurring-value';
import { DealDialog } from '@/components/admin/deals/DealDialog';
import type { Deal } from '@/hooks/useDeals';
import { useOpenOnQueryParam } from '@/hooks/useOpenOnQueryParam';
import { EmptyState } from '@/components/ui/empty-state';
import { LoadDemoDataButton } from '@/components/admin/LoadDemoDataButton';
import { homeCurrency } from '@/lib/platform-fallbacks';

type ViewMode = 'kanban' | 'table';
/** The table's Group by — the first thing an Odoo user reaches for. */
type DealGroupBy = 'none' | 'owner' | 'stage' | 'team' | 'company';
const DEAL_GROUP_BY: DealGroupBy[] = ['none', 'owner', 'stage', 'team', 'company'];

/** A deal's sums drop a trailing ",00", as on the deal page; the site's
 * amount_decimals setting still caps them (whole kronor) when it says so. */
const DEAL_DIGITS = { minimumFractionDigits: 0 };

export default function DealsPage() {
  const { formatDate, formatDateTime, formatCurrency } = usePlatformFormat();
  const { data: rawDeals = [], isLoading } = useDeals();
  const { data: stats } = useDealStats();
  const { data: teams = [] } = useDealTeams();
  const { data: rates = [] } = useLatestExchangeRates();
  const { data: baseCurrency = homeCurrency() } = useBaseCurrency();
  const { data: pipelineSettings } = useSalesPipelineSettings();
  const updatePipelineSettings = useUpdateSalesPipelineSettings();
  const valueBasis = pipelineSettings?.deal_value_basis ?? 'arr';
  // The stage dropdown renders the configured pipeline — the same rows the
  // kanban shows as columns. Fallback mirrors the seed until config loads.
  const stageOptions = useDealStageOptions();
  // A deal's value renders with what it is (24 000/mo for 36 months → 288 000
  // ARR by default, the price per month and the term under it); a one-time
  // deal is the plain amount.
  const renderDealValue = (deal: Deal) => {
    const h = dealValue(deal, valueBasis);
    const context = dealValueContext(h, (cents) => formatCurrency(cents, deal.currency, { minimumFractionDigits: 0 }));
    return (
      <>
        {formatCurrency(h.cents, deal.currency, { minimumFractionDigits: 0 })}
        {h.suffix && <span className="text-xs text-muted-foreground font-normal ml-1">{h.suffix}</span>}
        {context && <div className="text-xs text-muted-foreground font-normal">{context}</div>}
      </>
    );
  };
  const updateDeal = useUpdateDeal();
  const [dialogOpen, setDialogOpen] = useState(false);
  useOpenOnQueryParam('new', '1', () => setDialogOpen(true));
  const [viewMode, setViewMode] = useState<ViewMode>('kanban');
  const [groupBy, setGroupBy] = useState<DealGroupBy>('none');
  const { data: teamProfiles = [] } = useTeamProfiles();
  const [activeViewId, setActiveViewId] = useState<string | null>(null);
  const [teamFilter, setTeamFilter] = useState<string>('all');
  const [showSetup, setShowSetup] = useState(false);
  const [scheduleFor, setScheduleFor] = useState<{ deal: any; stage: DealStage } | null>(null);
  const [lostFor, setLostFor] = useState<string | null>(null);

  const { lens, uid, coveredUids } = useOwnershipLens();
  // Lens composes with the team filter; stat cards stay unlensed on purpose.
  const teamDeals = teamFilter === 'all' ? rawDeals : rawDeals.filter((d: any) => (d as any).team_id === teamFilter);
  const deals = applyLens(teamDeals, 'deals', lens, uid, coveredUids);

  const maybePromptScheduler = (dealId: string, newStage: DealStage) => {
    if (newStage !== 'closed_won' && newStage !== 'closed_lost') return;
    const deal = deals.find(d => d.id === dealId);
    if (!deal) return;
    if (deal.stage === newStage) return;
    setScheduleFor({ deal, stage: newStage });
  };

  const handleStageChange = (dealId: string, stage: DealStage) => {
    const deal = deals.find(d => d.id === dealId);
    if (stage === 'closed_lost' && deal && deal.stage !== 'closed_lost') {
      // Lost discipline: capture the reason before committing the transition.
      setLostFor(dealId);
      return;
    }
    maybePromptScheduler(dealId, stage);
    updateDeal.mutate({ id: dealId, stage });
  };

  const activeDeals = deals.filter(d => d.stage !== 'closed_won' && d.stage !== 'closed_lost');
  const closedDeals = deals.filter(d => d.stage === 'closed_won' || d.stage === 'closed_lost');
  // Group by for the table: one helper shared with the contacts list, so the
  // two surfaces order and label groups the same way.
  const dealGroups = groupRows(
    activeDeals,
    (d) => groupBy === 'owner' ? d.owner_id
      : groupBy === 'stage' ? d.stage
      : groupBy === 'team' ? d.team_id
      : groupBy === 'company' ? d.lead?.company?.name
      : 'all',
    (key) => groupBy === 'owner' ? (teamProfiles.find((t) => t.id === key)?.full_name || teamProfiles.find((t) => t.id === key)?.email || key)
      : groupBy === 'stage' ? (stageOptions.find((st) => st.key === key)?.name || key)
      : groupBy === 'team' ? (teams.find((t) => t.id === key)?.name || key)
      : key,
    groupBy === 'company' ? 'No company' : groupBy === 'team' ? 'No team' : groupBy === 'owner' ? 'Unassigned' : '—',
  );
  // The group header sums the headline figure in the base currency, like the
  // kanban column header does.
  const groupTotal = (rows: Deal[]) => rows.reduce((sum, d) => {
    const h = dealValue(d, valueBasis);
    const converted = d.currency && d.currency.toUpperCase() !== baseCurrency.toUpperCase()
      ? convertAmount(h.cents, d.currency, baseCurrency, rates)
      : h.cents;
    return sum + (converted ?? h.cents);
  }, 0);

  return (
    <AdminLayout>
      <AdminPageContainer>
        <AdminPageHeader title="Deals">
          <LensToggle />
          <div className="flex items-center gap-2">
            <ToggleGroup 
              type="single" 
              value={viewMode} 
              onValueChange={(v) => v && setViewMode(v as ViewMode)}
              className="border rounded-md"
            >
              <ToggleGroupItem value="kanban" aria-label="Kanban view" className="px-3">
                <LayoutGrid className="h-4 w-4" />
              </ToggleGroupItem>
              <ToggleGroupItem value="table" aria-label="Table view" className="px-3">
                <List className="h-4 w-4" />
              </ToggleGroupItem>
            </ToggleGroup>
            {viewMode === 'table' && (
              <Select value={groupBy} onValueChange={(v) => setGroupBy(v as DealGroupBy)}>
                <SelectTrigger className="w-40 h-9" aria-label="Group by"><SelectValue placeholder="Group by" /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="none">No grouping</SelectItem>
                  <SelectItem value="owner">Group by owner</SelectItem>
                  <SelectItem value="stage">Group by stage</SelectItem>
                  <SelectItem value="team">Group by team</SelectItem>
                  <SelectItem value="company">Group by company</SelectItem>
                </SelectContent>
              </Select>
            )}
            <SavedViewsMenu
              scope="deals"
              currentConfig={{ viewMode, groupBy }}
              activeViewId={activeViewId}
              onActiveViewChange={setActiveViewId}
              onApply={(cfg) => {
                if (cfg.viewMode === 'kanban' || cfg.viewMode === 'table') setViewMode(cfg.viewMode);
                setGroupBy(DEAL_GROUP_BY.includes(cfg.groupBy as DealGroupBy) ? (cfg.groupBy as DealGroupBy) : 'none');
              }}
            />
            <Select value={teamFilter} onValueChange={setTeamFilter}>
              <SelectTrigger className="w-40 h-9"><SelectValue placeholder="All teams" /></SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All teams</SelectItem>
                {teams.map((t) => <SelectItem key={t.id} value={t.id}>{t.name}</SelectItem>)}
              </SelectContent>
            </Select>
            {/* Config lives where the work happens: the stages the kanban
                renders are edited one click away, on the Deals tab directly. */}
            <Button variant="outline" asChild>
              <Link to="/admin/pipelines/stages?entity=deal">
                <LayoutGrid className="h-4 w-4 mr-2" />
                Stages
              </Link>
            </Button>
            <Button variant="outline" onClick={() => setShowSetup((s) => !s)}>
              <Settings2 className="h-4 w-4 mr-2" />
              {showSetup ? 'Hide setup' : 'Teams & templates'}
            </Button>
            <Button onClick={() => setDialogOpen(true)}>
              <Plus className="h-4 w-4 mr-2" />
              New Deal
            </Button>
          </div>
        </AdminPageHeader>

        <OdooLensCard surface="deals" />

        {/* Forecast row — the numbers that matter */}
        <div className="grid gap-4 md:grid-cols-4">
          <StatCard
            label="Pipeline Value"
            value={stats ? formatCurrency(stats.totalPipeline, null, DEAL_DIGITS) : null}
            icon={TrendingUp}
            variant="default"
            isLoading={!stats}
            subtext={stats && stats.quotedPipeline > 0
              ? `${formatCurrency(stats.quotedPipeline, null, DEAL_DIGITS)} sent to customers · ${formatCurrency(stats.estimatedPipeline, null, DEAL_DIGITS)} estimated`
              : 'All open deals'}
          />
          <StatCard
            label="Weighted Forecast"
            value={stats ? formatCurrency(Math.round(stats.weightedForecast), null, DEAL_DIGITS) : null}
            icon={Target}
            variant="primary"
            isLoading={!stats}
            subtext="Σ value × win probability"
          />
          <StatCard
            label="Won This Month"
            value={stats ? formatCurrency(stats.wonThisMonth, null, DEAL_DIGITS) : null}
            icon={Trophy}
            variant="success"
            isLoading={!stats}
            subtext={stats ? `${stats.closed_won.count} deal${stats.closed_won.count === 1 ? '' : 's'} closed` : ''}
          />
          <StatCard
            label="In Negotiation"
            value={stats?.negotiation.count}
            icon={Calendar}
            variant="warning"
            isLoading={!stats}
            subtext={stats ? formatCurrency(stats.negotiation.value, null, DEAL_DIGITS) : ''}
          />
        </div>

        {showSetup && (
          <>
            {/* How a recurring deal's value is headlined — configuration, not a
                code branch (recurring-value model). One-time deals are
                unaffected by the choice. */}
            <Card>
              <CardHeader className="pb-3">
                <CardTitle className="text-base">Deal value display</CardTitle>
              </CardHeader>
              <CardContent className="flex items-center gap-3">
                <Label className="text-sm text-muted-foreground shrink-0">
                  Recurring deals show
                </Label>
                <Select
                  value={valueBasis}
                  onValueChange={(v) =>
                    updatePipelineSettings.mutate({ deal_value_basis: v as SalesPipelineSettings['deal_value_basis'] })
                  }
                >
                  <SelectTrigger className="w-64">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="arr">A year of it (ARR) — recommended</SelectItem>
                    <SelectItem value="per_period">Price per period (e.g. 10 000/mo)</SelectItem>
                    <SelectItem value="tcv">Order value over the contract term</SelectItem>
                  </SelectContent>
                </Select>
              </CardContent>
            </Card>
            <DealTeamsPanel />
            <DealTemplatesPanel />
          </>
        )}


        {/* First-run empty state — surfaces demo seeder */}
        {!isLoading && rawDeals.length === 0 && (
          <EmptyState
            icon={Briefcase}
            title="No deals yet"
            description="Deals appear when leads become opportunities. Load a demo pipeline to see the Kanban stages, weighted forecast and stale-deal alerts in action."
            action={
              <LoadDemoDataButton
                moduleId="deals"
                invalidateKeys={[['deals'], ['dealStats']]}
                label="Load demo deals"
              />
            }
            secondaryAction={
              <Button variant="outline" onClick={() => setDialogOpen(true)}>
                <Plus className="h-4 w-4 mr-2" />
                New Deal
              </Button>
            }
          />
        )}

        {/* Kanban View */}
        {viewMode === 'kanban' && rawDeals.length > 0 && (
          <>
            <PipelineSummary deals={deals} />
            <DealKanban
              deals={deals}
              isLoading={isLoading}
              onStageChanged={(d, s) => maybePromptScheduler(d.id, s)}
            />
            <StaleDealsCard daysThreshold={14} />
          </>
        )}

        {/* Table View */}
        {viewMode === 'table' && (
          <>
            {/* Active Deals */}
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <TrendingUp className="h-5 w-5" />
                  Active Deals
                </CardTitle>
              </CardHeader>
              <CardContent>
                {isLoading ? (
                  <div className="space-y-3">
                    {[1, 2, 3].map(i => (
                      <Skeleton key={i} className="h-12 w-full" />
                    ))}
                  </div>
                ) : activeDeals.length === 0 ? (
                  <div className="text-center py-8 text-muted-foreground">
                    <Briefcase className="h-10 w-10 mx-auto mb-3 opacity-50" />
                    <p>No active deals</p>
                    <p className="text-sm">Create a deal to start tracking opportunities</p>
                  </div>
                ) : (
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Deal</TableHead>
                        <TableHead>Contact</TableHead>
                        <TableHead>Value</TableHead>
                        <TableHead>Stage</TableHead>
                        <TableHead>Expected Close</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {dealGroups.map((g) => (
                        <Fragment key={g.key}>
                          {groupBy !== 'none' && (
                            <TableRow className="bg-muted/40 hover:bg-muted/40">
                              <TableCell colSpan={5} className="py-1.5 text-xs font-medium text-muted-foreground">
                                {g.label} · {g.rows.length} · {formatCurrency(groupTotal(g.rows), baseCurrency, DEAL_DIGITS)}
                              </TableCell>
                            </TableRow>
                          )}
                          {g.rows.map(deal => (
                        <TableRow key={deal.id}>
                          <TableCell className="font-medium">
                            {dealProductsLabel(deal, deal.product?.name) || 'Custom deal'}
                          </TableCell>
                          <TableCell>
                            <Link 
                              to={`/admin/leads/${deal.lead_id}`}
                              className="text-primary hover:underline"
                            >
                              View Contact
                            </Link>
                          </TableCell>
                          <TableCell className="font-semibold">
                            {renderDealValue(deal)}
                            {deal.currency && deal.currency.toUpperCase() !== baseCurrency.toUpperCase() && (() => {
                              // Convert the HEADLINE figure, not the stored
                              // amount — otherwise an ARR headline pairs with
                              // another figure's conversion and the two disagree.
                              const h = dealValue(deal, valueBasis);
                              const converted = convertAmount(h.cents, deal.currency, baseCurrency, rates);
                              return converted != null ? (
                                <div className="text-xs text-muted-foreground font-normal">
                                  ≈ {formatCurrency(converted, baseCurrency, DEAL_DIGITS)}{h.suffix ? ` ${h.suffix}` : ''}
                                </div>
                              ) : null;
                            })()}
                          </TableCell>
                          <TableCell>
                            <Select
                              value={deal.stage}
                              onValueChange={(value: DealStage) => handleStageChange(deal.id, value)}
                            >
                              <SelectTrigger className="w-[130px]">
                                <SelectValue />
                              </SelectTrigger>
                              <SelectContent>
                                {/* Options come from the configured pipeline —
                                    the same rows the kanban renders as columns.
                                    A stage the admin adds or deactivates shows
                                    up (or disappears) here too, so the two
                                    surfaces can never disagree again. */}
                                {stageOptions.map((s) => (
                                  <SelectItem key={s.key} value={s.key}>{s.name}</SelectItem>
                                ))}
                              </SelectContent>
                            </Select>
                          </TableCell>
                          <TableCell className="text-muted-foreground">
                            {deal.expected_close 
                              ? formatDate(deal.expected_close, { year: 'numeric', month: 'short', day: 'numeric' })
                              : '—'
                            }
                          </TableCell>
                        </TableRow>
                      ))}
                        </Fragment>
                      ))}
                    </TableBody>
                  </Table>
                )}
              </CardContent>
            </Card>

            {/* Closed Deals */}
            {closedDeals.length > 0 && (
              <Card>
                <CardHeader>
                  <CardTitle className="flex items-center gap-2 text-muted-foreground">
                    Closed Deals
                  </CardTitle>
                </CardHeader>
                <CardContent>
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Deal</TableHead>
                        <TableHead>Contact</TableHead>
                        <TableHead>Value</TableHead>
                        <TableHead>Result</TableHead>
                        <TableHead>Closed At</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {closedDeals.map(deal => {
                        const stageInfo = getDealStageInfo(deal.stage);
                        return (
                          <TableRow key={deal.id} className="opacity-70">
                            <TableCell className="font-medium">
                              {dealProductsLabel(deal, deal.product?.name) || 'Custom deal'}
                            </TableCell>
                            <TableCell>
                              <Link 
                                to={`/admin/leads/${deal.lead_id}`}
                                className="text-primary hover:underline"
                              >
                                View Contact
                              </Link>
                            </TableCell>
                            <TableCell className="font-semibold">
                              {renderDealValue(deal)}
                            </TableCell>
                            <TableCell>
                              <Badge className={stageInfo.color}>
                                {stageInfo.label}
                              </Badge>
                            </TableCell>
                            <TableCell className="text-muted-foreground">
                              {deal.closed_at 
                                ? formatDateTime(deal.closed_at, { year: 'numeric', month: 'short', day: 'numeric', hour: undefined, minute: undefined })
                                : '—'
                              }
                            </TableCell>
                          </TableRow>
                        );
                      })}
                    </TableBody>
                  </Table>
                </CardContent>
              </Card>
            )}
          </>
        )}

        <DealDialog open={dialogOpen} onOpenChange={setDialogOpen} />

        <ScheduleNextActivityDialog
          deal={scheduleFor?.deal ?? null}
          closedAs={scheduleFor?.stage ?? null}
          onOpenChange={(o) => { if (!o) setScheduleFor(null); }}
        />

        {/* Lost reason prompt for the table-view stage select (Odoo lost discipline) */}
        <LostReasonDialog
          open={!!lostFor}
          entityLabel="deal"
          isPending={updateDeal.isPending}
          onCancel={() => setLostFor(null)}
          onConfirm={(reason, note) => {
            if (!lostFor) return;
            updateDeal.mutate(
              { id: lostFor, stage: 'closed_lost', lost_reason: reason, lost_note: note || null },
              { onSettled: () => setLostFor(null) },
            );
            maybePromptScheduler(lostFor, 'closed_lost');
          }}
        />
      </AdminPageContainer>
    </AdminLayout>
  );
}
