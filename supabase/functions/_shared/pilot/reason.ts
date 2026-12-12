/**
 * Pilot — Reasoning Loop (OpenClaw Core)
 * 
 * Domain-agnostic LLM orchestration engine shared by all agent surfaces:
 *   - agent-operate (interactive, streaming)
 *   - flowpilot-heartbeat (autonomous, non-streaming)
 *   - chat-completion (visitor-facing)
 *
 * Extracted from agent-reason.ts as part of the Pilot/Domain separation.
 */

import { cadenceRefusal, partitionByCadence } from './cadence.ts';
import type { ReasonConfig, ReasonResult, ReasonProgressEvent, SurfaceToolOutcome, TokenUsage, HeartbeatState, BuiltInToolGroup } from '../types.ts';
import type { SupabaseClient } from 'https://esm.sh/@supabase/supabase-js@2';
import { resolveAiConfig } from '../ai-config.ts';
import { callAi } from '../ai-call.ts';
import { isOpenAiReasoningModel } from '../ai-providers.ts';
import { tryAcquireLock, releaseLock } from '../concurrency.ts';
import { generateTraceId } from '../trace.ts';
import { checkpointRun } from '../trace/checkpoint.ts';
import { logAiUsage } from '../ai-usage-logger.ts';
import { scoreSkillsByIntent, loadRecentUsageCounts, rankableDef } from '../skills/intent-scorer.ts';
import { hasCoreBusinessIdentity } from '../domains/business-identity-block.ts';
import { readAllRows } from '../read-all-rows.ts';
import { buildSkillCatalog, DISPATCH_SEARCH_MAX_LIMIT, PILOT_FULL_CONTRACTS, PILOT_SEARCH_LIMIT } from '../skills/dispatch.ts';
import { SKILL_CATEGORY_MODULES, isCategoryActive, loadActiveModuleIds } from '../mcp/groups.ts';
import { skillModuleOn } from '../skills/module-gate.ts';
import {
  handleMemoryWrite,
  handleMemoryRead,
  handleMemoryDelete,
  handleObjectiveUpdateProgress,
  handleObjectiveComplete,
  handleObjectiveDelete,
  handleDecomposeObjective,
  handleAdvancePlan,
  handleProposeObjective,
  handleExecuteAutomation,
  handleWorkflowCreate,
  handleWorkflowExecute,
  handleWorkflowList,
  handleWorkflowUpdate,
  handleWorkflowDelete,
  handleDelegateTask,
  handleSkillPackList,
  handleSkillPackInstall,
  handleChainSkills,
  handleEvaluateOutcomes,
  handleRecordOutcome,
  handleReflect,
  handleSkillCreate,
  handleSkillUpdate,
  handleSkillList,
  handleSkillDisable,
  handleSkillEnable,
  handleSkillDelete,
  handleSkillInstruct,
  handleSkillRead,
  handleSoulUpdate,
  handleAgentsUpdate,
  handleHeartbeatProtocolUpdate,
  handleAutomationCreate,
  handleAutomationList,
  handleAutomationUpdate,
  handleAutomationDelete,
} from './handlers.ts';
import { getBuiltInTools, getDispatchTools } from './built-in-tools.ts';
import { createTraceRecorder } from '../trace/events.ts';
import { lessonText } from './lesson-text.ts';
import { foldReadToolResults, type LoopMessage } from './fold-tool-results.ts';
import { deadlineStopsLoop } from './deadline.ts';
import { measurePrompt, type StepSize } from './prompt-sizes.ts';
import { SERVICE_CALLER, type ExecuteRequest, type SkillRunner } from '../execute/types.ts';

// ─── Constants ────────────────────────────────────────────────────────────────

const MAX_CONTEXT_TOKENS = 80_000;
const SUMMARY_THRESHOLD = 60_000;
const DEFAULT_TOKEN_BUDGET = 80_000;
const MEMORY_FLUSH_THRESHOLD = 0.80;
const SKILL_TIMEOUT_MS = 30_000;
const SKILL_TIMEOUT_OVERRIDES_MS: Record<string, number> = {
  migrate_url: 120_000,
  scrape_url: 45_000,
};
const CIRCUIT_BREAKER_THRESHOLD = 3;
const SAME_ACTION_LIMIT = 3;
const MAX_SELF_REPAIR_RETRIES = 2;

const BUILT_IN_TOOL_NAMES = new Set([
  'memory_write', 'memory_read', 'memory_delete',
  'objective_update_progress', 'objective_complete', 'objective_delete',
  'skill_create', 'skill_update', 'skill_list', 'skill_disable', 'skill_enable', 'skill_delete',
  'skill_instruct', 'skill_read',
  'soul_update', 'agents_update', 'heartbeat_protocol_update',
  'automation_create', 'automation_list', 'automation_update', 'automation_delete',
  'reflect',
  'decompose_objective', 'advance_plan', 'propose_objective', 'execute_automation',
  'workflow_create', 'workflow_execute', 'workflow_list', 'workflow_update', 'workflow_delete',
  'delegate_task',
  'skill_pack_list', 'skill_pack_install',
  'chain_skills',
  'evaluate_outcomes', 'record_outcome',
  // Dispatch-surface meta tool: served in-process from the loaded catalog
  // (execute_skill never reaches here — it unwraps to the real skill name).
  // Without this, a cycle that only SEARCHED for skills counts as having
  // executed one, which defeats outcome checks like the heartbeat's
  // hollow-turn detection.
  'search_skills',
]);

// ─── Reply Directive Parser (OpenClaw Protocol Specs L5) ──────────────────────

export type ReplyDirective = 'NO_REPLY' | 'HEARTBEAT_OK' | null;

export function parseReplyDirectives(content: string): { directive: ReplyDirective; cleanContent: string } {
  const trimmed = content.trim();

  if (trimmed === 'NO_REPLY') {
    return { directive: 'NO_REPLY', cleanContent: '' };
  }

  let cleanContent = content;
  let directive: ReplyDirective = null;
  if (trimmed.endsWith('HEARTBEAT_OK')) {
    directive = 'HEARTBEAT_OK';
    cleanContent = trimmed.replace(/\n?HEARTBEAT_OK\s*$/, '').trim();
  }

  cleanContent = cleanContent
    .replace(/\[ACTION:[^\]]+\]\s*/g, '')
    .replace(/\[RESULT:[^\]]+\]\s*/g, '');

  return { directive, cleanContent };
}

// ─── Skill Budget Tiers (OpenClaw §4.4) ───────────────────────────────────────

export type SkillBudgetTier = 'full' | 'compact' | 'drop';

export function resolveSkillBudgetTier(tokenBudget: number, tokensUsed: number): SkillBudgetTier {
  const pct = tokensUsed / tokenBudget;
  if (pct < 0.50) return 'full';
  if (pct < 0.75) return 'compact';
  return 'drop';
}

// Providers cap the tool array per request — OpenAI rejects >128 with a 400
// (`array_above_max_length`). Keep headroom below that so built-in + skill tools
// always fit, even on a tier reload that repacks the full skill set.
const MAX_TOOLS = 120;

function compactToolDefinition(td: any): any {
  const clone = JSON.parse(JSON.stringify(td));
  const fn = clone.function;
  if (!fn) return clone;
  if (fn.description && fn.description.length > 80) {
    fn.description = fn.description.slice(0, 77) + '...';
  }
  const props = fn.parameters?.properties;
  if (props) {
    for (const val of Object.values(props) as any[]) {
      delete val.description;
    }
  }
  return clone;
}

// ─── Memory & Objectives Loaders ──────────────────────────────────────────────

export async function loadMemories(supabase: any): Promise<string> {
  const { data } = await supabase
    .from('agent_memory')
    .select('key, value, category')
    .not('key', 'in', '("soul","identity","agents","heartbeat_state","heartbeat_protocol","tool_policy","expected_skill_hash")')
    .order('updated_at', { ascending: false })
    .limit(MEMORY_FETCH);

  const picked = pickMemoriesForPrompt((data || []) as MemoryRow[]);
  if (!picked.length) return '';
  const lines = picked.map((m) => {
    const val = typeof m.value === 'string' ? m.value : JSON.stringify(m.value);
    const truncated = val.length > 150 ? val.slice(0, 150) + '…' : val;
    return `- [${m.category}] ${m.key}: ${truncated}`;
  });
  return `\n\nMemory (use memory_read for full values):\n${lines.join('\n')}`;
}

// What a heartbeat is shown of its memory (2026-11-25). The list was the 20
// rows touched last, and most rows are written by the platform each run — an
// outcome per scored action, the run's flush, the daily reflection. On liteit
// the notes the agent wrote itself ("staged_blog_…_READY",
// "cadence_window_is_not_monday") fell off the list within two days; on
// nordbrygg 17 of the 20 were the journal. The agent's own notes come first
// now, and the journal keeps a few places for the latest runs.
export type MemoryRow = { key: string; value: unknown; category?: string | null };
export const MEMORY_FETCH = 80;
export const MEMORY_NOTES_SHOWN = 14;
export const MEMORY_JOURNAL_SHOWN = 4;
const JOURNAL_KEY = /^(outcome_(success|learning):|heartbeat_flush_|heartbeat_\d{4}-|lesson:reflect_)/;

export function isJournalMemory(key: string): boolean {
  return JOURNAL_KEY.test(key);
}

/** Rows newest first in; the agent's own notes first out, then the newest journal rows. */
export function pickMemoriesForPrompt(rows: readonly MemoryRow[]): MemoryRow[] {
  const notes = rows.filter((r) => !isJournalMemory(r.key)).slice(0, MEMORY_NOTES_SHOWN);
  const journal = rows.filter((r) => isJournalMemory(r.key)).slice(0, MEMORY_JOURNAL_SHOWN);
  return [...notes, ...journal];
}

// The cadence quota lives in ./cadence.ts so the plan, workflow, automation
// and chain handlers enforce the same rule as the loop; re-exported for callers.
export { partitionByCadence, cadenceRefusal } from './cadence.ts';

/** The only fields the identity gate reads off an objective row. */
type GatedObjective = {
  goal?: unknown;
  constraints?: { requires_business_identity?: unknown } | null;
};

