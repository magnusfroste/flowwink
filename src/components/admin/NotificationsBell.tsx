import { useActiveModules, moduleShown } from '@/lib/module-visibility';
import { Bell } from 'lucide-react';
import { Link } from 'react-router-dom';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { cn } from '@/lib/utils';
import { usePendingApprovalCount } from './PendingApprovalsBadge';
import { useStagedOperationCount, useNotifiedActions } from '@/hooks/useAgentAttention';
import { usePausedAgentRunCount } from '@/hooks/useAgentRuns';
import { useOpenTicketCount } from '@/hooks/useTickets';
import { useAuth } from '@/hooks/useAuth';
import { useModuleAccess } from '@/hooks/useRoleModuleAccess';
import {
  useAcknowledgeIntegrationHealth,
  useUnacknowledgedIntegrationNotices,
} from '@/hooks/useIntegrationHealth';
import { noticesStillBroken } from '@/lib/alarm-rules';
import { useUnreadProactiveCount } from '@/hooks/useProactiveMessages';
import { useUnreadBriefings } from '@/hooks/useFlowPilotBriefings';

/**
 * NotificationsBell — aggregates admin-facing "needs attention" signals
 * into a single header dropdown. Complements the sidebar badges by giving
 * a global summary regardless of which section is open.
 *
 * Current signals:
 *   - Pending approvals
 *   - Paused FlowPilot runs (need human input)
 *   - Open tickets (SLA risk)
 *   - Integration health changes (a transition, not a status)
 *
 * The first three are DERIVED counts over live queues — the bell has never had
 * a store of its own, and acknowledging them means resolving the underlying row
 * (approve the approval, resume the run, close the ticket). Integration health
 * follows the same shape: the count is the transitions nobody has closed yet,
 * and clicking closes them.
 *
 * Why that row is here at all: the daily integration sweep used to write its
 * result into admin FlowChat as a `role: 'assistant'` message. Nine of those
 * accumulated on optic, four word-for-word identical, none of them
 * acknowledgeable — a state parked inside something permanent can only be
 * buried, never resolved, and the alarm became wallpaper. The STATE now lives
 * on Observability; only a CHANGE reaches this bell, exactly once.
 *
 * ONE bell (2026-12-20). FlowPilot had a second, identical bell beside this
 * one that only opened the FlowPilot page; its unread messages are a row here
 * now. Approvals and staged actions are one row — to the person both are
 * "waiting for my yes". And what an agent did on its own is listed but not
 * COUNTED on the badge: routine agent work put a number on the bell most days,
 * and a number that is always there is a number nobody reads.
 */
