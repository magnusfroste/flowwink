import { Link } from 'react-router-dom';
import { AlertTriangle, ArrowRight, Clock } from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { useAutomationHealth } from '@/hooks/useAutomationHealth';

/**
 * Automations that need a person — and nothing else (2026-12-20).
 *
 * The card used to draw the machine every morning: logged runs, an error
 * rate, "7/9 active", each automation's trigger type and its raw last error.
 * An owner cannot act on a run count. Now it says nothing while every
 * automation runs, and when one has stopped or keeps failing it names it in
 * one line and points at it. The figures stay where they are read on purpose:
 * Automations → Health and System → Observability.
 */
const SHOWN = 3;

export function AutomationHealthDashboardWidget() {
  const { data: health } = useAutomationHealth();
  const broken = (health?.items ?? []).filter((i) => i.enabled && (i.health === 'error' || i.health === 'stale'));
  if (broken.length === 0) return null;

  return (
    <Card>
      <CardHeader className="pb-3">
        <div className="flex items-center justify-between">
          <CardTitle className="flex items-center gap-2 text-base font-medium">
            <AlertTriangle className="h-4 w-4 text-warning" />
            {broken.length === 1 ? 'An automation needs a look' : `${broken.length} automations need a look`}
          </CardTitle>
          <Link to="/admin/automations?tab=health" className="flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground">
            Open <ArrowRight className="h-3 w-3" />
          </Link>
        </div>
      </CardHeader>
      <CardContent className="space-y-1.5">
        {broken.slice(0, SHOWN).map((item) => (
          <Link
            key={item.id}
            to="/admin/automations?tab=health"
            className="flex items-center gap-2 rounded-md px-2 py-1.5 text-sm hover:bg-muted/60"
          >
            {item.health === 'error'
              ? <AlertTriangle className="h-3.5 w-3.5 shrink-0 text-destructive" />
              : <Clock className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />}
            <span className="min-w-0 flex-1 truncate">
              {item.name}
              <span className="text-muted-foreground">
                {item.health === 'error' ? ' keeps failing' : ' has stopped running'}
              </span>
            </span>
          </Link>
        ))}
        {broken.length > SHOWN && (
          <p className="px-2 text-xs text-muted-foreground">and {broken.length - SHOWN} more</p>
        )}
      </CardContent>
    </Card>
  );
}