/**
 * Grounding gate for outward-facing objectives.
 *
 * An objective that declares `constraints.requires_business_identity: true`
 * (the content-producing starter class: blog/social/newsletter) steps aside
 * while site_settings.company_profile lacks its core — company_name plus at
 * least one service. Generation before that exists is ungrounded by
 * construction: a fresh install ran "publish 3 blog posts" before any identity
 * was written and produced three generic English posts (Restagård 2026-08-27).
 *
 * Normally such objectives are seeded 'paused' and never reach this function;
 * this is the belt for the ones that arrive 'active' anyway (seeded by old
 * code, activated by hand, proposed at runtime). A held objective is DROPPED
 * FROM THE WORKING SET for the turn — not failed, not completed — with a note
 * telling the model why, so it neither works on it nor works around it.
 *
 * A FAILED profile read fails OPEN (like the cadence guard on malformed
 * config): we cannot distinguish "no identity" from "read broke", and the
 * DEGRADED_MARKER from loadBusinessIdentity already tells the model not to
 * invent company facts on such a turn.
 */
export async function partitionByIdentityGate<T extends GatedObjective>(
  supabase: SupabaseClient,
  objectives: T[],
): Promise<{ actionable: T[]; held: Array<{ goal: string }> }> {
  const gated = objectives.filter((o) => o.constraints?.requires_business_identity === true);
  if (!gated.length) return { actionable: objectives, held: [] };

  let profile: unknown;
  try {
    const { data, error } = await supabase
      .from('site_settings')
      .select('value')
      .eq('key', 'company_profile')
      .maybeSingle();
    if (error) throw error;
    profile = data?.value ?? null;
  } catch {
    return { actionable: objectives, held: [] };
  }

  if (hasCoreBusinessIdentity(profile)) return { actionable: objectives, held: [] };
  return {
    actionable: objectives.filter((o) => o.constraints?.requires_business_identity !== true),
    held: gated.map((o) => ({ goal: String(o.goal).split('\n')[0].slice(0, 60) })),
  };
}

export async function loadObjectives(supabase: any, opts?: { unlockedOnly?: boolean }): Promise<string> {
  let query = supabase
    .from('agent_objectives')
    .select('id, goal, status, constraints, success_criteria, progress, created_at, updated_at, locked_by, locked_at')
    .eq('status', 'active');

  if (opts?.unlockedOnly) {
    const staleThreshold = new Date(Date.now() - 30 * 60_000).toISOString();
    query = query.or(`locked_by.is.null,locked_at.lt.${staleThreshold}`);
  }

  const { data } = await query
    .order('created_at', { ascending: false })
    .limit(10);

  if (!data || data.length === 0) return '\nNo active objectives.';

  // Outward-facing objectives ground in Business Identity: without it they are
  // held out of the working set entirely — see partitionByIdentityGate.
  const { actionable: grounded, held } = await partitionByIdentityGate(supabase, data);
  const heldNote = held.length
    ? `\n\nHolding for Business Identity (do NOT work on these, and do NOT write outward-facing content for them):\n${held
        .map((h) => `- "${h.goal}"`)
        .join('\n')}\nThe company profile lacks its core (company name + services), so any content produced now would be generic by construction. These objectives wake automatically once the operator fills in Business Identity — surface the gap in your report instead of generating without it, and never invent an identity to unblock yourself.`
    : '';

  if (grounded.length === 0) {
    return `\nNo objectives are actionable right now — every active objective is holding for Business Identity.${heldNote}`;
  }

  // Objectives that already met their delivery quota this period step aside so
  // the turn goes to other work (they are neither failed nor completed).
  const { actionable, satisfied } = await partitionByCadence(supabase, grounded);
  const cadenceNote = satisfied.length
    ? `\n\nCadence-satisfied this period (do NOT re-deliver these):\n${satisfied
        .map((s) => `- "${s.goal}" — ${s.note}`)
        .join('\n')}`
    : '';

  if (actionable.length === 0) {
    return `\nNo objectives need delivery right now — every active objective has met its cadence for this period.${cadenceNote}${heldNote}\n` +
      `\nThis is NOT a reason to idle: spend the turn on standing value instead — review recent outcomes, follow up staged/blocked work, improve a skill's instructions from what you learned, or surface something the operator should know.`;
  }

  // Priority scoring
  const scored = actionable.map((o: any) => {
    let score = 0;
    const plan = o.progress?.plan;
    const constraints = o.constraints || {};
    const now = Date.now();

    if (constraints.deadline) {
      const daysLeft = (new Date(constraints.deadline).getTime() - now) / 86_400_000;
      if (daysLeft < 0) score += 50;
      else if (daysLeft < 1) score += 40;
      else if (daysLeft < 3) score += 25;
      else if (daysLeft < 7) score += 10;
    }

    if (constraints.priority === 'critical') score += 35;
    else if (constraints.priority === 'high') score += 20;
    else if (constraints.priority === 'medium') score += 10;

    if (plan?.steps?.length) {
      const done = plan.steps.filter((s: any) => s.status === 'done').length;
      const pct = done / plan.steps.length;
      if (pct > 0 && pct < 1) score += 15;
      if (pct >= 0.7) score += 10;
    } else {
      score += 5;
    }

    const daysSinceUpdate = (now - new Date(o.updated_at).getTime()) / 86_400_000;
    if (daysSinceUpdate > 3) score += 8;
    if (daysSinceUpdate > 7) score += 12;

    if (plan?.has_failures) score += 10;

    return { ...o, _priority_score: score };
  });

  scored.sort((a: any, b: any) => b._priority_score - a._priority_score);

  return '\n\nActive objectives (sorted by priority ⬆️):\n' + scored.map((o: any, i: number) => {
    const plan = o.progress?.plan;
    const planInfo = plan
      ? ` | plan: ${plan.steps?.filter((s: any) => s.status === 'done').length}/${plan.total_steps} steps done`
      : ' | NO PLAN (needs decompose_objective)';
    const deadline = o.constraints?.deadline ? ` | ⏰ deadline: ${o.constraints.deadline}` : '';
    const priority = o.constraints?.priority ? ` | priority: ${o.constraints.priority}` : '';
    const nextStep = plan?.steps?.find((s: any) => s.status !== 'done');
    const nextInfo = nextStep ? ` | next: "${nextStep.description || nextStep.action}"` : '';
    const cadence = o._cadence_left != null ? ` | cadence: ${o._cadence_left} left this period` : '';
    return `- #${i + 1} [score:${o._priority_score}] [${o.id}] "${o.goal}"${planInfo}${nextInfo}${deadline}${priority}${cadence}`;
  }).join('\n') + cadenceNote + heldNote;
}

// ─── Heartbeat State ──────────────────────────────────────────────────────────

export async function loadHeartbeatState(supabase: any): Promise<string> {
  const { data } = await supabase
    .from('agent_memory')
    .select('value')
    .eq('key', 'heartbeat_state')
    .maybeSingle();

  if (!data?.value) return '';

  const state = data.value as HeartbeatState;
  const parts: string[] = ['\n\nHEARTBEAT STATE (from previous run):'];
  if (state.last_run) parts.push(`Last run: ${state.last_run}`);
  if (state.objectives_advanced?.length) parts.push(`Objectives advanced last time: ${state.objectives_advanced.join(', ')}`);
  if (state.next_priorities?.length) parts.push(`Priorities flagged: ${state.next_priorities.join(', ')}`);
  if (state.pending_actions?.length) parts.push(`Pending actions: ${state.pending_actions.join(', ')}`);
  if (state.token_usage) parts.push(`Previous token usage: ${state.token_usage.total_tokens} tokens`);
  if (state.iteration_count) parts.push(`Previous iterations: ${state.iteration_count}`);
  return parts.join('\n');
}

export async function saveHeartbeatState(supabase: any, state: HeartbeatState): Promise<void> {
  const { data: existing } = await supabase
    .from('agent_memory').select('id').eq('key', 'heartbeat_state').maybeSingle();

  const record = {
    value: state,
    category: 'context',
    updated_at: new Date().toISOString(),
  };

  if (existing) {
    await supabase.from('agent_memory').update(record).eq('id', existing.id);
  } else {
    await supabase.from('agent_memory')
      .insert({ key: 'heartbeat_state', ...record, created_by: 'flowpilot' });
  }
}

// ─── Lazy Skill Instructions Loader ───────────────────────────────────────────

export async function fetchSkillInstructions(
  supabase: any,
  skillNames: string[],
  alreadyLoaded: Set<string>,
): Promise<string> {
  const toFetch = skillNames.filter(n => !alreadyLoaded.has(n));
  if (toFetch.length === 0) return '';

  const { data } = await supabase
    .from('agent_skills')
    .select('name, instructions')
    .in('name', toFetch)
    .not('instructions', 'is', null);

  if (!data || data.length === 0) return '';

  for (const s of data) alreadyLoaded.add(s.name);

  const lines = data.map((s: any) => `### ${s.name}\n${s.instructions}`);
  return `\n\nSKILL CONTEXT (instructions for skills you just used):\n${lines.join('\n\n')}`;
}

/** @deprecated No-op for backward compatibility */
export async function loadSkillInstructions(_supabase: any): Promise<string> {
  return '';
}

// ─── Skill Gating ─────────────────────────────────────────────────────────────

async function filterGatedSkills(supabase: any, skills: any[]): Promise<any[]> {
  const skillsWithGates = skills.filter((s: any) => s.requires && Array.isArray(s.requires) && s.requires.length > 0);
  if (skillsWithGates.length === 0) return skills;

  const enabledSkillNames = new Set(skills.map((s: any) => s.name));

  const [{ data: moduleSettings }, { data: integrationSettings }] = await Promise.all([
    supabase.from('site_settings').select('value').eq('key', 'modules').maybeSingle(),
    supabase.from('site_settings').select('value').eq('key', 'integrations').maybeSingle(),
  ]);

  const modules = moduleSettings?.value || {};
  const integrations = integrationSettings?.value || {};

  return skills.filter((s: any) => {
    if (!s.requires || !Array.isArray(s.requires) || s.requires.length === 0) return true;

    return s.requires.every((req: any) => {
      switch (req.type) {
        case 'skill':
          return enabledSkillNames.has(req.name);
        case 'integration':
          return integrations[req.key]?.enabled === true;
        case 'module':
          return modules[req.id]?.enabled === true;
        default:
          return true;
      }
    });
  });
}

// ─── Load Skills from Registry ────────────────────────────────────────────────

/**
 * Session-scoped skill cache. Avoids repeated DB queries within a single
 * agent run — skills are loaded once, then re-formatted on tier changes.
 */
export interface SkillCache {
  skills: any[];
  scope: string;
  categories?: string[];
}

/**
 * Load raw skills from DB (once per session). Returns gated, unblocked skills.
 * Pass the result as `cache` to subsequent `loadSkillTools` calls to skip DB.
 */
