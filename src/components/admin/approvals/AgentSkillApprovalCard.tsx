import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { supabase } from '@/integrations/supabase/client';
import { CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { formatDistanceToNow } from 'date-fns';
import { skillInWords } from '@/lib/approval-subject';
import { ArgumentList } from './ArgumentList';
import { ROLE_LABELS, type AppRole } from '@/types/cms';

type Ctx = Record<string, unknown>;

interface Props {
  entityId: string;
  reason: string | null;
  createdAt: string;
  requiredRole: string;
  context: Ctx;
}

// Naive line diff — good enough for reviewing instruction changes.
function computeLineDiff(before: string, after: string) {
  const b = before.split('\n');
  const a = after.split('\n');
  const set = new Set(b);
  const setA = new Set(a);
  const rows: { kind: 'same' | 'add' | 'del'; text: string }[] = [];
  // Simple: iterate max length, mark diffs by presence in the other side
  const max = Math.max(b.length, a.length);
  for (let i = 0; i < max; i++) {
    const lb = b[i];
    const la = a[i];
    if (lb === la && lb !== undefined) {
      rows.push({ kind: 'same', text: lb });
    } else {
      if (lb !== undefined && !setA.has(lb)) rows.push({ kind: 'del', text: lb });
      if (la !== undefined && !set.has(la)) rows.push({ kind: 'add', text: la });
      if (lb !== undefined && setA.has(lb) && la !== undefined && set.has(la) && lb !== la) {
        // both moved lines — skip duplication
      }
    }
  }
  return rows;
}

function InstructionsDiff({ skillName, proposed }: { skillName: string; proposed: string }) {
  const { data, isLoading } = useQuery({
    queryKey: ['agent_skill', 'instructions', skillName],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('agent_skills')
        .select('instructions')
        .eq('name', skillName)
        .maybeSingle();
      if (error) throw error;
      return (data?.instructions as string | null) ?? '';
    },
  });

  const current = data ?? '';
  const rows = computeLineDiff(current, proposed);

  return (
    <details className="rounded-md border bg-muted/20">
      <summary className="cursor-pointer px-3 py-2 text-sm font-medium">
        View proposed change to instructions
      </summary>
      <div className="border-t p-3 space-y-3">
        {isLoading ? (
          <p className="text-xs text-muted-foreground">Loading current instructions…</p>
        ) : (
          <>
            <div className="grid gap-3 md:grid-cols-2">
              <div>
                <div className="mb-1 text-xs font-medium uppercase tracking-wide text-muted-foreground">
                  Current
                </div>
                <pre className="max-h-64 overflow-auto rounded border bg-background p-2 text-xs whitespace-pre-wrap font-mono">
                  {current || <span className="text-muted-foreground italic">(empty)</span>}
                </pre>
              </div>
              <div>
                <div className="mb-1 text-xs font-medium uppercase tracking-wide text-muted-foreground">
                  Proposed
                </div>
                <pre className="max-h-64 overflow-auto rounded border bg-background p-2 text-xs whitespace-pre-wrap font-mono">
                  {proposed}
                </pre>
              </div>
            </div>
            <div>
              <div className="mb-1 text-xs font-medium uppercase tracking-wide text-muted-foreground">
                Diff
              </div>
              <pre className="max-h-64 overflow-auto rounded border bg-background p-2 text-xs whitespace-pre-wrap font-mono">
                {rows.map((r, i) => (
                  <div
                    key={i}
                    className={
                      r.kind === 'add'
                        ? 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-400'
                        : r.kind === 'del'
                        ? 'bg-destructive/10 text-destructive'
                        : 'text-muted-foreground'
                    }
                  >
                    {r.kind === 'add' ? '+ ' : r.kind === 'del' ? '- ' : '  '}
                    {r.text || ' '}
                  </div>
                ))}
              </pre>
            </div>
          </>
        )}
      </div>
    </details>
  );
}

function ArgsFields({ args }: { args: Record<string, unknown> }) {
  const omit = ['skill_name', 'reason', 'instructions'];
  if (Object.keys(args).every((k) => omit.includes(k))) return null;
  return (
    <div className="rounded-md border bg-muted/20 p-3 space-y-2">
      <div className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
        What the agent wants to do
      </div>
      <ArgumentList args={args} omit={omit} />
    </div>
  );
}

export function AgentSkillApprovalHeader({
  reason,
  createdAt,
  requiredRole,
  context,
}: Props) {
  const executingSkill = typeof context.skill_name === 'string' ? context.skill_name : null;
  const agent = typeof context.agent === 'string' ? context.agent : null;
  const args = (context.args ?? {}) as Record<string, unknown>;
  const targetSkill = typeof args.skill_name === 'string' ? args.skill_name : null;

  const title = skillInWords(targetSkill ?? executingSkill ?? 'agent action');
  const roleLabel = requiredRole === 'admin' ? 'an admin' : `someone in ${ROLE_LABELS[requiredRole as AppRole] ?? requiredRole}`;

  return (
    <CardHeader>
      <div className="flex items-start justify-between gap-4">
        <div className="min-w-0">
          {/* An agent's action in words: what it wants to do and who asks —
              never the entity type key or the skill's snake_case name. */}
          <CardTitle className="text-base">
            <span className="truncate">{title}</span>
            {targetSkill && executingSkill && (
              <span className="font-normal text-muted-foreground"> · via {skillInWords(executingSkill).toLowerCase()}</span>
            )}
          </CardTitle>
          <CardDescription>
            An agent action · needs a yes from {roleLabel} · asked{' '}
            {formatDistanceToNow(new Date(createdAt), { addSuffix: true })}
            {agent && <> by {agent}</>}
            {reason && <span className="ml-1">· {reason}</span>}
          </CardDescription>
        </div>
      </div>
    </CardHeader>
  );
}

export function AgentSkillApprovalBody({ context }: { context: Ctx }) {
  const executingSkill = typeof context.skill_name === 'string' ? context.skill_name : null;
  const args = (context.args ?? {}) as Record<string, unknown>;
  const targetSkill = typeof args.skill_name === 'string' ? args.skill_name : null;
  const rationale = typeof args.reason === 'string' ? args.reason : null;
  const proposedInstructions =
    typeof args.instructions === 'string' ? args.instructions : null;

  const isInstructionUpdate =
    executingSkill === 'update_skill_instructions' && targetSkill && proposedInstructions;

  return (
    <div className="space-y-3">
      {rationale && (
        <div className="rounded-md border-l-2 border-primary/60 bg-muted/30 px-3 py-2">
          <div className="text-xs font-medium uppercase tracking-wide text-muted-foreground mb-1">
            Why the agent proposes this
          </div>
          <p className="text-sm italic">"{rationale}"</p>
        </div>
      )}

      {isInstructionUpdate && (
        <InstructionsDiff skillName={targetSkill!} proposed={proposedInstructions!} />
      )}

      {/* An email reply is judged in its conversation, not as arguments: link
          straight to the thread, where the question, FlowPilot's draft and
          "Why this answer" are. Approving here sends it; the draft is spent. */}
      {executingSkill === 'reply_to_email' && typeof args.thread_id === 'string' && args.thread_id && (
        <Link
          to={`/admin/email?thread=${encodeURIComponent(args.thread_id)}`}
          className="inline-flex text-sm font-medium text-primary hover:underline"
        >
          Open the conversation in Email →
        </Link>
      )}

      {!isInstructionUpdate && Object.keys(args).length > 0 && <ArgsFields args={args} />}
    </div>
  );
}
