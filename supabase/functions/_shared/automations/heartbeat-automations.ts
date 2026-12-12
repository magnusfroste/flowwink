/**
 * What the heartbeat is told about automations.
 *
 * It used to list every enabled automation on every step (28–62 rows, 2–6 k
 * characters, resent each step) and mark each whose next_run_at had passed
 * "⏰ DUE" under the protocol line "execute DUE automations". A sweep with a
 * work probe keeps its due next_run_at on purpose while it waits for work, so
 * www and LiteIT showed 4–7 idle sweeps as due every morning — an invitation
 * to run, by hand, jobs the dispatcher deliberately left asleep.
 *
 * Now: the automations that need the operator — overdue by the shared rule
 * (scheduleState: the dispatcher is not firing it) or carrying a last error —
 * and one line for the rest. The whole list is automation_list.
 */
import { scheduleState, type ScheduledAutomation } from './schedule-state.ts';

export interface HeartbeatAutomationRow extends ScheduledAutomation {
  id: string;
  name: string;
  skill_name: string | null;
  run_count: number | null;
  last_error: string | null;
}

export const MAX_ATTENTION_LISTED = 10;

export function automationsForPrompt(rows: HeartbeatAutomationRow[], nowMs: number): string {
  if (!rows.length) return '\nNo enabled automations.';
  const attention: string[] = [];
  let idle = 0;
  for (const a of rows) {
    const state = scheduleState(a, nowMs);
    if (state === 'idle') idle++;
    const overdue = state === 'overdue';
    if (!overdue && !a.last_error) continue;
    const flag = overdue ? ' ⏰ DUE' : '';
    const err = a.last_error ? ` | last_error: ${String(a.last_error).slice(0, 160)}` : '';
    attention.push(`\n-${flag} [${a.id.slice(0, 8)}] "${a.name}" → skill: ${a.skill_name} | runs: ${a.run_count ?? 0}${err}`);
  }
  const rest = rows.length - attention.length;
  const idleNote = idle ? ` (${idle} of them sweeps idle until work appears — not late)` : '';
  let out = `\n\nAutomations: ${rows.length} enabled; ${rest} run on their own${idleNote}. automation_list shows them all.`;
  if (attention.length) {
    out += '\nNeeding attention:' + attention.slice(0, MAX_ATTENTION_LISTED).join('');
    if (attention.length > MAX_ATTENTION_LISTED) out += `\n- … and ${attention.length - MAX_ATTENTION_LISTED} more (automation_list).`;
  }
  return out;
}