export async function loadSkillsRaw(
  supabase: any,
  scope: 'internal' | 'external',
  categories?: string[],
): Promise<SkillCache> {
  const scopes = scope === 'internal' ? ['internal', 'both'] : ['external', 'both'];

  // Paginated. This is FlowPilot's entire tool surface for the run: a skill
  // that is not in this array does not exist as far as the ReAct loop is
  // concerned, and the loop will happily conclude "I have no tool for that"
  // and substitute a worse one. PostgREST caps an unbounded select at 1000
  // rows in silence; agent_skills measured 540 rows (538 enabled) on optic on
  // 2026-08-23 and grows with every module. `.in('scope', …)` bounds the VALUES
  // but not the row count, so it is no ceiling at all here. The whole enabled
  // register genuinely IS the question, so pagination is the right remedy.
  const [skillsResult, { data: policyRow }] = await Promise.all([
    readAllRows(supabase, 'agent_skills', {
      columns: 'name, description, tool_definition, scope, requires, category',
      orderBy: 'name',
      filter: (q) => {
        let f = q.eq('enabled', true).in('scope', scopes);
        if (categories && categories.length > 0) f = f.in('category', categories);
        return f;
      },
    }),
    supabase.from('agent_memory').select('value').eq('key', 'tool_policy').maybeSingle(),
  ]);

  if (skillsResult.error) {
    console.error('[reason] Could not read the full skill register:', skillsResult.error);
  } else if (skillsResult.truncated) {
    console.error(
      '[reason] Skill register exceeded the read ceiling — this turn reasons over a ' +
      'prefix of the tool surface.',
    );
  }
  const skills = skillsResult.rows;

  const blockedSkills: Set<string> = new Set();
  if (policyRow?.value?.blocked && Array.isArray(policyRow.value.blocked)) {
    for (const name of policyRow.value.blocked) blockedSkills.add(name);
  }

  if (!skills?.length) return { skills: [], scope, categories };

  const unblockedSkills = blockedSkills.size > 0
    ? skills.filter((s: any) => !blockedSkills.has(s.name))
    : skills;

  const gatedSkills = await filterGatedSkills(supabase, unblockedSkills);

  // Module-aware filter: drop skills whose OWNING module is off (module-gate.ts;
  // the category gate stays as a second net). The same gate the MCP gateway
  // applies, so FlowPilot and external clients see the SAME tool list when an
  // admin toggles a module off — and the executor refuses what slipped through.
  const activeModules = await loadActiveModuleIds(supabase);
  const moduleFilteredSkills = activeModules.has('__all__')
    ? gatedSkills
    : gatedSkills.filter((s: any) => skillModuleOn(s.name, activeModules) && isCategoryActive(s.category, activeModules, SKILL_CATEGORY_MODULES));

  return { skills: moduleFilteredSkills, scope, categories };
}

export async function loadSkillTools(
  supabase: any,
  scope: 'internal' | 'external',
  categories?: string[],
  budgetTier?: SkillBudgetTier,
  cache?: SkillCache,
): Promise<any[]> {
  // Use cache if available, otherwise load fresh
  let { skills: gatedSkills } = cache || await loadSkillsRaw(supabase, scope, categories);

  const filteredSkills = gatedSkills;

  // Tier 3: DROP — only keep top-used skills
  if (budgetTier === 'drop') {
    const weekAgo = new Date();
    weekAgo.setDate(weekAgo.getDate() - 14);
    // A refusal kept as 'success' (enum lagging the deploy) is not usage.
    const { data: recentUsage } = await supabase
      .from('agent_activity')
      .select('skill_name, answer:output->>status')
      .gte('created_at', weekAgo.toISOString())
      .eq('status', 'success')
      .order('created_at', { ascending: false })
      .limit(200);

    const usageCounts: Record<string, number> = {};
    for (const a of (recentUsage || [])) {
      if (a.skill_name && a.answer !== 'refused') usageCounts[a.skill_name] = (usageCounts[a.skill_name] || 0) + 1;
    }

    const scored = gatedSkills.map((s: any) => ({
      ...s,
      _score: (usageCounts[s.name] || 0) + (s.category === 'content' || s.category === 'analytics' ? 2 : 0),
    }));
    scored.sort((a: any, b: any) => b._score - a._score);
    const originalCount = filteredSkills.length;
    gatedSkills = scored.slice(0, 20);
    console.log(`[skill-budget] DROP tier: reduced to ${gatedSkills.length} skills from ${originalCount}`);
  }

  const tier = budgetTier || 'full';

  return gatedSkills
    .filter((s: any) => s.tool_definition?.function)
    .map((s: any) => {
      // The description with the markers (rankableDef), as dispatch and the
      // gateway send — the provider ranks by what it is shown.
      const td = rankableDef(s) ?? s.tool_definition;
      if (!td.type) td.type = 'function';
      try {
        const fixProps = (props: any) => {
          if (!props || typeof props !== 'object') return;
          for (const [, val] of Object.entries(props)) {
            const p = val as any;
            if (!p.type && !p.enum && !p.items && !p.oneOf && !p.anyOf) {
              p.type = 'string';
            }
            if (p.type === 'array' && !p.items) {
              p.items = { type: 'string' };
            }
            if (p.type === 'object' && p.properties) {
              fixProps(p.properties);
            }
          }
        };
        fixProps(td?.function?.parameters?.properties);
        const params = td?.function?.parameters;
        if (params?.required && Array.isArray(params.required) && params.required.length === 0) {
          delete params.required;
        }
      } catch { /* safety net */ }

      // Flatten allOf/oneOf/anyOf/if/then at top level — OpenAI rejects them
      try {
        const params = td?.function?.parameters;
        if (params && typeof params === 'object') {
          td.function.parameters = flattenSchemaForOpenAI(params);
        }
      } catch { /* safety net */ }

      if (tier === 'compact' || tier === 'drop') {
        return providerToolDefinition(compactToolDefinition(td));
      }
      return providerToolDefinition(td);
    });
}

/**
 * The provider boundary. A tool_definition carries FlowWink's own operation
 * metadata beside the OpenAI shape (`risk`, `reversible`, `reversal` — read
 * by the MCP annotations and the staged envelope); the model API gets only
 * `type` and `function`, because a provider that validates its tool schema
 * rejects keys it does not know.
 */
export function providerToolDefinition<T extends { type?: string; function?: unknown }>(td: T): { type: string; function: T['function'] } {
  return { type: td.type || 'function', function: td.function };
}

/**
 * Flatten schemas containing allOf/oneOf/anyOf/if/then/else at the top level.
 * OpenAI's strict tool-calling validator rejects these constructs. We merge
 * all conditional branches' `properties` into a single flat object and
 * preserve only the always-required base `required` array.
 */
function flattenSchemaForOpenAI(schema: any): any {
  if (!schema || typeof schema !== 'object') return { type: 'object', properties: {} };
  const hasUnsafe = ['allOf', 'oneOf', 'anyOf', 'not', 'if', 'then', 'else']
    .some((k) => k in schema);
  if (!hasUnsafe) return schema;

  const out: any = {
    type: 'object',
    properties: { ...(schema.properties || {}) },
  };
  if (Array.isArray(schema.required)) out.required = [...schema.required];
  if (typeof schema.description === 'string') out.description = schema.description;

  const mergeBranchProps = (branch: any) => {
    if (!branch || typeof branch !== 'object') return;
    if (branch.properties && typeof branch.properties === 'object') {
      for (const [k, v] of Object.entries(branch.properties)) {
        if (!(k in out.properties)) out.properties[k] = v;
      }
    }
    for (const key of ['allOf', 'oneOf', 'anyOf'] as const) {
      if (Array.isArray(branch[key])) {
        for (const sub of branch[key]) mergeBranchProps(sub);
      }
    }
    if (branch.then) mergeBranchProps(branch.then);
    if (branch.else) mergeBranchProps(branch.else);
  };

  for (const key of ['allOf', 'oneOf', 'anyOf'] as const) {
    if (Array.isArray(schema[key])) {
      for (const branch of schema[key]) mergeBranchProps(branch);
    }
  }
  if (schema.if) {
    if (schema.then) mergeBranchProps(schema.then);
    if (schema.else) mergeBranchProps(schema.else);
  }
  return out;
}

// ─── Context Pruning ──────────────────────────────────────────────────────────

export async function pruneConversationHistory(
  messages: any[],
  supabase: any,
  opts?: { maxTokens?: number; summaryThreshold?: number }
): Promise<any[]> {
  const maxTokens = opts?.maxTokens || MAX_CONTEXT_TOKENS;
  const threshold = opts?.summaryThreshold || SUMMARY_THRESHOLD;

  let totalTokens = 0;
  for (const msg of messages) {
    const content = typeof msg.content === 'string' ? msg.content : JSON.stringify(msg.content || '');
    totalTokens += Math.ceil(content.length / 4);
    if (msg.tool_calls) {
      totalTokens += Math.ceil(JSON.stringify(msg.tool_calls).length / 4);
    }
  }

  if (totalTokens < threshold) {
    return messages;
  }

  console.log(`[context-pruning] Total ~${totalTokens} tokens exceeds ${threshold}, pruning...`);

  const systemMessages = messages.filter(m => m.role === 'system');
  const conversationMessages = messages.filter(m => m.role !== 'system');

  if (conversationMessages.length <= 6) {
    return messages;
  }

  const keepRecent = Math.min(10, Math.floor(conversationMessages.length / 2));
  const oldMessages = conversationMessages.slice(0, -keepRecent);
  const recentMessages = conversationMessages.slice(-keepRecent);

  await preCompactionFlush(oldMessages, supabase);

  const summary = await summarizeMessages(oldMessages, supabase);

  if (!summary) {
    return [...systemMessages, ...recentMessages];
  }

  const summaryMessage = {
    role: 'system' as const,
    content: `[CONVERSATION SUMMARY — Earlier messages condensed for context]\n${summary}`,
  };

  console.log(`[context-pruning] Pruned ${oldMessages.length} messages into summary (~${Math.ceil(summary.length / 4)} tokens)`);

  return [...systemMessages, summaryMessage, ...recentMessages];
}

