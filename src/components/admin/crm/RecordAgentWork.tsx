import { useQuery } from '@tanstack/react-query';
import { formatDistanceToNow } from 'date-fns';
import { Bot } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import type { Database } from '@/integrations/supabase/types';
import { logger } from '@/lib/logger';
import { latestChanges, type ChangeRow } from '@/lib/agent-work';
import { useActiveModules, skillShown } from '@/lib/module-visibility';
import { classifyCall } from '../../../../supabase/functions/_shared/skills/read-surface';

const LIMIT = 8;

type AgentName = NonNullable<Database['public']['Tables']['agent_activity']['Row']['agent']>;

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
  return (
    <AgentWorkList
      scope={{ leadId }}
      empty="No agent has changed anything on this contact yet."
    />
  );
}

/**
 * The same list for one agent — FlowPilot's Activity panel: what it changed
 * lately, wherever. One reader of "an agent's work" for every surface.
 */
export function AgentWorkList({
  scope,
  empty,
  limit = LIMIT,
}: {
  scope: { leadId: string } | { dealId: string } | { quoteId: string } | { invoiceId: string } | { contractId: string } | { companyId: string } | { ticketId: string } | { orderId: string } | { bookingId: string } | { returnId: string } | { subscriptionId: string } | { productId: string } | { projectId: string } | { serviceOrderId: string } | { agent: AgentName };
  empty: string;
  limit?: number;
}) {
  const active = useActiveModules();
  // A record is found by the argument its skills name it with
  // (input->>'lead_id' …), each with a partial index of its own.
  const record: [string, string] | null = 'leadId' in scope
    ? ['lead_id', scope.leadId]
    : 'dealId' in scope
      ? ['deal_id', scope.dealId]
      : 'quoteId' in scope
        ? ['quote_id', scope.quoteId]
        : 'invoiceId' in scope
          ? ['invoice_id', scope.invoiceId]
          : 'contractId' in scope
            ? ['contract_id', scope.contractId]
            : 'companyId' in scope
              ? ['company_id', scope.companyId]
              : 'ticketId' in scope
                ? ['ticket_id', scope.ticketId]
                : 'orderId' in scope
                  ? ['order_id', scope.orderId]
                  : 'bookingId' in scope
                    ? ['booking_id', scope.bookingId]
                    : 'returnId' in scope
                      ? ['return_id', scope.returnId]
                      : 'subscriptionId' in scope
                        ? ['subscription_id', scope.subscriptionId]
                        : 'productId' in scope
                          ? ['product_id', scope.productId]
                          : 'projectId' in scope
                            ? ['project_id', scope.projectId]
                            : null;
  // A service order is named two ways: `p_order_id` by its SLA, package and
  // recurrence skills, `id` by manage_service_order (where `id` means nothing
  // without the skill's name). Each shape has a partial index of its own.
  const serviceOrderId = 'serviceOrderId' in scope ? scope.serviceOrderId : null;
  const key = serviceOrderId
    ? ['service_order', serviceOrderId]
    : record ?? ['agent', (scope as { agent: AgentName }).agent];
  const { data, isLoading } = useQuery({
    queryKey: ['record-agent-work', ...key],
    staleTime: 60_000,
    queryFn: async (): Promise<ChangeRow[]> => {
      let q = supabase
        .from('agent_activity')
        .select('id, agent, api_key_id, skill_name, status, created_at, input');
      q = serviceOrderId
        ? q.or(`input->>p_order_id.eq.${serviceOrderId},and(skill_name.eq.manage_service_order,input->>id.eq.${serviceOrderId})`)
        : record
          ? q.eq(`input->>${record[0]}`, record[1])
          : q.eq('agent', (scope as { agent: AgentName }).agent);
      const { data: rows, error } = await q
        .order('created_at', { ascending: false })
        .limit(limit * 5);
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
    limit,
  );

  if (isLoading) return <p className="text-xs text-muted-foreground">Loading…</p>;
  if (changes.length === 0) {
    return <p className="text-xs text-muted-foreground">{empty}</p>;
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
