import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { DashCard, Subline, QuietEmpty, CouldNotRead } from './_shared';
import { useFiscalYear } from '../FiscalYearContext';
import { cn } from '@/lib/utils';

interface Result {
  closed: number;
  total: number;
  pending: number;
}

export function PeriodStatusCard({ onNavigate }: { onNavigate?: (tabId: string) => void }) {
  const { year, months, label } = useFiscalYear();

  const { data, isLoading, isError } = useQuery({
    queryKey: ['dash', 'period-status', year, months],
    queryFn: async (): Promise<Result> => {
      const [periods, pending] = await Promise.all([
        supabase
          .from('accounting_periods')
          .select('status')
          .eq('fiscal_year', year),
        supabase
          .from('pending_operations')
          .select('id', { count: 'exact', head: true })
          .eq('status', 'pending'),
      ]);
      if (periods.error) throw periods.error;
      if (pending.error) throw pending.error;
      const rows = periods.data ?? [];
      const closed = rows.filter((r: any) => r.status === 'closed' || r.status === 'locked').length;
      return {
        closed,
        // The denominator is the fiscal year's months (12, fewer for a short
        // first year) — NOT the number of rows in accounting_periods, which
        // only gets a row when a month is closed ("3 of 3 periods closed"
        // with nine months still open).
        total: months,
        pending: pending.count ?? 0,
      };
    },
    staleTime: 60_000,
  });

  const hasPending = (data?.pending ?? 0) > 0;

  return (
    <DashCard label="Period status" onClick={() => onNavigate?.('close')}>
      {isLoading ? (
        <QuietEmpty>Loading…</QuietEmpty>
      ) : isError ? (
        <CouldNotRead />
      ) : !data ? (
        <QuietEmpty>No periods for this year yet.</QuietEmpty>
      ) : (
        <>
          <div className="text-3xl font-semibold tabular-nums tracking-tight text-foreground">
            {data.closed} <span className="text-muted-foreground font-normal text-xl">of {data.total}</span>
          </div>
          <Subline>periods closed · fiscal year {label}</Subline>
          {hasPending && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onNavigate?.('pending');
              }}
              className={cn(
                'mt-1 text-left text-xs text-amber-700 dark:text-amber-400 hover:underline',
              )}
            >
              {data.pending} operation{data.pending === 1 ? '' : 's'} awaiting approval →
            </button>
          )}
        </>
      )}
    </DashCard>
  );
}