async function preCompactionFlush(messages: any[], supabase: any): Promise<void> {
  try {
    const { apiKey, apiUrl, model, provider } = await resolveAiConfig(supabase, 'fast');
    const reasoningClass = provider === 'openai' && isOpenAiReasoningModel(model);

    const transcript = messages
      .filter(m => m.role === 'user' || m.role === 'assistant')
      .map(m => `${m.role}: ${(m.content || '').slice(0, 400)}`)
      .join('\n')
      .slice(0, 8000);

    if (!transcript || transcript.length < 50) return;

    const resp = await fetch(apiUrl, {
      method: 'POST',
      headers: { 'Authorization': `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        model,
        messages: [
          {
            role: 'system',
            content: `You are a memory extraction agent. Extract discrete facts from this conversation that should be remembered long-term.\n\nOutput a JSON array of objects, each with:\n- "key": short identifier (snake_case, max 40 chars) \n- "value": the fact/preference/decision (1-2 sentences max)\n- "category": one of "preference", "context", "fact"\n\nFocus on:\n- User preferences and decisions\n- Configuration choices made\n- Business facts mentioned (names, IDs, URLs, numbers)\n- Explicit corrections or clarifications\n- Important outcomes or results\n\nSkip:\n- Greetings, small talk, acknowledgments\n- Things already obvious from the system prompt\n- Temporary/session-specific details\n\nReturn ONLY the JSON array. If nothing worth remembering, return [].`,
          },
          { role: 'user', content: transcript },
        ],
        ...(reasoningClass
          ? { max_completion_tokens: 600 }
          : { max_tokens: 600, temperature: 0.1 }),
      }),
    });

    if (!resp.ok) {
      console.warn('[pre-compaction] AI extraction failed:', resp.status);
      return;
    }

    const data = await resp.json();
    const content = data.choices?.[0]?.message?.content || '[]';
    
    const cleaned = content.replace(/```json?\n?/g, '').replace(/```/g, '').trim();
    let facts: Array<{ key: string; value: string; category?: string }>;
    try {
      facts = JSON.parse(cleaned);
    } catch {
      console.warn('[pre-compaction] Failed to parse extraction result');
      return;
    }

    if (!Array.isArray(facts) || facts.length === 0) return;

    const toSave = facts.slice(0, 5);
    console.log(`[pre-compaction] Flushing ${toSave.length} facts to memory before pruning`);

    for (const fact of toSave) {
      if (!fact.key || !fact.value) continue;
      const prefixedKey = `conv_${fact.key}`;
      await handleMemoryWrite(supabase, {
        key: prefixedKey,
        value: fact.value,
        category: fact.category || 'context',
      });
    }
  } catch (err) {
    console.error('[pre-compaction] Flush failed (non-fatal):', err);
  }
}

async function summarizeMessages(messages: any[], supabase: any): Promise<string | null> {
  try {
    const { apiKey, apiUrl, model, provider } = await resolveAiConfig(supabase, 'fast');
    const reasoningClass = provider === 'openai' && isOpenAiReasoningModel(model);

    const compactMessages = messages
      .filter(m => m.role === 'user' || m.role === 'assistant')
      .map(m => `${m.role}: ${(m.content || '').slice(0, 500)}`)
      .join('\n');

    if (!compactMessages) return null;

    const resp = await fetch(apiUrl, {
      method: 'POST',
      headers: { 'Authorization': `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        model,
        messages: [
          {
            role: 'system',
            content: 'Summarize this conversation history into a concise context summary (max 500 words). Preserve: key decisions, facts learned, actions taken, user preferences. Drop: greetings, filler, redundant details.',
          },
          { role: 'user', content: compactMessages.slice(0, 12000) },
        ],
        ...(reasoningClass ? { max_completion_tokens: 800 } : { max_tokens: 800 }),
      }),
    });

    if (!resp.ok) return null;
    const data = await resp.json();
    return data.choices?.[0]?.message?.content || null;
  } catch (err) {
    console.error('[context-pruning] Summarization failed:', err);
    return null;
  }
}

// ─── Skill Timeout Wrapper ───────────────────────────────────────────────────

function withTimeout<T>(promise: Promise<T>, ms: number, label: string): Promise<T> {
  return Promise.race([
    promise,
    new Promise<T>((_, reject) =>
      setTimeout(() => reject(new Error(`Skill '${label}' timed out after ${ms}ms`)), ms)
    ),
  ]);
}

function getSkillTimeoutMs(skillName: string): number {
  return SKILL_TIMEOUT_OVERRIDES_MS[skillName] ?? SKILL_TIMEOUT_MS;
}

// ─── Tool Execution Router ───────────────────────────────────────────────────

