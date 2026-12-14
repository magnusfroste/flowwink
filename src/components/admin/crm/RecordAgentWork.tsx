import { useQuery } from '@tanstack/react-query';
import { formatDistanceToNow } from 'date-fns';
import { Bot } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import { logger } from '@/lib/logger';
import { latestChanges, type ChangeRow } from '@/lib/agent-work';
import { useActiveModules, skillShown } from '@/lib/module-visibility';
import { classifyCall } from '../../../../supabase/functions/_shared/skills/read-surface';

const LIMIT = 8;

/** A skill name as a person reads it: `manage_crm_task` → "Manage crm task". */
function plainSkill(skill: string, action: string | null): string {
  const words = skill.replace(/_/g, ' ');
  const base = words.charAt(0).toUpperCase() + words.slice(1);
  return action && !['create', 'update'].includes(action) ? `${base} · ${action.replace(/_/g, ' ')}` : base;
}

/**
 * What the agents did with this contact — FlowPilot, a connected agent,
 * Flowwork — in the record's Activity panel, as Claude's activity panel shows
 * what Claude is doing (Magnus 2026-12-14). The changes only: a lookup is not
 * work done. Read as the person through agent_activity's own policy (the rows
 * of the modules their role is granted); what they may not see is not here.
 */
export function RecordAgentWork({ leadId }: { leadId: string }) {
  const active = useActiveModules();
  const { data, isLoading } = useQuery({
    queryKey: ['record-agent-work', 'lead', leadId],
    staleTime: 60_000,
    queryFn: async (): Promise<ChangeRow[]> => {
      const { data: rows, error } = await supabase
        .from('agent_activity')
        .select('id, agent, api_key_id, skill_name, status, created_at, input')
        .eq('input->>lead_id', leadId)
        .order('created_at', { ascending: false })
        .limit(40);
      if (error) {
        logger.warn('[record-agent-work] not read', error.message);
        return [];
      }
      return (rows ?? []) as unknown as ChangeRow[];
    },
  });

  const changes = latestChanges(
    data ?? [],
    { isRead: (skill, args) => classifyCall(skill, args) === 'read' },
    (skill) => skillShown(skill, active),
    LIMIT,
  );

  if (isLoading) return <p className="text-xs text-muted-foreground">Loading…</p>;
  if (changes.length === 0) {
    return <p className="text-xs text-muted-foreground">No agent has changed anything on this contact yet.</p>;
  }
  return (
    <ul className="space-y-2.5">
      {changes.map((c) => (
        <li key={c.id} className="flex items-start gap-2 text-[13px]">
          <Bot className="mt-0.5 h-3.5 w-3.5 shrink-0 text-muted-foreground" />
          <div className="min-w-0">
            <p className="leading-snug">{plainSkill(c.skill, c.action)}</p>
            <p className="text-xs text-muted-foreground">
              {c.agent} · {formatDistanceToNow(new Date(c.at), { addSuffix: true })}
            </p>
          </div>
        </li>
      ))}
    </ul>
  );
}