export function NotificationsBell() {
  // Every signal follows the viewer's reach (Svante-fynd 2026-08-18): the
  // approvals count is actionability-filtered in its hook, paused runs are a
  // FlowChat/admin concern, and tickets follow the tickets module. A bell
  // that announces queues you cannot open is noise, not transparency.
  const { isAdmin } = useAuth();
  const { canAccess } = useModuleAccess();
  const { data: approvalsRaw = 0 } = usePendingApprovalCount();
  const { data: stagedRaw = 0 } = useStagedOperationCount();
  const { data: notifiedData } = useNotifiedActions(1);
  const { data: pausedRaw = 0 } = usePausedAgentRunCount();
  const { data: ticketsRaw = 0 } = useOpenTicketCount();
  // Same rule for integration health: it is platform config, so admin is the
  // dimension — the state row is is_staff-gated and the acknowledge RPC is
  // admin-guarded. Don't fetch it for someone who could not act on it.
  const { data: healthNotices = [] } = useUnacknowledgedIntegrationNotices(isAdmin);
  const acknowledgeHealth = useAcknowledgeIntegrationHealth();
  // …and every signal follows the module it belongs to: a module that is off
  // raises nothing here (src/lib/module-visibility.ts).
  const active = useActiveModules();
  const paused = isAdmin && moduleShown('flowpilot', active) ? pausedRaw : 0;
  const tickets = canAccess('tickets') && moduleShown('tickets', active) ? ticketsRaw : 0;
  const integrationChanges = isAdmin ? healthNotices.length : 0;
  const staged = isAdmin ? stagedRaw : 0;
  const approvals = moduleShown('approvals', active) ? approvalsRaw : 0;
  const notified = isAdmin ? (notifiedData?.total ?? 0) : 0;
  const proactiveCount = useUnreadProactiveCount();
  const { data: unreadBriefings = [] } = useUnreadBriefings();
  const fpMessages = moduleShown('flowpilot', active) ? Math.max(proactiveCount, unreadBriefings.length) : 0;
  const waitingForYes = approvals + staged;

  // A recovery is news too, and it is the nicer kind — it must not paint the
  // badge. Only an open notice about something STILL broken warns: searxng
  // failed one morning on optic, healed the next, and the unread failure kept
  // the bell amber for days.
  const integrationDegraded = noticesStillBroken(healthNotices).length > 0;

  // `notified` is listed below, never counted: see the header note.
  const total = waitingForYes + fpMessages + paused + tickets + integrationChanges;
  // Amber is "a person is needed" or "something is broken". An agent doing its
  // work is neither: it counts, in the calm colour, or the bell is amber every
  // day on every instance and says nothing when it does matter.
  const hasWarning = paused > 0 || approvals > 0 || staged > 0 || integrationDegraded;

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button
          className="relative inline-flex h-7 w-7 items-center justify-center rounded-md text-muted-foreground hover:bg-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          aria-label="Notifications"
        >
          <Bell className="h-4 w-4" />
          {total > 0 && (
            <span
              className={cn(
                'absolute -top-0.5 -right-0.5 inline-flex h-3.5 min-w-3.5 items-center justify-center rounded-full px-1 text-[9px] font-semibold',
                hasWarning
                  ? 'bg-warning text-warning-foreground'
                  : 'bg-primary text-primary-foreground',
              )}
            >
              {total > 99 ? '99+' : total}
            </span>
          )}
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-72">
        <DropdownMenuLabel className="flex items-center justify-between">
          <span>Needs attention</span>
          {total === 0 && (
            <span className="text-[10px] font-normal text-muted-foreground">All clear</span>
          )}
        </DropdownMenuLabel>
        <DropdownMenuSeparator />

        <NotificationRow
          href={approvals > 0 ? '/admin/approvals' : '/admin/approvals?tab=staged'}
          label="Waiting for your approval"
          count={waitingForYes}
          hint={staged > 0 && approvals === 0 ? 'Actions an agent proposed' : 'Requests and actions to approve'}
        />
        <NotificationRow
          href="/admin/flowpilot"
          label="Messages from FlowPilot"
          count={fpMessages}
          hint="Briefings and messages you have not read"
        />
        <NotificationRow
          href="/admin/flowpilot?tab=log"
          label="Paused FlowPilot runs"
          count={paused}
          hint="Waiting for human input"
          warning
        />
        <NotificationRow
          href="/admin/tickets"
          label="Open tickets"
          count={tickets}
          hint="Customer support queue"
        />
        {/* Acknowledged by opening it — the one thing the chat message it
            replaced could never be. Nothing repeats here: the state may still
            be "failing" tomorrow, but the change is closed. */}
        <NotificationRow
          href="/admin/integrations"
          label="An integration changed"
          count={integrationChanges}
          hint={healthNotices[0]?.headline ?? 'Since you last looked'}
          warning={integrationDegraded}
          onSelect={() => acknowledgeHealth.mutate(undefined)}
        />
        {/* Listed, not counted: an agent at work is news, not a call to act. */}
        {notified > 0 && <DropdownMenuSeparator />}
        <NotificationRow
          href="/admin/flowpilot"
          label="An agent acted on its own"
          count={notified}
          hint="Changes made by FlowPilot or a connected agent, not yet looked at"
          quiet
        />

        {total === 0 && notified === 0 && (
          <div className="px-2 py-3 text-center text-xs text-muted-foreground">
            Nothing needs your attention right now.
          </div>
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

interface RowProps {
  href: string;
  label: string;
  count: number;
  hint?: string;
  warning?: boolean;
  /** Listed in grey: something to know, not something to do. */
  quiet?: boolean;
  /**
   * Fires when the row is opened. For a derived count this is unnecessary —
   * the queue empties when the work is done. For a NOTICE it is the whole
   * point: seeing it is what closes it.
   */
  onSelect?: () => void;
}

function NotificationRow({ href, label, count, hint, warning, quiet, onSelect }: RowProps) {
  if (count <= 0) return null;
  return (
    <DropdownMenuItem asChild>
      <Link to={href} onClick={onSelect} className="cursor-pointer flex items-center gap-2">
        <div className="flex-1 min-w-0">
          <div className="text-sm font-medium truncate">{label}</div>
          {hint && <div className="text-[11px] text-muted-foreground truncate">{hint}</div>}
        </div>
        <span
          className={cn(
            'inline-flex items-center justify-center rounded-full text-[10px] font-medium h-5 min-w-5 px-1.5',
            warning
              ? 'bg-warning text-warning-foreground'
              : quiet
                ? 'bg-muted text-muted-foreground'
                : 'bg-primary text-primary-foreground',
          )}
        >
          {count > 99 ? '99+' : count}
        </span>
      </Link>
    </DropdownMenuItem>
  );
}
