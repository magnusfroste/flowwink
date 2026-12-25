import { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Plus, Briefcase, TrendingUp, Trophy, ArrowRight } from 'lucide-react';
import { useDeals, useDealValue, ACTIVE_STAGES, STAGE_PROBABILITY, type DealStage } from '@/hooks/useDeals';
import { dealProductsLabel } from '@/lib/recurring-value';
import { usePipelineStages } from '@/hooks/usePipelineStages';
import { DealDialog } from './deals/DealDialog';
import { useIsModuleEnabled } from '@/hooks/useModules';
import { usePlatformFormat } from '@/hooks/usePlatformFormat';
import { formatTotals, sumByCurrency } from '@/lib/currency-totals';

interface DealSectionProps {
  leadId: string;
  /**
   * `panel`: a section of the contact's side panel — every deal on its own
   * line (value, stage, what it is), linked to the deal, and a quiet
   * "New deal". No card: the panel is the frame.
   */
  variant?: 'card' | 'panel';
}

/**
 * Compact deal summary for the contact detail page.
 * Pipedrive/HubSpot pattern: contact view shows summary + deep link;
 * full pipeline management lives in /admin/deals.
 */
export function DealSection({ leadId, variant = 'card' }: DealSectionProps) {
  // Admin view: the business's format and its decimals setting.
  const { formatCurrency: formatPrice } = usePlatformFormat();
  // A deal's sums drop a trailing ",00", as on the deal page; the site's
  // amount_decimals setting still caps them (whole kronor) when it says so.
  const DEAL_DIGITS = { minimumFractionDigits: 0 };
  const isDealsEnabled = useIsModuleEnabled('deals');
  const { data: deals = [], isLoading } = useDeals(leadId);
  // The amount in the pipeline's basis, with what it is beside it.
  const valueOf = useDealValue();
  const [dialogOpen, setDialogOpen] = useState(false);
  // Open/probability come from the configured pipeline (same rows as the
  // kanban columns); the hardcoded lists are only the pre-load fallback.
  const { data: stageConfig = [] } = usePipelineStages('deal');
  const isOpenStage = (stage: string) =>
    stageConfig.length
      ? stageConfig.some((s) => s.key === stage && !s.is_won && !s.is_lost)
      : ACTIVE_STAGES.includes(stage as DealStage);
  const probabilityOf = (stage: string) => {
    const cfg = stageConfig.find((s) => s.key === stage);
    if (cfg?.probability != null) return cfg.probability / 100;
    return STAGE_PROBABILITY[stage as DealStage] ?? 0;
  };

  // The process flow's "Create deal" button lives in a sibling component; it
  // used to only scroll here, which reads as "nothing happened" when the
  // section is already in view. A create button must create — it dispatches
  // this event and we open the dialog.
  useEffect(() => {
    const open = () => setDialogOpen(true);
    window.addEventListener('flowwink:open-create-deal', open);
    return () => window.removeEventListener('flowwink:open-create-deal', open);
  }, []);

  if (!isDealsEnabled) return null;

  const activeDeals = deals.filter((d) => isOpenStage(d.stage));
  const wonDeals = deals.filter((d) => d.stage === 'closed_won');

  const pipelineValue = sumByCurrency(activeDeals, (d) => valueOf(d).cents, (d) => d.currency);
  const weightedValue = sumByCurrency(activeDeals, (d) => Math.round(valueOf(d).cents * probabilityOf(d.stage)), (d) => d.currency);
  const wonValue = sumByCurrency(wonDeals, (d) => valueOf(d).cents, (d) => d.currency);

  const stageName = (stage: string) =>
    stageConfig.find((st) => st.key === stage)?.name ?? stage.replace(/_/g, ' ');

  if (variant === 'panel') {
    if (isLoading) return <p className="text-xs text-muted-foreground">Loading…</p>;
    return (
      <div className="space-y-3 text-[13px]">
        {deals.length === 0 ? (
          <p className="text-xs text-muted-foreground">No deals yet.</p>
        ) : (
          <>
            <p className="text-xs text-muted-foreground">
              {activeDeals.length > 0 && <>{activeDeals.length} open · {formatTotals(pipelineValue, formatPrice, DEAL_DIGITS)} · ~{formatTotals(weightedValue, formatPrice, DEAL_DIGITS)} weighted</>}
              {activeDeals.length > 0 && wonDeals.length > 0 && <br />}
              {wonDeals.length > 0 && <>{wonDeals.length} won · {formatTotals(wonValue, formatPrice, DEAL_DIGITS)}</>}
            </p>
            <ul className="-mx-2 space-y-0.5">
              {deals.map((d) => {
                const v = valueOf(d);
                const what = dealProductsLabel(d, d.product?.name) || d.notes;
                return (
                  <li key={d.id}>
                    <Link to={`/admin/deals/${d.id}`} className="block rounded-md px-2 py-1.5 hover:bg-muted">
                      <span className="flex items-baseline justify-between gap-2">
                        <span className="font-medium tabular-nums">
                          {formatPrice(v.cents, d.currency, { minimumFractionDigits: 0 })}
                          {v.suffix && <span className="ml-1 text-xs font-normal text-muted-foreground">{v.suffix}</span>}
                        </span>
                        <span className="shrink-0 text-xs capitalize text-muted-foreground">{stageName(d.stage)}</span>
                      </span>
                      {what && <span className="block truncate text-xs text-muted-foreground">{what}</span>}
                    </Link>
                  </li>
                );
              })}
            </ul>
          </>
        )}
        <div className="flex items-center gap-1">
          <Button size="sm" variant="ghost" className="-ml-2 h-7 px-2 text-xs" onClick={() => setDialogOpen(true)}>
            <Plus className="mr-1 h-3.5 w-3.5" /> New deal
          </Button>
          {deals.length > 0 && (
            <Button size="sm" variant="ghost" className="h-7 px-2 text-xs text-muted-foreground" asChild>
              <Link to="/admin/deals">Pipeline <ArrowRight className="ml-1 h-3.5 w-3.5" /></Link>
            </Button>
          )}
        </div>
        <DealDialog open={dialogOpen} onOpenChange={setDialogOpen} leadId={leadId} />
      </div>
    );
  }

  if (isLoading) {
    return (
      <Card>
        <CardContent className="py-6">
          <div className="flex justify-center">
            <div className="animate-spin rounded-full h-5 w-5 border-b-2 border-primary" />
          </div>
        </CardContent>
      </Card>
    );
  }

  return (
    <>
      <Card>
        <CardContent className="py-5">
          <div className="flex items-center justify-between gap-4 flex-wrap">
            <div className="flex items-center gap-3">
              <div className="h-10 w-10 rounded-lg bg-primary/10 flex items-center justify-center shrink-0">
                <Briefcase className="h-5 w-5 text-primary" />
              </div>
              <div>
                <h3 className="font-semibold text-sm">Deals</h3>
                {deals.length === 0 ? (
                  <p className="text-xs text-muted-foreground">No deals yet</p>
                ) : (
                  <div className="flex items-center gap-3 text-xs text-muted-foreground mt-0.5">
                    {activeDeals.length > 0 && (
                      <span className="flex items-center gap-1">
                        <TrendingUp className="h-3 w-3" />
                        {activeDeals.length} open · {formatTotals(pipelineValue, formatPrice, DEAL_DIGITS)}
                      </span>
                    )}
                    {wonDeals.length > 0 && (
                      <span className="flex items-center gap-1 text-success">
                        <Trophy className="h-3 w-3" />
                        {wonDeals.length} won · {formatTotals(wonValue, formatPrice, DEAL_DIGITS)}
                      </span>
                    )}
                  </div>
                )}
              </div>
            </div>

            <div className="flex items-center gap-2">
              {activeDeals.length > 0 && (
                <Badge variant="secondary" className="font-mono text-xs">
                  ~{formatTotals(weightedValue, formatPrice, DEAL_DIGITS)} weighted
                </Badge>
              )}
              <Button size="sm" variant="outline" onClick={() => setDialogOpen(true)}>
                <Plus className="h-4 w-4 mr-1" />
                New Deal
              </Button>
              {deals.length > 0 && (
                <Button size="sm" variant="ghost" asChild>
                  <Link to="/admin/deals">
                    Open pipeline
                    <ArrowRight className="h-4 w-4 ml-1" />
                  </Link>
                </Button>
              )}
            </div>
          </div>
        </CardContent>
      </Card>

      <DealDialog open={dialogOpen} onOpenChange={setDialogOpen} leadId={leadId} />
    </>
  );
}