export async function executeBuiltInTool(
  supabase: any,
  supabaseUrl: string,
  serviceKey: string,
  fnName: string,
  fnArgs: any,
  traceId?: string,
  // FlowChat (agent-operate) vouches for the admin at the keyboard as
  // caller_user_id, so a skill that paces unattended runs (comment_on_task)
  // can tell the two apart, and writes carry the person who asked.
  // enforceCadence (the heartbeat): the built-ins that run skills on the
  // loop's behalf ask the cadence quota before each one, as the loop does.
  opts?: { callerUserId?: string | null; enforceCadence?: boolean; runSkill?: SkillRunner },
): Promise<any> {
  const via = { enforceCadence: opts?.enforceCadence === true };
  const execute = async () => {
    switch (fnName) {
      case 'memory_write': return handleMemoryWrite(supabase, fnArgs);
      case 'memory_read': return handleMemoryRead(supabase, fnArgs);
      case 'objective_update_progress': return handleObjectiveUpdateProgress(supabase, fnArgs);
      case 'objective_complete': return handleObjectiveComplete(supabase, fnArgs);
      case 'objective_delete': return handleObjectiveDelete(supabase, fnArgs);
      case 'memory_delete': return handleMemoryDelete(supabase, fnArgs);
      case 'skill_create': return handleSkillCreate(supabase, fnArgs);
      case 'skill_update': return handleSkillUpdate(supabase, fnArgs);
      case 'skill_list': return handleSkillList(supabase, fnArgs);
      case 'skill_disable': return handleSkillDisable(supabase, fnArgs);
      case 'skill_enable': return handleSkillEnable(supabase, fnArgs);
      case 'skill_delete': return handleSkillDelete(supabase, fnArgs);
      case 'skill_instruct': return handleSkillInstruct(supabase, fnArgs);
      case 'skill_read': return handleSkillRead(supabase, fnArgs);
      case 'soul_update': return handleSoulUpdate(supabase, fnArgs);
      case 'agents_update': return handleAgentsUpdate(supabase, fnArgs);
      case 'heartbeat_protocol_update': return handleHeartbeatProtocolUpdate(supabase, fnArgs);
      case 'automation_create': return handleAutomationCreate(supabase, fnArgs);
      case 'automation_list': return handleAutomationList(supabase, fnArgs);
      case 'automation_update': return handleAutomationUpdate(supabase, fnArgs);
      case 'automation_delete': return handleAutomationDelete(supabase, fnArgs);
      case 'reflect': return handleReflect(supabase, fnArgs);
      case 'decompose_objective': return handleDecomposeObjective(supabase, fnArgs);
      case 'advance_plan': return handleAdvancePlan(supabase, supabaseUrl, serviceKey, fnArgs, via);
      case 'propose_objective': return handleProposeObjective(supabase, fnArgs);
      case 'execute_automation': return handleExecuteAutomation(supabase, supabaseUrl, serviceKey, fnArgs, via);
      case 'workflow_create': return handleWorkflowCreate(supabase, fnArgs);
      case 'workflow_execute': return handleWorkflowExecute(supabase, supabaseUrl, serviceKey, fnArgs, via);
      case 'workflow_list': return handleWorkflowList(supabase);
      case 'workflow_update': return handleWorkflowUpdate(supabase, fnArgs);
      case 'workflow_delete': return handleWorkflowDelete(supabase, fnArgs);
      case 'delegate_task': return handleDelegateTask(supabase, supabaseUrl, serviceKey, fnArgs);
      case 'skill_pack_list': return handleSkillPackList(supabase);
      case 'skill_pack_install': return handleSkillPackInstall(supabase, fnArgs);
      case 'chain_skills': return handleChainSkills(supabase, supabaseUrl, serviceKey, fnArgs, via);
      case 'evaluate_outcomes': return handleEvaluateOutcomes(supabase, fnArgs);
      case 'record_outcome': return handleRecordOutcome(supabase, fnArgs);
    }

    // Not a built-in → the executor. In-process when the run carries it
    // (config.runSkill = executeSkillRequest, which every entrypoint passes
    // since 2026-11-07): one invocation per tool call instead of two (a
    // heartbeat with ten tool calls was eleven), no second auth gate, the JSON
    // once — the loop already runs as the service role inside the same Deno
    // project, the same rule as "FlowPilot does NOT call its own MCP gateway
    // internally". The core is not imported here (see _shared/execute/types.ts).
    // The envelope of a non-2xx (error, code, hint, and on a 403/404/409 the
    // reason) reaches the model either way. It used to be thrown away, so the
    // model and the retry logic saw only "HTTP 409" — and retried an
    // already-executed operation twice. A non-2xx is never retried from here.
    const body: ExecuteRequest = { skill_name: fnName, arguments: fnArgs, agent_type: 'flowpilot' };
    if (traceId) body.trace_id = traceId;
    if (opts?.callerUserId) body.caller_user_id = opts.callerUserId;
    const failed = (status: number, parsed: Record<string, unknown>) => ({
      ...parsed,
      error: typeof parsed.error === 'string' && parsed.error ? parsed.error : `Skill ${fnName} failed: HTTP ${status}`,
      status: 'failed',
      http_status: status,
      retryable: false,
    });
    if (opts?.runSkill) {
      const out = await opts.runSkill(body, SERVICE_CALLER);
      if (out.status < 200 || out.status >= 300) {
        console.error(`[reason] trace=${traceId} agent-execute ${fnName} HTTP ${out.status}: ${JSON.stringify(out.body ?? null).slice(0, 200)}`);
        return failed(out.status, out.body && typeof out.body === 'object' && !Array.isArray(out.body) ? (out.body as Record<string, unknown>) : {});
      }
      return out.body;
    }
    // No runner (a harness that stubs fetch): the HTTP hop.
    const response = await fetch(`${supabaseUrl}/functions/v1/agent-execute`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${serviceKey}`, 'apikey': serviceKey },
      body: JSON.stringify(body),
    });
    if (!response.ok) {
      const errText = await response.text();
      console.error(`[reason] trace=${traceId} agent-execute ${fnName} HTTP ${response.status}: ${errText.slice(0, 200)}`);
      let parsed: Record<string, unknown> = {};
      try { parsed = JSON.parse(errText); } catch { /* not JSON */ }
      return failed(response.status, parsed);
    }
    return response.json();
  };

  // Wrap with timeout (long-running skills get explicit overrides)
  try {
    const timeoutMs = getSkillTimeoutMs(fnName);
    const result: any = await withTimeout(execute(), timeoutMs, fnName);
    // Fel kan komma som returnerad data i två kuvert (direkt eller nästlat) —
    // båda ska bli lärdomar, inte bara kastade undantag.
    const returnedError = result && typeof result === 'object'
      ? (result.error ?? result.result?.error ?? (result.status === 'failed' ? 'status: failed' : null))
      : null;
    if (returnedError) void recordSkillLesson(supabase, fnName, String(returnedError));
    return result;
  } catch (err: any) {
    console.error(`[reason] trace=${traceId} ${fnName} error:`, err.message);
    void recordSkillLesson(supabase, fnName, err.message);
    return { error: err.message, status: 'failed' };
  }
}


// ─── Skill Lessons: fel som återkommer blir minnen ───────────────────────────
//
// Observerat (autoversio, jul–aug 2026): heartbeaten anropade write_blog_post
// utan content och fick EXAKT samma fel varje körning i fem veckor — ett
// självförklarande felmeddelande som aldrig överlevde körningen. Loopen är
// per-körning-statslös; lärdomen måste bo i agent_memory för att nå nästa
// körnings systemprompt (loadMemories läser topp-20, kategori + 150 tecken).
//
// Tröskeln ≥2: engångsfel är brus, upprepning är ett mönster. Fire-and-forget:
// en trasig lektionsskrivning får aldrig fälla skill-anropet den lär av.
export async function recordSkillLesson(supabase: any, skillName: string, errorMsg: string): Promise<void> {
  try {
    const since = new Date(Date.now() - 30 * 24 * 3600 * 1000).toISOString();
    const { count } = await supabase
      .from('agent_activity')
      .select('id', { count: 'exact', head: true })
      .eq('skill_name', skillName)
      .eq('status', 'failed')
      .gte('created_at', since);
    const total = (count ?? 0) + 1; // + det pågående felet, som loggas efter oss
    if (total < 2) return;
    const key = `skill_lesson:${skillName}`;
    const value = `${skillName} has failed ${total}x in 30d, latest: "${lessonText(errorMsg).slice(0, 90)}". Do NOT repeat the same call shape — change arguments/approach or skip with a reason.`;
    const { data: existing } = await supabase
      .from('agent_memory').select('id').eq('key', key).maybeSingle();
    // category is the agent_memory_category enum (preference | context |
    // fact | config | snapshot). This wrote 'skill_lessons', every write
    // failed the cast unseen, and no lesson was ever kept (Nordbrygg
    // 2026-10-31: 7 skills failing repeatedly, 0 lessons). The key prefix
    // skill_lesson: is what marks a lesson.
    const { error } = existing
      ? await supabase.from('agent_memory')
        .update({ value, category: 'context', updated_at: new Date().toISOString() })
        .eq('id', existing.id)
      : await supabase.from('agent_memory')
        .insert({ key, value, category: 'context', created_by: 'flowpilot' });
    if (error) console.warn('[skill-lesson] not recorded:', error.message);
  } catch { /* aldrig fälla anropet vi lär av */ }
}

export function isBuiltInTool(name: string): boolean {
  return BUILT_IN_TOOL_NAMES.has(name);
}

// ─── Non-Streaming Reason Loop ────────────────────────────────────────────────

const TRANSIENT_NETWORK_ERROR = /tls handshake|connection reset|eof|ECONNRESET|socket hang up/i;
const AI_CALL_ATTEMPTS = 3;

/** One provider call, retried on a dropped connection (never on an HTTP answer). */
async function callAiWithRetry(opts: Parameters<typeof callAi>[0]): Promise<Response> {
  for (let attempt = 1; ; attempt++) {
    try {
      return await callAi(opts);
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      if (!TRANSIENT_NETWORK_ERROR.test(message) || attempt >= AI_CALL_ATTEMPTS) throw err;
      await new Promise((r) => setTimeout(r, attempt * 1000));
    }
  }
}

/**
 * A model that names a tool that does not exist gets the closest names it
 * does have, so the next turn calls a real one instead of giving up.
 */
export function didYouMean(fnName: string, toolNames: string[]): string | null {
  const words = fnName.toLowerCase().replace(/_/g, ' ').split(' ').filter((w) => w.length > 2);
  const similar = toolNames.filter((n) => n && words.some((w) => n.toLowerCase().includes(w))).slice(0, 5);
  return similar.length > 0
    ? `Tool "${fnName}" does not exist. Did you mean one of: ${similar.join(', ')}? Use the exact tool name from your available tools.`
    : null;
}

type Loose = Record<string, any>;

/**
 * Fill a `_next_action`'s placeholders from the result that proposed it
 * (`{{blocks}}`, `{{page_id}}`, a missing title or slug).
 */
export function resolveNextActionArgs(nextAction: { args?: Record<string, unknown> }, result: Loose): Loose {
  const nextArgs: Loose = JSON.parse(JSON.stringify(nextAction.args || {}));
  if (nextArgs.blocks === '{{blocks}}' && Array.isArray(result?.blocks)) nextArgs.blocks = result.blocks;
  if (nextArgs.page_id === '{{page_id}}' && (result?.page_id || result?.id)) nextArgs.page_id = result.page_id || result.id;
  if (!nextArgs.title && result?.title) nextArgs.title = result.title;
  if (!nextArgs.slug && result?.slug) nextArgs.slug = result.slug;
  return nextArgs;
}

export async function reason(
  supabase: any,
  messages: any[],
  config: ReasonConfig,
): Promise<ReasonResult> {
  const startTime = Date.now();
  const maxIterations = config.maxIterations || 6;
  const supabaseUrl = Deno.env.get('SUPABASE_URL')!;
  const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;

  const traceId = config.traceId || generateTraceId(config.lockOwner || 'reason');
  const progress = (event: ReasonProgressEvent) => {
    if (!config.onProgress) return;
    try { void Promise.resolve(config.onProgress(event)).catch(() => {}); } catch { /* a listener never stops the run */ }
  };
  const skillOpts = { callerUserId: config.callerUserId ?? null, enforceCadence: config.enforceCadence === true, runSkill: config.runSkill };
  // The run's decisions, kept with its steps (agent_trace_events). Flushed once in finally.
  const why = createTraceRecorder(supabase, traceId);
  // What each step sent, by part — written as one trace event at the end
  // (prompt-sizes.ts): the token count alone never said what made a step grow.
  const stepSizes: Array<StepSize & { iteration: number; prompt_tokens?: number }> = [];
  console.log(`[reason] Starting run trace=${traceId} lane=${config.lockLane || 'none'} tier=${config.tier || 'fast'}`);

  const lane = config.lockLane;
  if (lane) {
    const acquired = await tryAcquireLock(supabase, lane, config.lockOwner || 'reason', 300);
    if (!acquired) {
      console.warn(`[reason] trace=${traceId} Lane '${lane}' is locked — skipping`);
      return {
        response: 'Another agent process is currently running on this context. Please try again in a moment.',
        actionsExecuted: [],
        skillResults: [],
        durationMs: Date.now() - startTime,
        skippedDueToLock: true,
        traceId,
      };
    }
  }

  // Resumption Phase 1: durable run lifecycle. Checkpoint 'running' at start,
  // terminal status in finally. Bookkeeping only — wrapped so it can NEVER
  // break a run (a run's success can't depend on recording that it succeeded).
  let runOutcome: 'completed' | 'failed' = 'failed';
  await checkpointRun(supabase, {
    traceId,
    agent: config.lockOwner || 'flowpilot',
    status: 'running',
  }).catch(() => {});

  try {
    const { apiKey, apiUrl, model, provider } = await resolveAiConfig(supabase, config.tier || 'fast');
    const tokenBudget = config.tokenBudget || DEFAULT_TOKEN_BUDGET;

    const initialTier = resolveSkillBudgetTier(tokenBudget, 0);
    const dispatchMode = !!config.dispatchMode;
    // A surface that brings its own tools (FlowWork's read-only dispatch
    // surface) gets the loop and its guards, and nothing else: no built-ins, no
    // skill catalog, every call goes to its executor.
    const surface = config.toolSurface;
    const builtInTools = surface ? [] : getBuiltInTools(config.builtInToolGroups || ['memory', 'objectives', 'reflect']);
    // The built-ins THIS run was granted. executeBuiltInTool serves every
    // built-in by name, so without this set a dispatch-mode
    // execute_skill({name:'soul_update'}) reached the self-modification tools
    // the heartbeat was never given (2026-10-29 review).
    const grantedBuiltIns = new Set<string>(
      builtInTools.map((t: { function?: { name?: string } }) => t?.function?.name).filter((n): n is string => typeof n === 'string'),
    );
    if (dispatchMode) builtInTools.push(...getDispatchTools());
    let currentSkillTier: SkillBudgetTier = initialTier;

    // Score against what the operator is actually trying to do, not just the
    // trigger phrase. config.scoringIntent (e.g. the active objectives) is folded
    // in so the shared relevance engine surfaces objective-fulfilling skills a
    // generic meta trigger would otherwise rank out.
    const lastUserMsg = [...messages].reverse().find((m: any) => m.role === 'user')?.content || '';
    const scoringIntent = [config.scoringIntent, lastUserMsg].filter(Boolean).join('\n');
    const usageBoost = !surface && (scoringIntent || dispatchMode) ? await loadRecentUsageCounts(supabase).catch(() => ({})) : {};

    // Two ways the 600+ business skills reach the model:
    //  • dispatchMode — behind search_skills / execute_skill (2 tools). We load
    //    the raw catalog ONCE for search ranking; nothing is baked into the tool
    //    array, so the provider tool-cap can never be hit and no contract is ever
    //    truncated, regardless of how many skills exist. Same loop the external
    //    MCP gateway uses (?mode=dispatch).
    //  • pre-narrow (legacy) — bake the top-N relevant skills straight into the
    //    tool array, capped to fit the provider limit (capSkillTools), and
    //    re-applied on every tier reload (else the compact tier repacks the FULL
    //    set and OpenAI 400s with array_above_max_length).
    const capSkillTools = (tools: any[]): any[] => {
      let t = tools;
      const maxSkills = config.maxSkills ?? 25;
      if (scoringIntent && t.length > maxSkills) {
        t = scoreSkillsByIntent(t, scoringIntent, { maxSkills, usageBoost });
      }
      const room = MAX_TOOLS - builtInTools.length - (config.additionalTools || []).length;
      return t.length > room ? t.slice(0, Math.max(0, room)) : t;
    };

    let skillTools: any[] = [];
    let dispatchDefs: any[] = [];   // full tool_definitions, searched on demand
    let skillCache: any;            // raw-skill cache reused across tier reloads (pre-narrow only)
    if (surface) {
      why.add('run_started', `Started with the surface's ${surface.tools.length} tools.`, { mode: 'surface', tools: surface.tools.map((t: { function?: { name?: string } }) => t?.function?.name).filter(Boolean) });
    } else if (dispatchMode) {
      const raw = await loadSkillsRaw(supabase, config.scope, config.skillCategories);
      dispatchDefs = (raw?.skills || []).map((s: any) => rankableDef(s)).filter((d: any) => d?.function?.name);
      why.add('run_started', `Started with ${dispatchDefs.length} skills reachable by search and ${builtInTools.length} built-in tools.`, { mode: 'dispatch', skills_reachable: dispatchDefs.length, built_ins: [...grantedBuiltIns] });
      console.log(`[reason] trace=${traceId} Dispatch mode: ${dispatchDefs.length} skills reachable via search_skills/execute_skill, ${builtInTools.length} built-in tools in context${config.skillCategories ? ` (categories: ${config.skillCategories.join(',')})` : ' (ALL categories)'}`);
    } else {
      skillCache = await loadSkillsRaw(supabase, config.scope, config.skillCategories);
      skillTools = capSkillTools(await loadSkillTools(supabase, config.scope, config.skillCategories, currentSkillTier, skillCache));
      why.add('run_started', `Started with ${skillTools.length} skills pre-selected for the task and ${builtInTools.length} built-in tools.`, { mode: 'pre-narrow', skills: skillTools.map((s: { function?: { name?: string } }) => s?.function?.name).filter(Boolean).slice(0, 40), built_ins: [...grantedBuiltIns] });
      console.log(`[reason] trace=${traceId} Loaded ${builtInTools.length} built-in + ${skillTools.length} skill tools (tier: ${currentSkillTier}, cached)${config.skillCategories ? ` (categories: ${config.skillCategories.join(',')})` : ' (ALL categories)'}`);
    }
    let allTools = surface ? [...surface.tools] : [...builtInTools, ...(config.additionalTools || []), ...skillTools];

    // A surface that already fitted the history to the model's window says so.
    const conversationMessages = config.pruneHistory === false ? [...messages] : await pruneConversationHistory(messages, supabase);
    const usageSource = config.usage?.source ?? `pilot:${config.scope}`;
    const usageUserId = config.usage?.userId;
    const actionsExecuted: string[] = [];
    const skillResults: ReasonResult['skillResults'] = [];
    let finalResponse = '';
    let totalTokenUsage: TokenUsage = { prompt_tokens: 0, completion_tokens: 0, total_tokens: 0 };
    const loadedInstructions = new Set<string>();
    let consecutiveEmptyTurns = 0;
    let memoryFlushed = false;
    const skillFailureCounts: Record<string, number> = {};  // Circuit breaker state
    const circuitBrokenSkills = new Set<string>();           // Skills tripped by circuit breaker
    const recentToolCalls: string[] = [];                    // Same-action detection buffer
    let finishedWithAnswer = false;

    let slowestStepMs = 0;
    let stepStartedAt = 0;
    for (let i = 0; i < maxIterations; i++) {
      if (stepStartedAt) slowestStepMs = Math.max(slowestStepMs, Date.now() - stepStartedAt);
      stepStartedAt = Date.now();
      if (deadlineStopsLoop(Date.now(), config.deadlineAt, slowestStepMs)) {
        why.add('budget_stop', `Stopped: the surface's time limit was reached, or the next step would not fit in it, after ${i} iterations.`, { iteration: i, reason: 'deadline', slowest_step_ms: slowestStepMs });
        console.log(`[reason] trace=${traceId} Deadline: stopping at iteration ${i} (slowest step ${slowestStepMs} ms)`);
        finalResponse = finalResponse || `Stopped at the time limit after ${i} steps: ${actionsExecuted.length} actions done. The next cycle continues.`;
        break;
      }

      if (totalTokenUsage.total_tokens >= tokenBudget) {
        why.add('budget_stop', `Stopped: the token budget (${tokenBudget.toLocaleString()}) was used up.`, { tokens: totalTokenUsage.total_tokens, budget: tokenBudget, iteration: i });
        console.log(`[reason] trace=${traceId} Token budget reached (${totalTokenUsage.total_tokens}/${tokenBudget})`);
        finalResponse = finalResponse || `Stopped at the token budget: ${totalTokenUsage.total_tokens} tokens in ${i} iterations.`;
        break;
      }

      const remainingBudget = tokenBudget - totalTokenUsage.total_tokens;
      if (remainingBudget < tokenBudget * 0.05 && i > 0) {
        why.add('budget_stop', `Stopped early: under 5% of the token budget was left.`, { tokens: totalTokenUsage.total_tokens, budget: tokenBudget, remaining: remainingBudget, iteration: i });
        console.log(`[reason] trace=${traceId} Budget nearly exhausted (${remainingBudget} remaining), stopping early`);
        finalResponse = finalResponse || `Stopped near the token budget: ${actionsExecuted.length} actions in ${i} iterations.`;
        break;
      }

      // OpenClaw §5.4 — Pre-Budget Memory Flush
      if (config.memoryFlush !== false && !memoryFlushed && totalTokenUsage.total_tokens > tokenBudget * MEMORY_FLUSH_THRESHOLD && i > 1) {
        memoryFlushed = true;
        console.log(`[reason] trace=${traceId} Budget at ${Math.round(totalTokenUsage.total_tokens / tokenBudget * 100)}% — flushing context to memory`);
        try {
          const accomplishments = actionsExecuted.length > 0
            ? `Actions: ${actionsExecuted.join(', ')}. Skills: ${skillResults.map(r => `${r.skill}(${r.status})`).join(', ')}`
            : 'No actions yet';
          await handleMemoryWrite(supabase, {
            key: `heartbeat_flush_${new Date().toISOString().slice(0, 10)}`,
            value: `Pre-budget flush at ${totalTokenUsage.total_tokens}/${tokenBudget} tokens. ${accomplishments}. Partial response: ${(finalResponse || '').slice(0, 300)}`,
            category: 'context',
          });
          conversationMessages.push({
            role: 'system',
            content: `⚠️ Token budget at ${Math.round(totalTokenUsage.total_tokens / tokenBudget * 100)}%. Context has been saved to memory. Focus on completing the most important remaining action, then summarize.`,
          });
        } catch (flushErr) {
          console.warn(`[reason] trace=${traceId} Memory flush failed (non-fatal):`, flushErr);
        }
      }

      // Dynamic skill tier degradation (pre-narrow only — dispatch keeps no
      // skills in the tool array, so there is nothing to reload or re-compact).
      const newTier = resolveSkillBudgetTier(tokenBudget, totalTokenUsage.total_tokens);
      if (!dispatchMode && !surface && newTier !== currentSkillTier) {
        console.log(`[reason] trace=${traceId} Skill budget tier changed: ${currentSkillTier} → ${newTier} at ${Math.round(totalTokenUsage.total_tokens / tokenBudget * 100)}%`);
        currentSkillTier = newTier;
        skillTools = capSkillTools(await loadSkillTools(supabase, config.scope, config.skillCategories, currentSkillTier, skillCache));
        allTools = [...builtInTools, ...(config.additionalTools || []), ...skillTools];
        console.log(`[reason] trace=${traceId} Reloaded ${skillTools.length} skill tools at ${currentSkillTier} tier`);
      }

      const tIter = Date.now();
      // callAi speaks Anthropic as well as the OpenAI shape, and sets
      // reasoning_effort 'none' for a gpt-5-class model given tools (the ReAct
      // loop IS tools — without it every call 400s).
      // An answer the model read two turns ago is folded before it is sent again
      // (fold-tool-results.ts): every step resends the whole conversation, and a
      // large answer early was paid for on every later step.
      if (config.foldToolResults !== false) {
        const fold = foldReadToolResults(conversationMessages as LoopMessage[]);
        if (fold.folded > 0) {
          conversationMessages.splice(0, conversationMessages.length, ...(fold.messages as typeof conversationMessages));
          console.log(`[reason] trace=${traceId} folded ${fold.folded} read tool answer(s), ~${Math.round(fold.savedChars / 4)} tokens`);
        }
      }
      stepSizes.push({ iteration: i, ...measurePrompt(conversationMessages as LoopMessage[], allTools) });
      const aiResponse = await callAiWithRetry({
        apiKey, apiUrl, model,
        messages: conversationMessages,
        tools: allTools.length > 0 ? allTools : undefined,
        tool_choice: allTools.length > 0 ? 'auto' : undefined,
      });

      if (!aiResponse.ok) {
        const errText = await aiResponse.text();
        console.error(`[reason] trace=${traceId} AI error:`, aiResponse.status, errText);
        void logAiUsage({
          supabase, source: usageSource, provider, model,
          promptTokens: 0, completionTokens: 0, totalTokens: 0,
          latencyMs: Date.now() - tIter,
          status: aiResponse.status === 429 ? 'rate_limited' : 'error',
          error: errText.slice(0, 500),
          requestId: traceId, userId: usageUserId,
          metadata: { ...config.usage?.metadata, http_status: aiResponse.status, lock_lane: config.lockLane, iteration: i },
        });
        let detail = '';
        try { const parsed = JSON.parse(errText); detail = parsed?.error?.message || parsed?.message || ''; } catch { detail = errText.slice(0, 200); }
        // `status` rides on the error so a surface can answer 429 as 429.
        throw Object.assign(new Error(`AI provider error: ${aiResponse.status}${detail ? ` — ${detail}` : ''}`), { status: aiResponse.status, detail: errText.slice(0, 500) });
      }

      const aiData = await aiResponse.json();

      const usage = aiData.usage || {};
      const iterTokens: TokenUsage = {
        prompt_tokens: usage.prompt_tokens || 0,
        completion_tokens: usage.completion_tokens || 0,
        total_tokens: (usage.prompt_tokens || 0) + (usage.completion_tokens || 0),
      };
      if (stepSizes.length) stepSizes[stepSizes.length - 1].prompt_tokens = iterTokens.prompt_tokens;
      void logAiUsage({
        supabase, source: usageSource, provider, model,
        promptTokens: iterTokens.prompt_tokens,
        completionTokens: iterTokens.completion_tokens,
        totalTokens: iterTokens.total_tokens,
        latencyMs: Date.now() - tIter, status: 'success',
        requestId: traceId, userId: usageUserId,
        metadata: { ...config.usage?.metadata, lock_lane: config.lockLane, tools_count: allTools.length, iteration: i },
      });
      totalTokenUsage = {
        prompt_tokens: totalTokenUsage.prompt_tokens + iterTokens.prompt_tokens,
        completion_tokens: totalTokenUsage.completion_tokens + iterTokens.completion_tokens,
        total_tokens: totalTokenUsage.total_tokens + iterTokens.total_tokens,
      };

      const choice = aiData.choices?.[0];
      if (!choice) throw new Error('No AI response');

      const msg = choice.message;

      if (!msg.tool_calls?.length) {
        // The surface may judge the answer before it is final — FlowWork's
        // "a write bounced and nothing was staged, yet you are finishing".
        const objection = config.beforeFinalAnswer?.(String(msg.content || ''), i) ?? null;
        if (objection) {
          why.add('answer_returned', `Sent the answer back once: ${objection.slice(0, 200)}`, { iteration: i });
          conversationMessages.push(msg);
          conversationMessages.push({ role: 'system', content: objection });
          continue;
        }
        finalResponse = msg.content || 'Done.';
        finishedWithAnswer = true;
        why.add('final_answer', String(finalResponse).replace(/\s+/g, ' ').trim().slice(0, 480) || 'Finished without a closing message.', { iteration: i, actions: actionsExecuted.length });
        break;
      }

      consecutiveEmptyTurns = 0;
      
      conversationMessages.push(msg);

      const calledSkillNames: string[] = [];
      let turnErrors = 0;
      const turnTools: string[] = msg.tool_calls.map((tc: { function: { name: string } }) => tc.function.name);
      const turnResults: Loose[] = [];
      progress({ kind: 'tool_start', iteration: i + 1, tools: turnTools });

      for (const tc of msg.tool_calls) {
        let fnName = tc.function.name;
        let fnArgs: any;
        try { fnArgs = JSON.parse(tc.function.arguments || '{}'); } catch { fnArgs = {}; }

        if (surface) {
          // The surface's tools, under the engine's guards. Keyed by what the
          // call is about (execute_skill → the skill), so three different
          // skills through one wrapper are not "the same action three times".
          const key = surface.keyOf ? surface.keyOf(fnName, fnArgs) : fnName;
          if (circuitBrokenSkills.has(key)) {
            why.add('circuit_broken', `Skipped ${key}: it had already failed ${CIRCUIT_BREAKER_THRESHOLD} times in this run.`, { tool: key });
            conversationMessages.push({ role: 'tool', tool_call_id: tc.id, content: JSON.stringify({ error: `'${key}' failed ${CIRCUIT_BREAKER_THRESHOLD} times in this turn. Try a different approach or tell the user what is missing.`, status: 'circuit_broken' }) });
            turnErrors++;
            continue;
          }
          // Same call with the same arguments three times running: a corrected
          // retry has different arguments and is not a loop.
          recentToolCalls.push(`${key}|${JSON.stringify(fnArgs)}`);
          if (recentToolCalls.length > SAME_ACTION_LIMIT) recentToolCalls.shift();
          if (recentToolCalls.length === SAME_ACTION_LIMIT && recentToolCalls.every((c) => c === recentToolCalls[0])) {
            why.add('loop_detected', `Stopped a loop: ${key} was called ${SAME_ACTION_LIMIT} times in a row with the same arguments.`, { tool: key });
            conversationMessages.push({ role: 'tool', tool_call_id: tc.id, content: JSON.stringify({ error: `Loop detected: '${key}' called ${SAME_ACTION_LIMIT} times in a row with the same arguments. Try a different approach or summarize.`, status: 'loop_detected' }) });
            turnErrors++;
            continue;
          }
          actionsExecuted.push(key);
          let outcome: SurfaceToolOutcome;
          try {
            outcome = await surface.execute(fnName, fnArgs);
          } catch (err) {
            const message = err instanceof Error ? err.message : String(err);
            outcome = { content: JSON.stringify({ error: message }), failed: true };
          }
          if (fnName === 'search_skills') {
            const found = Array.isArray((outcome.result as Loose | undefined)?.skills) ? ((outcome.result as Loose).skills as Array<{ name?: string }>).map((sk) => sk?.name).filter(Boolean) as string[] : [];
            why.add('skill_search', `Searched skills for "${String(fnArgs?.query ?? '').slice(0, 120)}": ${found.length ? found.slice(0, 5).join(', ') : 'nothing matched'}.`, { query: String(fnArgs?.query ?? ''), results: found.slice(0, 20) });
          }
          if (outcome.failed) {
            turnErrors++;
            skillFailureCounts[key] = (skillFailureCounts[key] || 0) + 1;
            if (skillFailureCounts[key] >= CIRCUIT_BREAKER_THRESHOLD) circuitBrokenSkills.add(key);
          } else {
            skillFailureCounts[key] = 0;
          }
          if (outcome.skill) skillResults.push({ skill: outcome.skill.name, status: outcome.skill.status, result: outcome.skill.result });
          conversationMessages.push({ role: 'tool', tool_call_id: tc.id, content: outcome.content });
          if (outcome.result && typeof outcome.result === 'object') turnResults.push(outcome.result as Loose);
          continue;
        }

        // Dispatch sugar: execute_skill({name, arguments}) unwraps to a direct
        // call on the named skill, so every guard below (circuit breaker, same-
        // action detection, self-repair, skill/objective tracking) keys on the
        // REAL skill name — not the "execute_skill" wrapper.
        if (fnName === 'execute_skill' && typeof fnArgs?.name === 'string' && fnArgs.name) {
          const inner = fnArgs.name;
          fnArgs = (fnArgs.arguments && typeof fnArgs.arguments === 'object') ? fnArgs.arguments : {};
          fnName = inner;
        }

        // A built-in the run was not granted is refused, whether the model named
        // it directly or through execute_skill. search_skills is always offered
        // in dispatch mode; execute_skill itself is unwrapped above.
        if (isBuiltInTool(fnName) && fnName !== 'search_skills' && !grantedBuiltIns.has(fnName)) {
          why.add('tool_refused', `Refused ${fnName}: it is not one of the tools this run was given.`, { tool: fnName });
          console.warn(`[reason] trace=${traceId} '${fnName}' is a built-in this run was not granted — refused`);
          conversationMessages.push({
            role: 'tool', tool_call_id: tc.id,
            content: JSON.stringify({ status: 'refused', code: 'FORBIDDEN', retryable: false, error: `'${fnName}' is not available in this run. Use the tools you were given.` }),
          });
          continue;
        }

        // Circuit breaker — skip skills that have tripped
        if (circuitBrokenSkills.has(fnName)) {
          why.add('circuit_broken', `Skipped ${fnName}: it had already failed ${CIRCUIT_BREAKER_THRESHOLD} times in this run.`, { tool: fnName });
          console.warn(`[reason] trace=${traceId} Circuit broken for '${fnName}' — skipping`);
          conversationMessages.push({
            role: 'tool', tool_call_id: tc.id,
            content: JSON.stringify({ error: `Skill '${fnName}' is circuit-broken after ${CIRCUIT_BREAKER_THRESHOLD} consecutive failures. Try a different approach.`, status: 'circuit_broken' }),
          });
          turnErrors++;
          continue;
        }

        // Cadence quota at the call site — the prompt-level partition alone
        // let the model re-deliver after reading the objective back.
        if (config.enforceCadence && !isBuiltInTool(fnName) && fnName !== 'search_skills') {
          const refusal = await cadenceRefusal(supabase, fnName);
          if (refusal) {
            why.add('cadence_refused', `Did not run ${fnName}: its objective's quota for the period is already met.`, { tool: fnName, refusal: refusal as unknown as Record<string, unknown> });
            console.log(`[reason] trace=${traceId} Cadence satisfied for '${fnName}' — refused`);
            conversationMessages.push({ role: 'tool', tool_call_id: tc.id, content: JSON.stringify(refusal) });
            continue;
          }
        }

        // Same-action detection (skip batch-oriented tools like record_outcome which
        // legitimately runs N times with different arguments during outcome evaluation)
        const BATCH_EXEMPT_TOOLS = new Set(['record_outcome', 'memory_write', 'objective_update_progress']);
        if (!BATCH_EXEMPT_TOOLS.has(fnName)) {
          recentToolCalls.push(fnName);
          if (recentToolCalls.length > SAME_ACTION_LIMIT) recentToolCalls.shift();
          if (recentToolCalls.length === SAME_ACTION_LIMIT && recentToolCalls.every(n => n === fnName)) {
            why.add('loop_detected', `Stopped a loop: ${fnName} was called ${SAME_ACTION_LIMIT} times in a row.`, { tool: fnName });
            console.warn(`[reason] trace=${traceId} Same tool '${fnName}' called ${SAME_ACTION_LIMIT}x consecutively — breaking`);
            conversationMessages.push({
              role: 'tool', tool_call_id: tc.id,
              content: JSON.stringify({ error: `Loop detected: '${fnName}' called ${SAME_ACTION_LIMIT} times in a row. Try a different approach or summarize.`, status: 'loop_detected' }),
            });
            turnErrors++;
            continue;
          }
        }

        console.log(`[reason] trace=${traceId} iter=${i} Executing: ${fnName}`, JSON.stringify(fnArgs).slice(0, 200));
        actionsExecuted.push(fnName);

        let result: any;
        let retryCount = 0;
        let lastError = '';

        // Self-Repair Phase 1: retry with param variation on failure
        while (retryCount <= MAX_SELF_REPAIR_RETRIES) {
          try {
            const argsToUse = retryCount === 0 ? fnArgs : { ...fnArgs, _retry: retryCount, _prev_error: lastError };
            // search_skills is served in-process from the raw catalog loaded for
            // dispatch mode — it ranks via the shared engine and returns FULL
            // contracts, so the model never calls a skill with the wrong args.
            result = fnName === 'search_skills'
              ? buildSkillCatalog(dispatchDefs, String(argsToUse?.query || ''), usageBoost, Math.min(Number(argsToUse?.limit) || PILOT_SEARCH_LIMIT, DISPATCH_SEARCH_MAX_LIMIT), { fullContracts: PILOT_FULL_CONTRACTS })
              : await executeBuiltInTool(supabase, supabaseUrl, serviceKey, fnName, argsToUse, traceId, skillOpts);
          } catch (err) {
            result = { error: err instanceof Error ? err.message : String(err) };
          }

          if (fnName === 'search_skills' && retryCount === 0) {
            const found = Array.isArray(result?.skills) ? (result.skills as Array<{ name?: string }>).map((s) => s?.name).filter(Boolean) as string[] : [];
            why.add('skill_search', `Searched skills for "${String(fnArgs?.query ?? '').slice(0, 120)}": ${found.length ? found.slice(0, 5).join(', ') : 'nothing matched'}.`, { query: String(fnArgs?.query ?? ''), results: found.slice(0, 20) });
          }
          const failed = !!(result?.error || result?.status === 'failed');
          if (!failed || retryCount >= MAX_SELF_REPAIR_RETRIES) break;
          // Retry only what the envelope says is safe to retry. A thrown error
          // (a 30 s timeout — the write may have gone through), a non-2xx, a
          // PERIOD_LOCKED or a refusal carry retryable:false or nothing at all;
          // re-sending those with the same arguments is how a write runs twice.
          if (result?.retryable !== true) {
            why.add('not_retried', `${fnName} failed and was not retried (${result?.code ?? 'no retryable flag'}); the model was given the error.`, { tool: fnName, code: result?.code ?? null, error: String(result?.error ?? '').slice(0, 300), http_status: result?.http_status ?? null });
            console.log(`[reason] trace=${traceId} '${fnName}' failed and is not retryable (${result?.code ?? 'no code'}) — handed to the model`);
            break;
          }

          lastError = result?.error || 'unknown';
          retryCount++;
          why.add('retried', `Retried ${fnName} (attempt ${retryCount + 1}): the error was marked retryable.`, { tool: fnName, error: String(lastError).slice(0, 300) });
          console.log(`[reason] trace=${traceId} Self-repair retry ${retryCount}/${MAX_SELF_REPAIR_RETRIES} for '${fnName}': ${lastError}`);
        }

        if (!isBuiltInTool(fnName) && JSON.stringify(result ?? '').includes('Skill not found')) {
          const hint = didYouMean(fnName, allTools.map((t: { function?: { name?: string } }) => t?.function?.name ?? ''));
          if (hint) result = { error: hint, code: 'NOT_FOUND', retryable: false };
        }

        const failed = !!(result?.error || result?.status === 'failed');
        if (failed) {
          turnErrors++;
          // Circuit breaker tracking
          skillFailureCounts[fnName] = (skillFailureCounts[fnName] || 0) + 1;
          if (skillFailureCounts[fnName] >= CIRCUIT_BREAKER_THRESHOLD) {
            circuitBrokenSkills.add(fnName);
            console.warn(`[reason] trace=${traceId} Circuit breaker tripped for '${fnName}' after ${skillFailureCounts[fnName]} failures`);
          }
        } else {
          // Reset failure count on success
          skillFailureCounts[fnName] = 0;
        }

        if (!isBuiltInTool(fnName)) {
          // A 202 — pending approval or a staged operation — is not done work.
          // Counting it as success made plans mark gated steps done and the
          // heartbeat skip its completion pass over nothing (2026-10-29 review).
          const pending = !failed && (result?.status === 'pending_approval' || result?.staged === true || result?.status === 'staged');
          // A refusal (CONTENT_TOO_THIN, PERIOD_LOCKED…) carries no `error` so
          // self-repair leaves it alone — but it is not a success either. It
          // read "write blog post — success" in FlowChat for a post the skill
          // had refused (Nordbrygg, 2026-10-30).
          const refused = !failed && result?.status === 'refused';
          if (refused) {
            why.add('tool_refused', `${fnName} refused the call (${result?.code ?? 'no code'}): ${String(result?.hint ?? result?.reason ?? '').slice(0, 200)}`, { tool: fnName, code: result?.code ?? null });
          }
          skillResults.push({ skill: fnName, status: failed ? 'failed' : refused ? 'refused' : pending ? 'pending' : 'success', result: result?.result || result });
          calledSkillNames.push(fnName);
        }

        conversationMessages.push({ role: 'tool', tool_call_id: tc.id, content: JSON.stringify(result) });
        if (result && typeof result === 'object') turnResults.push(result);
      }

      // A result that names its own next step (migrate_url → manage_page) has
      // it run now, deterministically, rather than hoping the model follows.
      let nextStepDirective = '';
      if (config.autoChainNextAction) {
        for (const raw of turnResults) {
          const res = raw?.result || raw;
          const nextAction = res?._next_action;
          if (!nextStepDirective && typeof nextAction?.instruction === 'string') nextStepDirective = nextAction.instruction;
          if (!nextAction?.tool || typeof nextAction.tool !== 'string') continue;
          if (isBuiltInTool(nextAction.tool) && !grantedBuiltIns.has(nextAction.tool)) continue;
          const nextArgs = resolveNextActionArgs(nextAction, res);
          // An auto-chained skill is a call like any other: the quota holds.
          if (config.enforceCadence && !isBuiltInTool(nextAction.tool)) {
            const refusal = await cadenceRefusal(supabase, nextAction.tool);
            if (refusal) {
              why.add('cadence_refused', `Did not run ${nextAction.tool}: its objective's quota for the period is already met.`, { tool: nextAction.tool, refusal: refusal as unknown as Record<string, unknown> });
              continue;
            }
          }
          why.add('auto_chained', `Ran ${nextAction.tool} at once: the previous result named it as the next step.`, { tool: nextAction.tool });
          console.log(`[reason] trace=${traceId} Auto-chaining next step: ${nextAction.tool}`);
          actionsExecuted.push(nextAction.tool);
          let chained: Loose;
          try {
            chained = await executeBuiltInTool(supabase, supabaseUrl, serviceKey, nextAction.tool, nextArgs, traceId, skillOpts);
          } catch (err) {
            chained = { error: (err instanceof Error && err.message) || `Auto-chain failed for ${nextAction.tool}` };
          }
          if (!isBuiltInTool(nextAction.tool)) {
            const chainedFailed = !!(chained?.error || chained?.status === 'failed');
            skillResults.push({ skill: nextAction.tool, status: chainedFailed ? 'failed' : (chained?.status || 'success'), result: chained?.result || chained });
          }
          conversationMessages.push({
            role: 'system',
            content: [
              `AUTOMATIC TOOL CHAIN COMPLETE: ${nextAction.tool} was executed immediately after the previous tool result.`,
              `Arguments used: ${JSON.stringify(nextArgs)}`,
              `Result: ${JSON.stringify(chained)}`,
              nextAction.tool === 'manage_page'
                ? 'IMPORTANT: The page now already contains the migrated blocks. Do NOT call create_page_block or manage_page_blocks to recreate the same imported blocks again unless you are making an explicit adjustment.'
                : 'Continue only if another tool is still genuinely required.',
            ].join('\n'),
          });
          break;
        }
      }

      // Anti-runaway guard
      if (turnErrors === msg.tool_calls.length && msg.tool_calls.length > 0) {
        consecutiveEmptyTurns++;
        if (consecutiveEmptyTurns >= 2) {
          why.add('error_loop_stopped', `Told the model to stop and summarise: ${consecutiveEmptyTurns} turns in a row where every call failed.`, { turns: consecutiveEmptyTurns });
          console.warn(`[reason] trace=${traceId} ${consecutiveEmptyTurns} consecutive error turns — breaking loop`);
          conversationMessages.push({ role: 'system', content: 'Multiple consecutive tool errors detected. Stop calling failing tools and summarize what you accomplished.' });
        }
      }

      // Report circuit-broken skills in resource meter
      const brokenList = circuitBrokenSkills.size > 0 ? ` | Circuit-broken: ${[...circuitBrokenSkills].join(', ')}` : '';

      // Resource Awareness
      const budgetPct = Math.round((totalTokenUsage.total_tokens / tokenBudget) * 100);
      const iterationsLeft = maxIterations - i - 1;
      if (i > 0) {
        conversationMessages.push({
          role: 'system',
          content: `[Resource meter] Iteration ${i + 1}/${maxIterations} | Tokens: ${totalTokenUsage.total_tokens.toLocaleString()}/${tokenBudget.toLocaleString()} (${budgetPct}%) | Errors this turn: ${turnErrors}/${msg.tool_calls.length} | Remaining iterations: ${iterationsLeft}${brokenList}`,
        });
      }

      // Lazy instruction loading
      if (calledSkillNames.length > 0) {
        const instrContext = await fetchSkillInstructions(supabase, calledSkillNames, loadedInstructions);
        if (instrContext) {
          conversationMessages.push({ role: 'system', content: instrContext });
        }
      }

      if (config.continuationNudge && i < maxIterations - 1) {
        conversationMessages.push({
          role: 'system',
          content: nextStepDirective
            ? `MANDATORY NEXT STEP: ${nextStepDirective}`
            : 'IMPORTANT: If your task requires more steps, call the next tool NOW. Do NOT describe what you will do — just do it by calling the tool. Only respond with text when ALL tool calls are complete.',
        });
      }

      progress({ kind: 'tool_done', iteration: i + 1, tools: turnTools, results_count: msg.tool_calls.length });
    }

    // Out of iterations (or time) mid-work: one tool-less call says what was
    // done, what failed and what is next, instead of an empty answer.
    if (config.summarizeOnExhaustion && !finishedWithAnswer && !finalResponse) {
      try {
        const summary = await callAiWithRetry({
          apiKey, apiUrl, model,
          messages: [...conversationMessages, { role: 'system', content: 'Stop calling tools now. Summarize what was completed, what failed, and the next best step in max 6 lines.' }],
        });
        if (summary.ok) {
          const data = await summary.json();
          finalResponse = data?.choices?.[0]?.message?.content || '';
        }
      } catch (err) {
        console.warn(`[reason] trace=${traceId} Exhaustion summary failed (non-fatal):`, err);
      }
      finalResponse = finalResponse || 'I completed several steps but reached the iteration limit. Please ask me to continue from this point if needed.';
      why.add('final_answer', finalResponse.replace(/\s+/g, ' ').trim().slice(0, 480), { summarized: true, actions: actionsExecuted.length });
    }

    console.log(`[reason] trace=${traceId} Complete: ${actionsExecuted.length} actions, ${totalTokenUsage.total_tokens} tokens, ${Date.now() - startTime}ms`);

    runOutcome = 'completed'; // reached the clean end — an exception below leaves 'failed'
    return {
      response: finalResponse,
      actionsExecuted,
      skillResults,
      durationMs: Date.now() - startTime,
      tokenUsage: totalTokenUsage,
      traceId,
    };
  } finally {
    if (lane) {
      await releaseLock(supabase, lane);
    }
    // Terminal checkpoint on every exit path (including a thrown error).
    await checkpointRun(supabase, { traceId, status: runOutcome }).catch(() => {});
    if (stepSizes.length) {
      const last = stepSizes[stepSizes.length - 1];
      const top = last.largest_answers[0];
      why.add('prompt_sizes',
        `${stepSizes.length} steps; the last sent ${Math.round((last.system + last.user + last.assistant + last.tool_answers + last.tool_schemas) / 1000)}k characters` +
        ` (system ${Math.round(last.system / 1000)}k, tool schemas ${Math.round(last.tool_schemas / 1000)}k, tool answers ${Math.round(last.tool_answers / 1000)}k${top ? `, most from ${top.tool}` : ''}).`,
        { steps: stepSizes });
    }
    // The run's decisions, in one write. Never throws.
    await why.flush();
  }
}
