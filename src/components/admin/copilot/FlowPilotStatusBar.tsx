import { usePendingApprovalCount } from '@/components/admin/PendingApprovalsBadge';
import { useStagedOperationCount, useNotifiedActions } from '@/hooks/useAgentAttention';
/**
 * FlowPilotStatusBar
 *
 * The "agent server" status header shown above the FlowPilot cockpit tabs.
 * Inspired by Hermes Operator's gateway-status footer — but at the top, where
 * the operator's pulse belongs.
 *
 * Layer 2 (FlowPilot) only. Other executors live in /admin/automations and
 * /admin/developer.
 */

import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import {
  Activity, Target, ShieldAlert, Cpu, Zap, CircleDot,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { formatDistanceToNow } from 'date-fns';
import { useIsModuleEnabled } from '@/hooks/useModules';
import { useActiveModules, skillShown } from '@/lib/module-visibility';

/** Not an outcome: a refusal is a rule saying no, a pending row has not ended. */
const NOT_AN_OUTCOME = new Set(['refused', 'pending_approval', 'pending']);

interface StatusData {
  lastHeartbeat: string | null;
  activeObjectives: number;
  totalObjectives: number;
  today: Array<{ status: string; skill_name: string | null }>;
  modeAge: number | null;
}

function useFlowPilotStatus() {
  return useQuery({
    queryKey: ['flowpilot-status-bar'],
    queryFn: async (): Promise<StatusData> => {
      const since = new Date();
      since.setHours(0, 0, 0, 0);
      const sinceIso = since.toISOString();

      const [hbRes, objRes, todayRes] = await Promise.all([
        supabase
          .from('agent_activity')
          .select('created_at')
          .eq('agent', 'flowpilot')
          .order('created_at', { ascending: false })
          .limit(1),
        supabase
          .from('agent_objectives')
          .select('status'),
        supabase
          .from('agent_activity')
          .select('status, skill_name')
          .eq('agent', 'flowpilot')
          .gte('created_at', sinceIso),
      ]);

      const objs = objRes.data ?? [];
      const today = todayRes.data ?? [];
      const lastHb = hbRes.data?.[0]?.created_at ?? null;

      return {
        lastHeartbeat: lastHb,
        activeObjectives: objs.filter(o => o.status === 'active').length,
        totalObjectives: objs.length,
        today,
        modeAge: lastHb ? Date.now() - new Date(lastHb).getTime() : null,
      };
    },
    refetchInterval: 30_000,
  });
}

/**
 * `name` replaces the plain "FlowPilot" label — the cockpit passes its menu
 * (the name is the menu, as on a record); `actions` end the bar (the
 * Activity panel's toggle).
 */
export function FlowPilotStatusBar({ name, actions }: { name?: ReactNode; actions?: ReactNode } = {}) {
  const { data } = useFlowPilotStatus();
  const { data: pendingApprovals } = usePendingApprovalCount();
  const { data: stagedCount } = useStagedOperationCount();
  const { data: notified } = useNotifiedActions(1);
  const flowpilotEnabled = useIsModuleEnabled('flowpilot');
  const active = useActiveModules();

  const engineState: 'running' | 'idle' | 'disabled' = !flowpilotEnabled
    ? 'disabled'
    : data?.modeAge != null && data.modeAge < 120_000
    ? 'running'
    : 'idle';

  const ENGINE_CFG = {
    running: { label: 'Working now', dot: 'bg-emerald-500', text: 'text-emerald-600', pulse: true },
    idle: { label: 'On', dot: 'bg-muted-foreground', text: 'text-muted-foreground', pulse: false },
    disabled: { label: 'Off', dot: 'bg-destructive/60', text: 'text-destructive', pulse: false },
  } as const;
  const ec = ENGINE_CFG[engineState];

  // A skill of a module that is off is not shown; a refusal or a run still
  // waiting is no outcome, so neither counts against the rate.
  const today = (data?.today ?? []).filter((a) => skillShown(a.skill_name, active));
  const judged = today.filter((a) => !NOT_AN_OUTCOME.has(a.status));
  const successRate = judged.length > 0
    ? Math.round((judged.filter((a) => a.status === 'success').length / judged.length) * 100)
    : null;

  return (
    <div className="border-b bg-card/40">
      <div className="flex items-center gap-x-4 gap-y-2 px-4 py-2.5 flex-wrap text-xs">
        {/* Engine */}
        <div className="flex items-center gap-1.5">
          <CircleDot className="h-3.5 w-3.5 text-muted-foreground" />
          {name ?? <span className="text-muted-foreground">FlowPilot</span>}
          <span className={cn('h-2 w-2 rounded-full', ec.dot, ec.pulse && 'animate-pulse')} />
          <span className={cn('font-medium', ec.text)}>{ec.label}</span>
        </div>

        <Divider />

        {/* Heartbeat */}
        <div className="flex items-center gap-1.5 text-muted-foreground">
          <Activity className="h-3.5 w-3.5" />
          {/* The latest FlowPilot action of any kind — not only a heartbeat. */}
          <span>Last action</span>
          <span className="font-medium text-foreground">
            {data?.lastHeartbeat
              ? formatDistanceToNow(new Date(data.lastHeartbeat), { addSuffix: true })
              : '—'}
          </span>
        </div>

        <Divider />

        {/* Objectives */}
        <Link
          to="/admin/flowpilot?tab=goals"
          className="flex items-center gap-1.5 text-muted-foreground hover:text-foreground transition-colors"
        >
          <Target className="h-3.5 w-3.5" />
          <span>Goals</span>
          <span className="font-medium text-foreground">
            {data?.activeObjectives ?? 0}/{data?.totalObjectives ?? 0}
          </span>
        </Link>

        <Divider />

        {/* HIL */}
        <Link
          to="/admin/approvals"
          className={cn(
            'flex items-center gap-1.5 transition-colors',
            (pendingApprovals ?? 0) + (stagedCount ?? 0) + (notified?.total ?? 0) > 0
              ? 'text-amber-600 hover:text-amber-700 font-medium'
              : 'text-muted-foreground hover:text-foreground',
          )}
        >
          <ShieldAlert className="h-3.5 w-3.5" />
          {/* Was "HIL" (human-in-the-loop): approvals, staged actions and unseen notify runs. */}
          <span>Needs you</span>
          <span>{(pendingApprovals ?? 0) + (stagedCount ?? 0) + (notified?.total ?? 0)}</span>
        </Link>

        <Divider />

        {/* Today */}
        <div className="flex items-center gap-1.5 text-muted-foreground">
          <Zap className="h-3.5 w-3.5" />
          <span>Today</span>
          <span className="font-medium text-foreground">{today.length}</span>
          {successRate !== null && (
            <span className={cn(
              'tabular-nums',
              successRate >= 90 ? 'text-emerald-600' : successRate >= 70 ? 'text-amber-600' : 'text-destructive',
            )}>
              · {successRate}% ok
            </span>
          )}
        </div>

        {/* Right side — Behaviour lives in the name's menu when there is one. */}
        <div className="ml-auto flex items-center gap-2">
          {!name && (
            <Link
              to="/admin/flowpilot?tab=behaviour"
              className="hidden md:flex items-center gap-1.5 text-muted-foreground hover:text-foreground transition-colors"
            >
              <Cpu className="h-3.5 w-3.5" />
              <span>Behaviour</span>
            </Link>
          )}
          {actions}
        </div>
      </div>
    </div>
  );
}

function Divider() {
  return <span className="h-3 w-px bg-border hidden sm:block" />;
}
