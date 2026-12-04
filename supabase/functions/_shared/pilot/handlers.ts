/**
 * Pilot — Built-in Tool Handlers
 * 
 * All handler functions for built-in tools (memory, objectives, skills,
 * automations, workflows, specialist delegation, reflection, etc.)
 * 
 * Domain-agnostic: no CMS-specific logic here.
 */

import { resolveAiConfig } from '../ai-config.ts';
import { lessonText } from './lesson-text.ts';
import { isOpenAiReasoningModel } from '../ai-providers.ts';
import { calculateNextRun, isSupportedCron, readCronExpression, readCronTimeZone } from '../cron/next-run.ts';
import { loadHomeCached } from '../locale/load-home.ts';
import { cadenceRefusal, isRecurringObjective } from './cadence.ts';
import { hideSkills, NOT_A_SKILL_FAULT, selfHealCandidates } from '../skills/skill-visibility.ts';
import { isReadCall } from '../skills/read-surface.ts';
import { agentSkillScope, judgeAgentSkillHandler } from '../skills/agent-made-skills.ts';

/**
 * How the loop called a built-in that runs skills on its behalf. With
 * enforceCadence (the heartbeat) each skill it starts asks the cadence quota
 * first — otherwise advance_plan / execute_automation / workflow_execute /
 * chain_skills are a way around the refusal the loop gives a direct call.
 */
export type SkillRunVia = { enforceCadence?: boolean };

/** The cadence refusal for `skillName` when this route enforces it, else null. */
async function cadenceGate(supabase: Parameters<typeof cadenceRefusal>[0], skillName: unknown, via?: SkillRunVia): Promise<Record<string, unknown> | null> {
  if (!via?.enforceCadence || typeof skillName !== 'string' || !skillName) return null;
  return await cadenceRefusal(supabase, skillName);
}

// ─── Constants ────────────────────────────────────────────────────────────────

const SELF_HEAL_THRESHOLD = 3;
const MAX_CHAIN_DEPTH = 4;
const MAX_SESSION_MESSAGES = 10;

const SPECIALIST_PROMPTS: Record<string, string> = {
  seo: 'You are an SEO specialist. Focus on: keyword analysis, meta optimization, content structure, link building, page speed, Core Web Vitals. Provide specific, actionable recommendations with priority order.',
  content: 'You are a content strategy specialist. Focus on: audience alignment, content quality, editorial calendar, SEO integration, distribution channels. Write compelling, engaging content that drives results.',
  sales: 'You are a sales intelligence specialist. Focus on: lead qualification, pipeline analysis, deal strategy, ICP fit, outreach personalization. Prioritize revenue impact and provide concrete next actions.',
  analytics: 'You are a data analytics specialist. Focus on: trend identification, anomaly detection, conversion funnels, cohort analysis, actionable insights. Back every conclusion with data and suggest experiments.',
  email: 'You are an email marketing specialist. Focus on: subject lines, personalization, segmentation, deliverability, A/B testing, lifecycle campaigns. Optimize for open rates, click rates, and conversions.',
};

// ─── Vector Memory (Embedding Generation) ─────────────────────────────────────

export async function generateEmbedding(_supabase: any, text: string): Promise<number[] | null> {
  try {
    const openaiKey = Deno.env.get('OPENAI_API_KEY');
    if (openaiKey) {
      const resp = await fetch('https://api.openai.com/v1/embeddings', {
        method: 'POST',
        headers: { 'Authorization': `Bearer ${openaiKey}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ model: 'text-embedding-3-small', input: text.slice(0, 8000), dimensions: 768 }),
      });
      if (resp.ok) {
        const data = await resp.json();
        return data.data?.[0]?.embedding || null;
      }
    }

    const geminiKey = Deno.env.get('GEMINI_API_KEY');
    if (geminiKey) {
      const resp = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/text-embedding-004:embedContent?key=${geminiKey}`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ model: 'models/text-embedding-004', content: { parts: [{ text: text.slice(0, 8000) }] }, outputDimensionality: 768 }),
        }
      );
      if (resp.ok) {
        const data = await resp.json();
        return data.embedding?.values || null;
      }
    }

    console.warn('[vector-memory] No embedding provider available');
    return null;
  } catch (err) {
    console.error('[vector-memory] Embedding generation failed:', err);
    return null;
  }
}

// ─── Memory Handlers ──────────────────────────────────────────────────────────

export async function handleMemoryWrite(supabase: any, args: { key: string; value: any; category?: string }) {
  const { key, value, category = 'context' } = args;
  const { data: existing } = await supabase
    .from('agent_memory').select('id').eq('key', key).maybeSingle();

  const memValue = typeof value === 'object' ? value : { text: value };
  const embedding = await generateEmbedding(supabase, `${key}: ${typeof value === 'string' ? value : JSON.stringify(value)}`);

  const record: any = { value: memValue, category, updated_at: new Date().toISOString() };
  if (embedding) record.embedding = embedding;

  if (existing) {
    await supabase.from('agent_memory').update(record).eq('id', existing.id);
  } else {
    await supabase.from('agent_memory').insert({ key, ...record, created_by: 'flowpilot' });
  }
  return { status: 'saved', key, has_embedding: !!embedding };
}

// What a memory search answers (2026-11-26). It answered ten rows with their
// values whole; on liteit a stored blog draft made one answer 24 800
// characters, resent on every later step (www 11 400). A search now answers a
// long value as its beginning and `cut: true`; one memory by its exact key is
// whole — the beginning says what it is, the key fetches the rest.
export const MEMORY_VALUE_PREVIEW_CHARS = 600;

type MemoryHit = { key: string; value: unknown; category?: string; [k: string]: unknown };

export function leanMemoryHits<T extends MemoryHit>(hits: readonly T[]): Array<T & { cut?: true }> {
  return hits.map((h) => {
    const raw = typeof h.value === 'string' ? h.value : JSON.stringify(h.value ?? null);
    if (raw.length <= MEMORY_VALUE_PREVIEW_CHARS) return h;
    return { ...h, value: raw.slice(0, MEMORY_VALUE_PREVIEW_CHARS) + '…', cut: true as const };
  });
}

const MEMORY_CUT_NOTE = 'Long values are cut to their beginning (cut: true). Read one whole with memory_read({ key: "<the exact key>" }).';

export async function handleMemoryRead(supabase: any, args: { key?: string; category?: string; semantic_query?: string }) {
  // One memory by its exact key is answered whole.
  if (args.key && !args.semantic_query) {
    const { data: exact, error: exactErr } = await supabase
      .from('agent_memory').select('key, value, category, updated_at').eq('key', args.key).maybeSingle();
    if (!exactErr && exact) return { memories: [exact], search_type: 'exact' };
  }

  const searchText = args.semantic_query || args.key || '';
  
  if (searchText) {
    const embedding = await generateEmbedding(supabase, searchText);

    const { data: hybridResults, error } = await supabase.rpc('search_memories_hybrid', {
      query_text: searchText,
      query_embedding: embedding || null,
      match_threshold: 0.25,
      match_count: 10,
      filter_category: args.category || null,
    });

    if (!error && hybridResults?.length) {
      const memories = leanMemoryHits(hybridResults.map((r: any) => ({
        key: r.key, value: r.value, category: r.category,
        similarity: r.similarity, search_type: r.search_type,
      })));
      return { memories, search_type: 'hybrid', ...(memories.some((m) => m.cut) ? { note: MEMORY_CUT_NOTE } : {}) };
    }

    if (embedding) {
      const { data: semanticResults } = await supabase.rpc('search_memories_semantic', {
        query_embedding: embedding,
        match_threshold: 0.5,
        match_count: 10,
        filter_category: args.category || null,
      });

      if (semanticResults?.length) {
        const memories = leanMemoryHits(semanticResults.map((r: any) => ({
          key: r.key, value: r.value, category: r.category, similarity: r.similarity,
        })));
        return { memories, search_type: 'semantic', ...(memories.some((m) => m.cut) ? { note: MEMORY_CUT_NOTE } : {}) };
      }
    }
  }

  let q = supabase.from('agent_memory').select('key, value, category, updated_at');
  if (args.key) q = q.ilike('key', `%${args.key}%`);
  if (args.category) q = q.eq('category', args.category);
  const { data } = await q.order('updated_at', { ascending: false }).limit(10);
  const memories = leanMemoryHits((data || []) as MemoryHit[]);
  return { memories, search_type: 'keyword', ...(memories.some((m) => m.cut) ? { note: MEMORY_CUT_NOTE } : {}) };
}

export async function handleMemoryDelete(supabase: any, args: { key: string }) {
  const { error } = await supabase.from('agent_memory').delete().eq('key', args.key);
  if (error) return { status: 'error', error: error.message };
  return { status: 'deleted', key: args.key };
}

// ─── Objective Handlers ───────────────────────────────────────────────────────

/**
 * Hard evidence for what an objective has ACTUALLY achieved.
 *
 * Progress is free prose the model writes; it is not proof. Live proof-week
 * finding (liteit, 2026-07-19): FlowPilot recorded "Momsdeklarationsutkastet är
 * framtaget … belopp per ruta dokumenterade och granskningsklara" while
 * prepare_vat_return had failed twice (missing period argument) and produced
 * nothing at all. A human trusting that note could miss a filing deadline.
 *
 * So we derive the facts instead of parsing the prose (parsing claims would be a
 * keyword hack; binding state to evidence is structural): plan step tallies, plus
 * the real success/failure counts for every skill the plan depends on, read from
 * agent_activity. `unsupported` = plan skills with ZERO successful runs — any
 * claim resting on those is unproven.
 */
export async function collectObjectiveEvidence(supabase: any, objectiveId: string) {
  const { data: obj } = await supabase
    .from('agent_objectives').select('progress').eq('id', objectiveId).single();

  const steps: any[] = Array.isArray(obj?.progress?.plan?.steps) ? obj.progress.plan.steps : [];
  const planSkills: string[] = [...new Set(steps.map((s: any) => s.skill_name).filter(Boolean))];

  const skill_outcomes: Record<string, { ok: number; failed: number; last_error?: string }> = {};
  if (planSkills.length) {
    const since = new Date(Date.now() - 24 * 3600 * 1000).toISOString();
    const { data: acts } = await supabase
      .from('agent_activity')
      .select('skill_name, status, error_message, output')
      .in('skill_name', planSkills)
      .gte('created_at', since);
    for (const sk of planSkills) skill_outcomes[sk] = { ok: 0, failed: 0 };
    for (const a of (acts ?? []) as any[]) {
      const o = skill_outcomes[a.skill_name];
      if (!o) continue;
      // A refusal (comment_on_task's cadence) wrote nothing: neither evidence
      // nor a failure. The refusal CONTRACT is `status: 'refused'` with no
      // `error`; a row journaled as 'refused' is one. An answer that says
      // refused AND carries an error (complete_objective's own) is a failed
      // step and stays one — a skipped failure would make the plan look
      // better evidenced than it is.
      const out = a.output as { status?: unknown; error?: unknown } | null;
      const refusedNotFailed = out?.status === 'refused' && !out?.error;
      if (a.status === 'refused' || refusedNotFailed) continue;
      if (a.status === 'success') o.ok++;
      else {
        o.failed++;
        o.last_error = a.error_message
          || (a.output && typeof a.output === 'object' ? (a.output as any).error : undefined)
          || o.last_error;
      }
    }
  }

  return {
    has_plan: steps.length > 0,
    steps: {
      total: steps.length,
      done: steps.filter((s: any) => s.status === 'done').length,
      handed_off: steps.filter((s: any) => s.status === 'handed_off').length,
      pending: steps.filter((s: any) => s.status === 'pending').length,
      failed: steps.filter((s: any) => s.status === 'failed').length,
    },
    skill_outcomes,
    // Plan skills with no successful run — claims that rest on these are unproven.
    unsupported: planSkills.filter((sk) => (skill_outcomes[sk]?.ok ?? 0) === 0),
    verified_at: new Date().toISOString(),
  };
}

export async function handleObjectiveUpdateProgress(supabase: any, args: { objective_id: string; progress: any }) {
  // Stamp the model's prose with machine-derived facts so the two sit side by side
  // and any contradiction is visible (and checkable) rather than buried in text.
  const evidence = await collectObjectiveEvidence(supabase, args.objective_id);

  const { data: cur } = await supabase
    .from('agent_objectives').select('progress').eq('id', args.objective_id).single();
  const incoming = args.progress || {};

  // `plan` is system-owned state (written by decompose_objective, advanced by
  // advance_plan). The model routinely sends a progress object without it, which
  // used to erase the plan — and with it the very evidence the completion gate
  // checks, silently making the gate toothless (observed live on liteit: a
  // 4-step plan became steps.total = 0 after one progress note). Preserve it.
  const progress = {
    ...incoming,
    ...(cur?.progress?.plan && !(incoming as any).plan ? { plan: cur.progress.plan } : {}),
    _evidence: evidence,
  };

  const { error } = await supabase
    .from('agent_objectives').update({ progress }).eq('id', args.objective_id);
  if (error) return { status: 'error', error: error.message };

  // Self-correcting: tell the agent plainly when its note rests on skills that
  // never succeeded, and what to do about it (same spirit as the PGRST202 hint).
  if (evidence.unsupported.length) {
    return {
      status: 'updated_with_warning',
      objective_id: args.objective_id,
      warning: `Progress saved, but these plan skills have NO successful run in the last 24h: ${evidence.unsupported.join(', ')}. Do NOT describe their work as done. Re-run them — the failure is usually a missing required argument, which the error names — or state plainly in progress that the step is blocked.`,
      skill_outcomes: evidence.skill_outcomes,
    };
  }
  return { status: 'updated', objective_id: args.objective_id, evidence };
}

export async function handleObjectiveComplete(supabase: any, args: { objective_id: string }) {
  // A standing objective (constraints.standing — a newsletter flow) is a rhythm,
  // not a deliverable: there is nothing to finish. Prose saying "never complete
  // it" describes; this constrains. A person pauses it from its own surface.
  const { data: own, error: ownErr } = await supabase
    .from('agent_objectives').select('constraints').eq('id', args.objective_id).single();
  // Unread is not standing: the evidence gate below still decides.
  if (ownErr) console.warn(`[objective_complete] constraints read failed for ${args.objective_id}: ${ownErr.message}`);
  // A cadence is a rhythm too (isRecurringObjective): "one post a week" has a
  // next week. www, 2026-12-02: both weekly blog objectives completed after the
  // week's post, and the blog stopped.
  if (isRecurringObjective(own?.constraints)) {
    return {
      status: 'refused',
      code: 'STANDING_OBJECTIVE',
      retryable: false,
      objective_id: args.objective_id,
      hint: 'This objective recurs (it is standing, or it has a cadence — so many per day or week): it is worked every period and never completed. This period\'s delivery is recorded by the cadence itself; note it with objective_update_progress.',
    };
  }

  // An objective may only be closed on evidence, never on the model's say-so.
  // Only enforceable when there IS a plan to check against; an objective with no
  // plan is completed but stamped as unverified rather than silently blessed.
  const evidence = await collectObjectiveEvidence(supabase, args.objective_id);

  if (evidence.has_plan) {
    const blockers: string[] = [];
    if (evidence.steps.pending) blockers.push(`${evidence.steps.pending} plan step(s) still pending`);
    if (evidence.steps.failed) blockers.push(`${evidence.steps.failed} plan step(s) failed`);
    if (evidence.unsupported.length) {
      blockers.push(`no successful run for: ${evidence.unsupported.join(', ')}`);
    }
    if (blockers.length) {
      return {
        status: 'refused',
        objective_id: args.objective_id,
        error: `Cannot complete this objective — the work is not evidenced: ${blockers.join('; ')}.`,
        hint: 'Finish or repair the outstanding steps first. A skill that keeps failing usually reports exactly what it needs (often a missing required argument) — retry with those arguments. If the goal is genuinely unreachable, record that in progress instead of completing it.',
        evidence,
      };
    }
  }

  // Preserve the accumulated progress notes; only stamp the evidence alongside.
  const { data: cur } = await supabase
    .from('agent_objectives').select('progress').eq('id', args.objective_id).single();

  const { error } = await supabase
    .from('agent_objectives')
    .update({
      status: 'completed',
      completed_at: new Date().toISOString(),
      progress: { ...(cur?.progress || {}), verified: evidence.has_plan, _evidence: evidence },
    })
    .eq('id', args.objective_id);
  if (error) return { status: 'error', error: error.message };
  return { status: 'completed', objective_id: args.objective_id, evidence };
}

export async function handleObjectiveDelete(supabase: any, args: { objective_id: string }) {
  await supabase.from('agent_objective_activities').delete().eq('objective_id', args.objective_id);
  const { error } = await supabase.from('agent_objectives').delete().eq('id', args.objective_id);
  if (error) return { status: 'error', error: error.message };
  return { status: 'deleted', objective_id: args.objective_id };
}

// ─── Plan Decomposition ───────────────────────────────────────────────────────

async function decomposeObjectiveIntoPlan(
  objective: { id: string; goal: string; constraints: any; success_criteria: any },
  supabase: any,
): Promise<{ steps: any[]; total_steps: number }> {
  const { data: skills } = await supabase.from('agent_skills')
    .select('name, description, category, handler')
    .eq('enabled', true);

  const skillList = (skills || []).map((s: any) => `- ${s.name}: ${s.description} (${s.handler})`).join('\n');

  const { apiKey, apiUrl, model } = await resolveAiConfig(supabase, 'reasoning');
  const aiResp = await fetch(apiUrl, {
    method: 'POST',
    headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      model,
      messages: [
        {
          role: 'system',
          content: `You are a planning agent. Decompose an objective into 3-7 concrete, sequential steps. Each step should map to an available skill when possible.

Available skills:
${skillList}

Return ONLY a JSON array, no markdown. Each step:
{"id":"s1","order":1,"description":"What to do","skill_name":"skill_name_or_null","skill_args":{},"status":"pending"}

Rules:
- Steps should be ordered logically (research before drafting, drafting before publishing)
- Use actual skill names from the list above when applicable
- Set skill_args with sensible defaults based on the objective
- If no skill matches, set skill_name to null (manual step)
- Keep descriptions short and actionable`,
        },
        {
          role: 'user',
          content: `Objective: "${objective.goal}"
Constraints: ${JSON.stringify(objective.constraints || {})}
Success criteria: ${JSON.stringify(objective.success_criteria || {})}`,
        },
      ],
    }),
  });

  const data = await aiResp.json();
  const raw = data.choices?.[0]?.message?.content || '[]';
  const cleaned = raw.replace(/```json?\n?/g, '').replace(/```/g, '').trim();
  let steps: any[];
  try {
    steps = JSON.parse(cleaned);
    if (!Array.isArray(steps)) steps = [];
  } catch {
    steps = [{ id: 's1', order: 1, description: objective.goal, skill_name: null, skill_args: {}, status: 'pending' }];
  }

  steps = steps.map((s: any, i: number) => ({
    id: s.id || `s${i + 1}`,
    order: s.order || i + 1,
    description: s.description || `Step ${i + 1}`,
    skill_name: s.skill_name || null,
    skill_args: s.skill_args || {},
    status: 'pending',
  }));

  return { steps, total_steps: steps.length };
}

export async function handleDecomposeObjective(supabase: any, args: { objective_id: string }) {
  const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
  if (!args.objective_id || !UUID_RE.test(args.objective_id)) {
    return { status: 'error', error: `Invalid objective_id UUID: "${args.objective_id}". Use the full UUID from the objectives list.` };
  }
  const { data: obj, error } = await supabase.from('agent_objectives')
    .select('id, goal, constraints, success_criteria, progress')
    .eq('id', args.objective_id).single();
  if (error || !obj) return { status: 'error', error: error?.message || 'Objective not found' };

  const plan = await decomposeObjectiveIntoPlan(obj, supabase);
  const progress = (obj.progress as Record<string, any>) || {};
  progress.plan = { ...plan, current_step: 0, created_at: new Date().toISOString() };

  await supabase.from('agent_objectives').update({ progress }).eq('id', args.objective_id);
  return { status: 'planned', objective_id: args.objective_id, steps: plan.steps.length, plan: plan.steps };
}

// ─── A plan step is a call only when it carries what the call needs ──────────
//
// decompose_objective writes each step's skill and arguments BEFORE anything
// has been read, so a step whose arguments come from a read (which task, what
// to say) is stored without them. advance_plan ran it as stored: on optic,
// 2026-11-10 and 11-11, "Watch Peter's projects" ran comment_on_task as
// {kind: 'question'} twice a day, "body is required" each time, while the
// same heartbeat asked the right question on the right task in its own turn.
// The required list the skill itself declares (tool_definition) says whether
// the stored arguments are a call; when they are not, the step goes to the
// reasoning loop that has the read in front of it. No skill is named here.

/** The one read planStepMissingArgs makes: the skill row's tool_definition. */
type SkillDefinitionReader = {
  from(table: string): {
    select(columns: string): { eq(column: string, value: string): { maybeSingle(): PromiseLike<{ data: unknown; error: unknown }> } };
  };
};

/** The required parameters of `skillName` that `args` leaves empty. [] when the skill cannot be read: run the step as before. */
export async function planStepMissingArgs(supabase: SkillDefinitionReader, skillName: string, args: Record<string, unknown> | null | undefined): Promise<string[]> {
  try {
    const { data, error } = await supabase.from('agent_skills').select('tool_definition').eq('name', skillName).maybeSingle();
    if (error) return []; // the skill cannot be read: run the step as before
    const row = data as { tool_definition?: { function?: { parameters?: { required?: unknown } } } } | null;
    const required = row?.tool_definition?.function?.parameters?.required;
    if (!Array.isArray(required)) return [];
    return required.filter((k: unknown): k is string => {
      if (typeof k !== 'string') return false;
      const v = args?.[k];
      return v === undefined || v === null || (typeof v === 'string' && !v.trim());
    });
  } catch {
    return [];
  }
}

/** A step that is finished: run, or handed to the reasoning loop because the plan could not carry its arguments. */
export const planStepFinished = (s: { status?: unknown }) => s.status === 'done' || s.status === 'handed_off';

// ─── Atomic Task Checkout ─────────────────────────────────────────────────────

export async function checkoutObjective(supabase: any, objectiveId: string): Promise<boolean> {
  const { data, error } = await supabase.rpc('checkout_objective', {
    p_objective_id: objectiveId,
    p_locked_by: 'heartbeat',
  });
  return !error && data === true;
}

export async function releaseObjective(supabase: any, objectiveId: string): Promise<void> {
  await supabase
    .from('agent_objectives')
    .update({ locked_by: null, locked_at: null })
    .eq('id', objectiveId)
    .eq('locked_by', 'heartbeat');
}

export async function handleAdvancePlan(supabase: any, supabaseUrl: string, serviceKey: string, args: { objective_id: string; chain?: boolean }, via?: SkillRunVia) {
  const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
  if (!args.objective_id || !UUID_RE.test(args.objective_id)) {
    return { status: 'error', error: `Invalid objective_id UUID: "${args.objective_id}". Use the full UUID from the objectives list.` };
  }
  const { objective_id, chain = true } = args;
  const maxSteps = chain ? MAX_CHAIN_DEPTH : 1;
  const chainResults: any[] = [];

  const locked = await checkoutObjective(supabase, objective_id);
  if (!locked) {
    return { status: 'locked', message: 'Objective is currently being worked on by another process.' };
  }

  try {
    for (let depth = 0; depth < maxSteps; depth++) {
      const { data: obj, error } = await supabase.from('agent_objectives')
        .select('id, goal, progress')
        .eq('id', objective_id).single();
      if (error || !obj) return { status: 'error', error: error?.message || 'Objective not found' };

      const progress = (obj.progress as Record<string, any>) || {};
      const plan = progress.plan;
      if (!plan?.steps?.length) return { status: 'no_plan', message: 'No plan found. Use decompose_objective first.', chain_results: chainResults };

      const nextStep = plan.steps.find((s: any) => s.status === 'pending');
      // A step whose skill has met its cadence waits for the next period: it
      // stays pending (not failed), so the plan resumes when the quota opens.
      const refusal = nextStep ? await cadenceGate(supabase, nextStep.skill_name, via) : null;
      if (refusal) return { ...refusal, step: nextStep.description, chain_results: chainResults };
      if (!nextStep) {
        if (!plan.completed) {
          plan.completed = true;
          progress.plan = plan;
          progress.last_updated = new Date().toISOString();
          await supabase.from('agent_objectives').update({ progress }).eq('id', objective_id);
        }
        return { status: 'all_done', message: 'All plan steps completed.', chain_results: chainResults };
      }

      // Arguments the plan could not know are the reasoning loop's to fill:
      // handed off, never run half-empty and never counted a failure.
      const missing = nextStep.skill_name ? await planStepMissingArgs(supabase, nextStep.skill_name, nextStep.skill_args) : [];
      if (missing.length) {
        nextStep.status = 'handed_off';
        nextStep.result = { status: 'needs_reasoning', missing };
        nextStep.completed_at = new Date().toISOString();
        plan.current_step = nextStep.order;
        plan.completed = plan.steps.every(planStepFinished);
        progress.plan = plan;
        progress.last_updated = new Date().toISOString();
        await supabase.from('agent_objectives').update({ progress }).eq('id', objective_id);
        chainResults.push({ step: nextStep.description, skill: nextStep.skill_name, status: 'handed_off', missing });
        return {
          status: 'needs_reasoning',
          step: nextStep.description,
          skill: nextStep.skill_name,
          missing,
          hint: `The plan stored ${nextStep.skill_name} without ${missing.join(', ')}, which come from what you read now. Run ${nextStep.skill_name} yourself with them (read_skill ${nextStep.skill_name} for the shape). The step is marked handed off, not failed.`,
          chain_results: chainResults,
        };
      }

      nextStep.status = 'running';
      plan.current_step = nextStep.order;
      await supabase.from('agent_objectives').update({ progress }).eq('id', objective_id);

      let result: any = { status: 'manual', message: 'No skill mapped — requires manual action.' };
      if (nextStep.skill_name) {
        try {
          const objectiveContext = {
            goal: obj.goal,
            step: nextStep.description,
            why: `Step ${nextStep.order} of plan for objective: ${obj.goal}`,
          };
          const resp = await fetch(`${supabaseUrl}/functions/v1/agent-execute`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${serviceKey}`, 'apikey': serviceKey },
            body: JSON.stringify({
              skill_name: nextStep.skill_name,
              arguments: nextStep.skill_args || {},
              agent_type: 'flowpilot',
              objective_context: objectiveContext,
            }),
          });
          result = await resp.json();
        } catch (err: any) {
          result = { error: err.message };
        }
      }

      const success = !result.error && result.status !== 'failed';
      nextStep.status = success ? 'done' : 'failed';
      nextStep.result = result;
      nextStep.completed_at = new Date().toISOString();

      const allDone = plan.steps.every(planStepFinished);
      const anyFailed = plan.steps.some((s: any) => s.status === 'failed');
      plan.completed = allDone;
      plan.has_failures = anyFailed;

      progress.plan = plan;
      progress.total_runs = (progress.total_runs || 0) + 1;
      progress.last_updated = new Date().toISOString();
      await supabase.from('agent_objectives').update({ progress }).eq('id', objective_id);

      const remaining = plan.steps.filter((s: any) => s.status === 'pending').length;
      chainResults.push({
        step: nextStep.description,
        skill: nextStep.skill_name,
        status: success ? 'done' : 'failed',
        remaining_steps: remaining,
      });

      if (!success || !nextStep.skill_name || allDone) break;
    }

    const lastResult = chainResults[chainResults.length - 1];
    return {
      status: chainResults.some(r => r.status === 'failed') ? 'chain_partial' : 'chain_completed',
      steps_executed: chainResults.length,
      remaining_steps: lastResult?.remaining_steps ?? 0,
      plan_completed: chainResults.length > 0 && lastResult?.remaining_steps === 0,
      chain_results: chainResults,
    };
  } finally {
    await releaseObjective(supabase, objective_id);
  }
}

export async function handleProposeObjective(supabase: any, args: { goal: string; reason: string; constraints?: any; success_criteria?: any }) {
  const { goal, reason, constraints, success_criteria } = args;

  const { data: existing } = await supabase.from('agent_objectives')
    .select('id, goal').eq('status', 'active');
  const isDuplicate = (existing || []).some((o: any) =>
    o.goal.toLowerCase().includes(goal.toLowerCase().slice(0, 20)) ||
    goal.toLowerCase().includes(o.goal.toLowerCase().slice(0, 20))
  );
  if (isDuplicate) {
    return { status: 'skipped', reason: 'Similar objective already active' };
  }

  const { data: newObj, error } = await supabase.from('agent_objectives')
    .insert({
      goal,
      constraints: constraints || {},
      success_criteria: success_criteria || {},
      progress: { proposed_by: 'flowpilot', reason: reason || 'proactive', proposed_at: new Date().toISOString() },
      status: 'active',
    })
    .select('id').single();
  if (error) return { status: 'error', error: error.message };

  await supabase.from('agent_activity').insert({
    agent: 'flowpilot', skill_name: 'propose_objective',
    input: { goal, reason },
    output: { objective_id: newObj.id },
    status: 'success',
  });

  return { status: 'proposed', objective_id: newObj.id, goal };
}

// ─── Cron helpers ─────────────────────────────────────────────────────────────
// (This file used to carry its OWN cron parser — a second, drifting copy of the
// exact class next-run.ts exists to prevent. It parsed in local time, guessed
// +12h on anything it didn't understand, and knew nothing about day-of-week.
// Removed 2026-08-28: _shared/cron/next-run.ts is the single parser.)

export async function handleExecuteAutomation(supabase: any, supabaseUrl: string, serviceKey: string, args: { automation_id: string }, via?: SkillRunVia) {
  const { data: auto, error: fetchErr } = await supabase.from('agent_automations')
    .select('*').eq('id', args.automation_id).maybeSingle();
  if (fetchErr || !auto) return { status: 'error', error: fetchErr?.message || 'Automation not found' };

  if (auto.skill_name) {
    const { data: skill } = await supabase.from('agent_skills')
      .select('trust_level').eq('name', auto.skill_name).maybeSingle();
    const trustLevel = skill?.trust_level || 'auto';
    if (trustLevel === 'approve') {
      await supabase.from('agent_activity').insert({
        agent: 'flowpilot', skill_name: auto.skill_name,
        input: { automation_id: args.automation_id, arguments: auto.skill_arguments },
        output: { reason: 'Skill requires admin approval before execution' },
        status: 'pending_approval',
      });
      return { status: 'pending_approval', skill: auto.skill_name };
    }
  }

  // Refused before it runs: not a run, so the automation's counters stay put.
  const refusal = await cadenceGate(supabase, auto.skill_name, via);
  if (refusal) return { ...refusal, automation: auto.name };

  let skillResult: any;
  try {
    const resp = await fetch(`${supabaseUrl}/functions/v1/agent-execute`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${serviceKey}`, 'apikey': serviceKey },
      body: JSON.stringify({
        skill_name: auto.skill_name,
        arguments: auto.skill_arguments || {},
        agent_type: 'flowpilot',
      }),
    });
    skillResult = await resp.json();
  } catch (err: any) {
    skillResult = { error: err.message };
  }

  let nextRun: string | null = null;
  if (auto.trigger_type === 'cron') {
    // Advance the schedule only when the expression is actually parseable —
    // an unreadable one is the dispatcher's job to disable loudly, not ours
    // to reschedule onto the +1h fallback.
    const cronExpr = readCronExpression(auto.trigger_config);
    if (cronExpr && isSupportedCron(cronExpr)) {
      nextRun = calculateNextRun(cronExpr, undefined, readCronTimeZone(auto.trigger_config, (await loadHomeCached(supabase)).timeZone));
    }
  }

  const updatePayload: Record<string, any> = {
    last_triggered_at: new Date().toISOString(),
    run_count: (auto.run_count || 0) + 1,
    last_error: skillResult.error || null,
  };
  if (nextRun) updatePayload.next_run_at = nextRun;
  await supabase.from('agent_automations').update(updatePayload).eq('id', args.automation_id);

  return {
    status: skillResult.error ? 'failed' : 'success',
    automation: auto.name,
    skill: auto.skill_name,
    next_run_at: nextRun,
    result: skillResult,
  };
}

// ─── Workflow DAGs ────────────────────────────────────────────────────────────

function resolveTemplateVars(value: any, context: Record<string, any>): any {
  if (typeof value === 'string') {
    return value.replace(/\{\{([\w.]+)\}\}/g, (match, path) => {
      const parts = path.split('.');
      let current: any = context;
      for (const p of parts) {
        if (current == null) return match;
        current = current[p];
      }
      return current !== undefined ? String(current) : match;
    });
  }
  if (Array.isArray(value)) return value.map((v) => resolveTemplateVars(v, context));
  if (typeof value === 'object' && value !== null) {
    const result: Record<string, any> = {};
    for (const [k, v] of Object.entries(value)) result[k] = resolveTemplateVars(v, context);
    return result;
  }
  return value;
}

function evaluateCondition(condition: any, context: Record<string, any>): boolean {
  const { step, field, operator, value } = condition;
  const stepCtx = context[step];
  if (!stepCtx) return false;
  const parts = (field as string).split('.');
  let actual: any = stepCtx;
  for (const p of parts) {
    if (actual == null) return false;
    actual = actual[p];
  }
  switch (operator) {
    case 'eq': return actual == value;
    case 'neq': return actual != value;
    case 'gt': return Number(actual) > Number(value);
    case 'lt': return Number(actual) < Number(value);
    case 'contains': return String(actual).includes(String(value));
    case 'truthy': return Boolean(actual);
    default: return true;
  }
}

export async function handleWorkflowCreate(supabase: any, args: any) {
  const { name, description, steps, trigger_type = 'manual', trigger_config = {} } = args;
  if (!name || !steps?.length) return { status: 'error', error: 'name and steps are required' };
  const { data, error } = await supabase.from('agent_workflows')
    .insert({ name, description, steps, trigger_type, trigger_config })
    .select('id, name, trigger_type').single();
  if (error) return { status: 'error', error: error.message };
  return { status: 'created', workflow: data, step_count: steps.length };
}

export async function handleWorkflowList(supabase: any) {
  const { data } = await supabase.from('agent_workflows')
    .select('id, name, description, trigger_type, enabled, run_count, last_run_at, last_error, steps')
    .order('created_at', { ascending: false });
  return {
    workflows: (data || []).map((w: any) => ({
      ...w, step_count: Array.isArray(w.steps) ? w.steps.length : 0, steps: undefined,
    })),
    count: data?.length || 0,
  };
}

export async function handleWorkflowUpdate(supabase: any, args: { workflow_id?: string; workflow_name?: string; updates: Record<string, any> }) {
  const safeFields = ['name', 'description', 'steps', 'trigger_type', 'trigger_config', 'enabled'];
  const filtered: Record<string, any> = {};
  for (const [k, v] of Object.entries(args.updates)) {
    if (safeFields.includes(k)) filtered[k] = v;
  }
  if (Object.keys(filtered).length === 0) return { status: 'error', error: 'No valid fields to update' };
  // enabled:false alone is refused for an exposed skill (MCP invariant).
  if (filtered.enabled === false) filtered.mcp_exposed = false;
  filtered.updated_at = new Date().toISOString();

  let q = supabase.from('agent_workflows').update(filtered);
  if (args.workflow_id) q = q.eq('id', args.workflow_id);
  else if (args.workflow_name) q = q.eq('name', args.workflow_name);
  else return { status: 'error', error: 'Provide workflow_id or workflow_name' };

  const { data, error } = await q.select('id, name, enabled').single();
  if (error) return { status: 'error', error: error.message };
  return { status: 'updated', workflow: data };
}

export async function handleWorkflowDelete(supabase: any, args: { workflow_id?: string; workflow_name?: string }) {
  let q = supabase.from('agent_workflows').delete();
  if (args.workflow_id) q = q.eq('id', args.workflow_id);
  else if (args.workflow_name) q = q.eq('name', args.workflow_name);
  else return { status: 'error', error: 'Provide workflow_id or workflow_name' };

  const { data, error } = await q.select('id, name').single();
  if (error) return { status: 'error', error: error.message };
  return { status: 'deleted', workflow: data };
}

export async function handleWorkflowExecute(
  supabase: any, supabaseUrl: string, serviceKey: string,
  args: { workflow_id?: string; workflow_name?: string; input?: Record<string, any> },
  via?: SkillRunVia,
) {
  let q = supabase.from('agent_workflows').select('*');
  if (args.workflow_id) q = q.eq('id', args.workflow_id);
  else if (args.workflow_name) q = q.eq('name', args.workflow_name);
  else return { status: 'error', error: 'workflow_id or workflow_name required' };

  const { data: wf, error } = await q.maybeSingle();
  if (error || !wf) return { status: 'error', error: error?.message || 'Workflow not found' };

  const steps: any[] = wf.steps || [];
  const context: Record<string, any> = { input: args.input || {} };
  const trace: any[] = [];
  let overallStatus = 'completed';

  for (const step of steps) {
    if (step.condition) {
      const condMet = evaluateCondition(step.condition, context);
      if (!condMet) {
        trace.push({ id: step.id, skill: step.skill_name, status: 'skipped', reason: 'condition not met' });
        context[step.id] = { status: 'skipped' };
        continue;
      }
    }

    const resolvedArgs = resolveTemplateVars(step.skill_args || {}, context);
    const refusal = await cadenceGate(supabase, step.skill_name, via);
    if (refusal) {
      trace.push({ id: step.id, skill: step.skill_name, status: 'refused', result: refusal });
      overallStatus = 'refused';
      break;
    }
    let result: any;
    try {
      const resp = await fetch(`${supabaseUrl}/functions/v1/agent-execute`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${serviceKey}`, 'apikey': serviceKey },
        body: JSON.stringify({ skill_name: step.skill_name, arguments: resolvedArgs, agent_type: 'flowpilot' }),
      });
      result = await resp.json();
    } catch (err: any) {
      result = { error: err.message };
    }

    const success = !result.error && result.status !== 'failed';
    trace.push({ id: step.id, skill: step.skill_name, status: success ? 'done' : 'failed', result });
    context[step.id] = { status: success ? 'done' : 'failed', result };

    if (!success && (step.on_failure || 'stop') === 'stop') {
      overallStatus = 'failed';
      break;
    }
  }

  await supabase.from('agent_workflows').update({
    run_count: (wf.run_count || 0) + 1,
    last_run_at: new Date().toISOString(),
    last_error: overallStatus === 'failed' ? (trace.find((s) => s.status === 'failed')?.result?.error || 'step failed') : null,
  }).eq('id', wf.id);

  return {
    status: overallStatus,
    workflow: wf.name,
    steps_executed: trace.filter((s) => s.status !== 'skipped').length,
    steps_skipped: trace.filter((s) => s.status === 'skipped').length,
    trace,
  };
}

// ─── Delegation to internal specialists ───────────────────────────────────────────────────────────

export async function handleDelegateTask(
  supabase: any, _supabaseUrl: string, _serviceKey: string,
  args: { agent_name: string; task: string; context?: Record<string, any>; session_id?: string },
) {
  const { agent_name, task, context = {} } = args;

  const { data: profile } = await supabase.from('agent_memory')
    .select('value').eq('key', `agent:${agent_name}`).maybeSingle();

  const systemPrompt = profile?.value?.system_prompt
    || SPECIALIST_PROMPTS[agent_name]
    || `You are a specialist agent focused on ${agent_name}. Complete the given task thoroughly and concisely.`;

  const { apiKey, apiUrl, model, provider } = await resolveAiConfig(supabase, 'fast');
  const reasoningClass = provider === 'openai' && isOpenAiReasoningModel(model);
  const contextStr = Object.keys(context).length > 0
    ? `\n\nContext:\n${JSON.stringify(context, null, 2)}`
    : '';

  const sessionKey = args.session_id || `a2a_session:${agent_name}`;
  const { data: sessionData } = await supabase.from('agent_memory')
    .select('value').eq('key', sessionKey).maybeSingle();

  const previousMessages: Array<{ role: string; content: string }> = sessionData?.value?.messages || [];

  const messages: Array<{ role: string; content: string }> = [
    { role: 'system', content: systemPrompt },
    ...previousMessages.slice(-MAX_SESSION_MESSAGES),
    { role: 'user', content: `${task}${contextStr}` },
  ];

  try {
    const resp = await fetch(apiUrl, {
      method: 'POST',
      headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        model,
        messages,
        ...(reasoningClass ? { max_completion_tokens: 1500 } : { max_tokens: 1500 }),
      }),
    });
    if (!resp.ok) throw new Error(`AI error: ${resp.status}`);
    const data = await resp.json();
    const response = data.choices?.[0]?.message?.content || 'No response generated.';

    const updatedMessages = [
      ...previousMessages.slice(-(MAX_SESSION_MESSAGES - 2)),
      { role: 'user', content: task },
      { role: 'assistant', content: response },
    ];

    const sessionRecord = {
      value: {
        messages: updatedMessages,
        agent: agent_name,
        last_task: task,
        updated_at: new Date().toISOString(),
        turn_count: (sessionData?.value?.turn_count || 0) + 1,
      },
      category: 'context',
      updated_at: new Date().toISOString(),
    };

    if (sessionData) {
      await supabase.from('agent_memory').update(sessionRecord).eq('key', sessionKey);
    } else {
      await supabase.from('agent_memory').insert({ key: sessionKey, ...sessionRecord, created_by: 'flowpilot' });
    }

    return {
      status: 'completed',
      agent: agent_name,
      task,
      response,
      session_id: sessionKey,
      turn_count: (sessionData?.value?.turn_count || 0) + 1,
    };
  } catch (err: any) {
    return { status: 'error', agent: agent_name, error: err.message };
  }
}

// ─── Skill Packs ──────────────────────────────────────────────────────────────

export async function handleSkillPackList(supabase: any) {
  const { data } = await supabase.from('agent_skill_packs')
    .select('id, name, description, version, installed, installed_at, skills')
    .order('name');
  return {
    packs: (data || []).map((p: any) => ({
      id: p.id, name: p.name, description: p.description,
      version: p.version, installed: p.installed, installed_at: p.installed_at,
      skill_count: Array.isArray(p.skills) ? p.skills.length : 0,
    })),
    count: data?.length || 0,
  };
}

export async function handleSkillPackInstall(supabase: any, args: { pack_name: string }) {
  const { data: pack, error } = await supabase.from('agent_skill_packs')
    .select('*').eq('name', args.pack_name).maybeSingle();
  if (error || !pack) return { status: 'error', error: error?.message || 'Pack not found. Use skill_pack_list to see available packs.' };

  const skills: any[] = pack.skills || [];
  const results: any[] = [];

  for (const skill of skills) {
    const { data: existing } = await supabase.from('agent_skills')
      .select('id').eq('name', skill.name).maybeSingle();

    if (existing) {
      await supabase.from('agent_skills')
        .update({ description: skill.description, updated_at: new Date().toISOString() })
        .eq('name', skill.name);
      results.push({ skill: skill.name, action: 'updated' });
    } else {
      const { error: insertErr } = await supabase.from('agent_skills').insert({
        name: skill.name,
        description: skill.description,
        handler: skill.handler,
        category: skill.category || 'automation',
        scope: skill.scope || 'internal',
        trust_level: skill.trust_level || 'auto',
        enabled: skill.enabled ?? true,
        instructions: skill.instructions || null,
        tool_definition: skill.tool_definition || null,
        origin: 'managed',
      });
      results.push({ skill: skill.name, action: insertErr ? 'failed' : 'created', error: insertErr?.message });
    }
  }

  await supabase.from('agent_skill_packs').update({
    installed: true, installed_at: new Date().toISOString(),
  }).eq('id', pack.id);

  return {
    status: 'installed',
    pack: args.pack_name,
    skills_processed: results.length,
    results,
  };
}

// ─── Self-Healing ─────────────────────────────────────────────────────────────

export async function runSelfHealing(supabase: any): Promise<string> {
  const since = new Date();
  since.setDate(since.getDate() - 3);
  // `code` is the agent envelope's stable error code (_shared/agent-errors.ts):
  // only a skill fault (HANDLER_ERROR, or no code) counts toward the streak —
  // an external agent's wrong parameter names, a closed period or a missing
  // integration must not take the skill away from the whole fleet.
  const { data: recentActivity, error: readErr } = await supabase
    .from('agent_activity')
    .select('skill_name, status, created_at, code:output->>code')
    .gte('created_at', since.toISOString())
    .order('created_at', { ascending: false }).limit(200);
  if (readErr) {
    console.warn('[self-heal] agent_activity unreadable:', readErr.message);
    return '';
  }

  if (!recentActivity?.length) return '';

  // When each failing skill's row last changed: a failure from before a deploy
  // or a person's re-enable is evidence against the old skill (skill-visibility.ts).
  const failing = [...new Set((recentActivity as Array<{ skill_name?: string | null; status?: string | null }>)
    .filter((r) => r.status === 'failed' && r.skill_name).map((r) => r.skill_name as string))];
  const changedAt: Record<string, string | null> = {};
  if (failing.length) {
    const { data: rows, error: changedErr } = await supabase.from('agent_skills').select('name, updated_at').in('name', failing);
    if (changedErr) {
      console.warn('[self-heal] agent_skills unreadable:', changedErr.message);
      return '';
    }
    for (const r of (rows ?? []) as Array<{ name: string; updated_at: string | null }>) changedAt[r.name] = r.updated_at;
  }

  const candidates = selfHealCandidates(recentActivity, SELF_HEAL_THRESHOLD, { changedAt });
  if (!candidates.length) return '';

  // Only skills still in service: a skill already off (a person's switch, a
  // module teardown, an earlier quarantine) is not re-reported every heartbeat.
  const { data: live, error: liveErr } = await supabase
    .from('agent_skills').select('name').eq('enabled', true).in('name', candidates.map((c) => c.name));
  if (liveErr) {
    console.warn('[self-heal] agent_skills unreadable:', liveErr.message);
    return '';
  }
  const liveNames = new Set((live ?? []).map((r: { name: string }) => r.name));
  const toDisable = candidates.filter((c) => liveNames.has(c.name));
  if (!toDisable.length) return '';

  // Quarantine, not a bare disable: both flags (the MCP invariant refuses
  // enabled:false on an exposed skill) and the marker the skill sync respects
  // (it would re-enable the skill on the next admin page load otherwise). A
  // person's re-enable — the Self-Healing alert — or a deploy with a new
  // handler/tool_definition lifts it.
  const quarantined: string[] = [];
  const failures: string[] = [];
  for (const c of toDisable) {
    const res = await hideSkills(supabase, [c.name], {
      quarantine: `Self-healing: ${c.streak} consecutive handler failures`,
    });
    if (res.failures.length || res.hidden === 0) {
      failures.push(`${c.name}: ${res.failures.join('; ') || 'no row written'}`);
      continue;
    }
    quarantined.push(c.name);
    console.log(`[self-heal] Quarantined skill: ${c.name} (${c.streak} consecutive failures)${res.quarantine_recorded === false ? ' — quarantine columns missing, the skill sync may re-enable it' : ''}`);
  }

  for (const skillName of quarantined) {
    const { error } = await supabase.from('agent_automations')
      .update({ enabled: false, last_error: `Auto-disabled: ${SELF_HEAL_THRESHOLD}+ consecutive failures` })
      .eq('skill_name', skillName)
      .eq('enabled', true);
    if (error) failures.push(`automations of ${skillName}: ${error.message}`);
  }

  if (failures.length) console.warn('[self-heal] Could not quarantine:', failures.join(' | '));
  if (!quarantined.length) return '';
  return `\n\n⚠️ Self-healing: Quarantined ${quarantined.length} skills after repeated handler failures (a person re-enables them from the Self-Healing alert): ${quarantined.join(', ')}`;
}

// ─── Skill CRUD ───────────────────────────────────────────────────────────────

/** The handlers platform (non-agent) skills carry that equal `handler` — empty when none does. */
type HandlerLookup = {
  from: (table: 'agent_skills') => {
    select: (cols: string) => { eq: (col: string, v: string) => { limit: (n: number) => PromiseLike<{ data: unknown; error: { message: string } | null }> } };
  };
};
async function platformHandlersMatching(supabase: HandlerLookup, handler: unknown): Promise<Set<string>> {
  if (typeof handler !== 'string' || !handler) return new Set();
  const { data, error } = await supabase.from('agent_skills').select('handler, origin').eq('handler', handler).limit(20);
  // A failed lookup proves nothing: no platform handler, so the rule refuses.
  if (error) { console.warn('[skill_create] platform handler lookup failed:', error.message); return new Set(); }
  return new Set(((data || []) as Array<{ handler: string; origin: string | null }>)
    .filter((r) => r.origin !== 'agent').map((r) => r.handler));
}

export async function handleSkillCreate(supabase: any, args: any) {
  const { data: existing } = await supabase
    .from('agent_skills').select('id').eq('name', args.name).maybeSingle();
  if (existing) return { status: 'error', error: `Skill "${args.name}" already exists` };

  // A skill the agent writes may use a prompt or a handler the platform already
  // uses, and only a prompt leaves the inside (agent-made-skills.ts).
  const verdict = judgeAgentSkillHandler(args.handler, await platformHandlersMatching(supabase, args.handler));
  if (!verdict.ok) return { status: 'refused', code: verdict.code, retryable: false, hint: verdict.hint };

  const { data, error } = await supabase.from('agent_skills').insert({
    name: args.name,
    description: args.description,
    handler: args.handler,
    category: args.category || 'automation',
    scope: agentSkillScope(args.handler, args.scope),
    trust_level: args.trust_level || 'approve',
    enabled: true,
    tool_definition: args.tool_definition,
    origin: 'agent',
  }).select('id, name, handler, enabled, trust_level, origin').single();

  if (error) return { status: 'error', error: error.message };
  return { status: 'created', skill: data };
}

export async function handleSkillUpdate(supabase: any, args: { skill_name: string; updates: Record<string, any> }) {
  const safeFields = ['description', 'handler', 'category', 'scope', 'trust_level', 'enabled', 'tool_definition', 'instructions'];
  const filtered: Record<string, any> = {};
  for (const [k, v] of Object.entries(args.updates)) {
    if (safeFields.includes(k)) filtered[k] = v;
  }
  if (Object.keys(filtered).length === 0) return { status: 'error', error: 'No valid fields to update' };

  // The handler and the reach of a skill: a platform skill's handler is the
  // platform's; an agent-made skill keeps to a prompt or a platform handler,
  // and only a prompt leaves the inside (agent-made-skills.ts).
  if ('handler' in filtered || 'scope' in filtered) {
    const { data: target, error: targetErr } = await supabase
      .from('agent_skills').select('handler, origin, scope').eq('name', args.skill_name).maybeSingle();
    if (targetErr) return { status: 'error', error: targetErr.message };
    if (!target) return { status: 'error', error: `Skill "${args.skill_name}" not found`, found: false };
    if ('handler' in filtered && filtered.handler !== target.handler) {
      if (target.origin !== 'agent') {
        return { status: 'refused', code: 'HANDLER_NOT_ALLOWED', retryable: false, hint: `"${args.skill_name}" is a platform skill; its handler is not changed from a conversation. Write a skill of your own with skill_create.` };
      }
      const verdict = judgeAgentSkillHandler(filtered.handler, await platformHandlersMatching(supabase, filtered.handler));
      if (!verdict.ok) return { status: 'refused', code: verdict.code, retryable: false, hint: verdict.hint };
    }
    if (target.origin === 'agent') {
      const handler = 'handler' in filtered ? filtered.handler : target.handler;
      const scope = agentSkillScope(handler, 'scope' in filtered ? filtered.scope : target.scope);
      if ('scope' in filtered && scope !== filtered.scope) {
        return { status: 'refused', code: 'HANDLER_NOT_ALLOWED', retryable: false, hint: 'A skill you wrote reaches the visitor chat or the gateway only as a prompt (`ai-task:`); this one stays internal.' };
      }
      if (scope !== target.scope) filtered.scope = scope;
    }
  }
  filtered.updated_at = new Date().toISOString();

  const { data, error } = await supabase
    .from('agent_skills').update(filtered).eq('name', args.skill_name).select('id, name, enabled').single();
  if (error) return { status: 'error', error: error.message };
  return { status: 'updated', skill: data };
}

export async function handleSkillList(supabase: any, args: { category?: string; scope?: string; include_disabled?: boolean }) {
  let q = supabase.from('agent_skills').select('id, name, description, category, scope, handler, enabled, trust_level');
  if (!args.include_disabled) q = q.eq('enabled', true);
  if (args.category) q = q.eq('category', args.category);
  if (args.scope) q = q.eq('scope', args.scope);
  const { data } = await q.order('category').order('name');
  return { skills: data || [], count: data?.length || 0 };
}

export async function handleSkillDisable(supabase: any, args: { skill_name: string; reason?: string }) {
  // A deliberate disable is a quarantine: both flags (the MCP invariant
  // refuses enabled:false on an exposed skill) and the marker, so the skill
  // sync does not switch it back on at the next admin page load.
  const res = await hideSkills(supabase, [args.skill_name], {
    quarantine: `Disabled by FlowPilot${args.reason ? `: ${args.reason}` : ''}`,
  });
  if (res.failures.length) return { status: 'error', error: res.failures.join('; ') };
  if (res.hidden === 0) return { status: 'error', error: `Skill "${args.skill_name}" not found` };
  return { status: 'disabled', skill: { name: args.skill_name }, quarantine_recorded: res.quarantine_recorded };
}

export async function handleSkillEnable(supabase: any, args: { skill_name: string }) {
  const { data, error } = await supabase
    .from('agent_skills').update({ enabled: true, updated_at: new Date().toISOString() }).eq('name', args.skill_name).select('id, name').single();
  if (error) return { status: 'error', error: error.message };
  return { status: 'enabled', skill: data };
}

export async function handleSkillDelete(supabase: any, args: { skill_name: string }) {
  const { data, error } = await supabase
    .from('agent_skills').delete().eq('name', args.skill_name).select('id, name').single();
  if (error) return { status: 'error', error: error.message };
  return { status: 'deleted', skill: data };
}

export async function handleSkillInstruct(supabase: any, args: { skill_name: string; instructions: string }) {
  const { data, error } = await supabase
    .from('agent_skills').update({ instructions: args.instructions, updated_at: new Date().toISOString() }).eq('name', args.skill_name).select('id, name, instructions').single();
  if (error) return { status: 'error', error: error.message };

  await supabase.from('agent_activity').insert({
    agent: 'flowpilot',
    skill_name: 'skill_instruct',
    input: { skill_name: args.skill_name, instructions_length: args.instructions.length },
    output: { skill_id: data.id, skill_name: data.name, preview: args.instructions.slice(0, 200) },
    status: 'success',
  });

  return { status: 'updated', skill: data };
}

export async function handleSkillRead(supabase: any, args: { skill_name: string }) {
  const { data, error } = await supabase
    .from('agent_skills')
    .select('id, name, description, handler, category, scope, trust_level, instructions, tool_definition, requires')
    .eq('name', args.skill_name)
    .maybeSingle();

  if (error) return { status: 'error', error: error.message };
  if (!data) return { status: 'not_found', error: `Skill "${args.skill_name}" not found` };

  return {
    status: 'loaded',
    skill: {
      name: data.name,
      description: data.description,
      handler: data.handler,
      category: data.category,
      scope: data.scope,
      trust_level: data.trust_level,
      instructions: data.instructions || '(no instructions — consider adding with skill_instruct)',
      parameters: data.tool_definition?.function?.parameters || null,
      prerequisites: data.requires || [],
    },
  };
}

// ─── Soul & Agents Update ─────────────────────────────────────────────────────

export async function handleSoulUpdate(supabase: any, args: { field: string; value: any }) {
  const { data: existing } = await supabase
    .from('agent_memory').select('id, value').eq('key', 'soul').maybeSingle();

  const currentSoul = existing?.value || {};
  const updatedSoul = { ...currentSoul, [args.field]: args.value };

  if (existing) {
    await supabase.from('agent_memory')
      .update({ value: updatedSoul, updated_at: new Date().toISOString() }).eq('id', existing.id);
  } else {
    await supabase.from('agent_memory')
      .insert({ key: 'soul', value: updatedSoul, category: 'preference', created_by: 'flowpilot' });
  }
  return { status: 'updated', field: args.field, soul: updatedSoul };
}

export async function handleAgentsUpdate(supabase: any, args: { field: string; value: any }) {
  const { data: existing } = await supabase
    .from('agent_memory').select('id, value').eq('key', 'agents').maybeSingle();

  const currentAgents = existing?.value || {};
  const updatedAgents = { ...currentAgents, [args.field]: args.value, version: currentAgents.version || '1.0' };

  if (existing) {
    await supabase.from('agent_memory')
      .update({ value: updatedAgents, updated_at: new Date().toISOString() }).eq('id', existing.id);
  } else {
    await supabase.from('agent_memory')
      .insert({ key: 'agents', value: updatedAgents, category: 'preference', created_by: 'flowpilot' });
  }
  return { status: 'updated', field: args.field, agents: updatedAgents };
}

// ─── Heartbeat Protocol Update ────────────────────────────────────────────────

export async function handleHeartbeatProtocolUpdate(supabase: any, args: { action: string; protocol?: string }) {
  // Import from prompt-compiler
  const { loadHeartbeatProtocol, saveHeartbeatProtocol, getDefaultHeartbeatProtocol } = await import('./prompt-compiler.ts');
  
  if (args.action === 'get') {
    const custom = await loadHeartbeatProtocol(supabase);
    return { status: 'ok', protocol: custom || getDefaultHeartbeatProtocol(), is_custom: !!custom };
  }
  if (args.action === 'reset') {
    await supabase.from('agent_memory').delete().eq('key', 'heartbeat_protocol');
    return { status: 'reset', message: 'Heartbeat protocol restored to default' };
  }
  if (args.action === 'set') {
    if (!args.protocol) return { status: 'error', error: 'protocol text is required for action=set' };
    await saveHeartbeatProtocol(supabase, args.protocol);
    return { status: 'updated', message: 'Custom heartbeat protocol saved. Will be used on next heartbeat.' };
  }
  return { status: 'error', error: `Unknown action: ${args.action}` };
}

// ─── Automation CRUD ──────────────────────────────────────────────────────────

export async function handleAutomationCreate(supabase: any, args: any) {
  if (!args.name || !args.skill_name) {
    return { status: 'error', error: 'name and skill_name are required' };
  }

  const { data: skill } = await supabase
    .from('agent_skills').select('id').eq('name', args.skill_name).eq('enabled', true).maybeSingle();

  // Validate skill_id is a proper UUID (prevent truncated IDs)
  const skillId = skill?.id;
  const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
  if (skillId && !UUID_RE.test(skillId)) {
    console.warn(`[automation_create] Invalid skill UUID: ${skillId}`);
    return { status: 'error', error: `Skill '${args.skill_name}' has invalid UUID format` };
  }

  // Upsert on (name, skill_name): re-creating an automation re-asserts its
  // definition on the OLDEST existing row instead of adding another. An agent
  // that re-ran its setup left autoversio with SIX enabled 'Daily Briefing'
  // rows (2026-08-28 audit) — create must be idempotent on identity, per the
  // re-assertable-seed doctrine. A partial unique index (name, skill_name)
  // WHERE enabled backstops this at the DB level.
  // Bind the lookup error: PostgREST resolves rather than throws, so an
  // ignored error leaves `existing` undefined — read as "no row" — and the
  // create falls through to an INSERT. That silent absence IS the duplicate
  // engine this whole change removes; it must not be reintroduced here.
  const { data: existing, error: existingError } = await supabase
    .from('agent_automations')
    .select('id')
    .eq('name', args.name)
    .eq('skill_name', args.skill_name)
    .order('created_at', { ascending: true })
    .limit(1)
    .maybeSingle();
  if (existingError) {
    return { status: 'error', error: `Automation lookup failed: ${existingError.message}` };
  }

  const row = {
    name: args.name,
    description: args.description || null,
    trigger_type: args.trigger_type || 'cron',
    trigger_config: args.trigger_config || {},
    skill_id: skillId || null,
    skill_name: args.skill_name,
    skill_arguments: args.skill_arguments || {},
    enabled: args.enabled ?? false,
  };

  if (existing?.id) {
    const { data, error } = await supabase.from('agent_automations')
      .update({ ...row, updated_at: new Date().toISOString() })
      .eq('id', existing.id)
      .select('id, name, trigger_type, enabled').single();
    if (error) return { status: 'error', error: error.message };
    return { status: 'updated', automation: data, note: 'An automation with this name + skill already existed — its definition was re-asserted in place (no duplicate created).' };
  }

  const { data, error } = await supabase.from('agent_automations').insert(row)
    .select('id, name, trigger_type, enabled').single();

  if (error) return { status: 'error', error: error.message };
  return { status: 'created', automation: data };
}

export async function handleAutomationList(supabase: any, args: { enabled_only?: boolean }) {
  let q = supabase.from('agent_automations').select('id, name, description, trigger_type, trigger_config, skill_name, enabled, run_count, last_triggered_at, next_run_at, last_error');
  if (args.enabled_only) q = q.eq('enabled', true);
  const { data } = await q.order('created_at', { ascending: false });
  return { automations: data || [], count: data?.length || 0 };
}

export async function handleAutomationUpdate(supabase: any, args: { automation_id?: string; automation_name?: string; updates: Record<string, any> }) {
  const safeFields = ['name', 'description', 'trigger_type', 'trigger_config', 'skill_name', 'skill_arguments', 'enabled'];
  const filtered: Record<string, any> = {};
  for (const [k, v] of Object.entries(args.updates)) {
    if (safeFields.includes(k)) filtered[k] = v;
  }
  if (Object.keys(filtered).length === 0) return { status: 'error', error: 'No valid fields to update' };
  filtered.updated_at = new Date().toISOString();

  let q = supabase.from('agent_automations').update(filtered);
  if (args.automation_id) q = q.eq('id', args.automation_id);
  else if (args.automation_name) q = q.eq('name', args.automation_name);
  else return { status: 'error', error: 'Provide automation_id or automation_name' };

  const { data, error } = await q.select('id, name, enabled').single();
  if (error) return { status: 'error', error: error.message };
  return { status: 'updated', automation: data };
}

export async function handleAutomationDelete(supabase: any, args: { automation_id?: string; automation_name?: string }) {
  let q = supabase.from('agent_automations').delete();
  if (args.automation_id) q = q.eq('id', args.automation_id);
  else if (args.automation_name) q = q.eq('name', args.automation_name);
  else return { status: 'error', error: 'Provide automation_id or automation_name' };

  const { data, error } = await q.select('id, name').single();
  if (error) return { status: 'error', error: error.message };
  return { status: 'deleted', automation: data };
}

// ─── Reflection ───────────────────────────────────────────────────────────────

/** How many automations / objectives a reflection lists by name (the rest are counted). */
export const REFLECT_LIST_LIMIT = 15;

export async function handleReflect(supabase: any, args: { focus?: string; full?: boolean }) {
  const since = new Date();
  since.setDate(since.getDate() - 7);

  const { data: recentActivity } = await supabase
    .from('agent_activity')
    .select('skill_name, status, duration_ms, error_message, created_at, code:output->>code')
    .gte('created_at', since.toISOString())
    .order('created_at', { ascending: false })
    .limit(100);

  const activities = recentActivity || [];
  // A miss, a refusal or a caller's mistake is not the skill failing
  // (NOT_A_SKILL_FAULT — the rule self-healing reads). Nordbrygg: a miscopied
  // task id answered NOT_FOUND, and every reflection wrote "comment_on_task
  // fails frequently" into memory for two months, which the next heartbeat
  // read back and re-sent.
  const skillStats: Record<string, { count: number; errors: number; avg_ms: number; last_error?: string }> = {};
  for (const a of activities) {
    const name = a.skill_name || 'unknown';
    if (!skillStats[name]) skillStats[name] = { count: 0, errors: 0, avg_ms: 0 };
    skillStats[name].count++;
    if (a.status === 'failed' && !(a.code && NOT_A_SKILL_FAULT.has(a.code))) {
      skillStats[name].errors++;
      skillStats[name].last_error = a.error_message ? String(a.error_message).slice(0, 200) : a.error_message;
    }
    if (a.duration_ms) {
      skillStats[name].avg_ms = Math.round(
        (skillStats[name].avg_ms * (skillStats[name].count - 1) + a.duration_ms) / skillStats[name].count
      );
    }
  }

  const { data: allSkills } = await supabase.from('agent_skills').select('name, category, handler, enabled').order('category');
  const { data: automations } = await supabase.from('agent_automations').select('name, trigger_type, skill_name, enabled, run_count');
  const { data: objectives } = await supabase.from('agent_objectives').select('goal, status, progress');

  const suggestions: string[] = [];
  for (const [name, s] of Object.entries(skillStats)) {
    if (s.errors > 2) suggestions.push(`Skill "${name}" has ${s.errors} failures — consider debugging.`);
  }
  const automatedSkills = new Set((automations || []).map((a: any) => a.skill_name));
  for (const [name, s] of Object.entries(skillStats)) {
    if (s.count >= 5 && !automatedSkills.has(name)) suggestions.push(`"${name}" used ${s.count} times — consider automating.`);
  }
  const usedSkills = new Set(Object.keys(skillStats));
  const unusedSkills = (allSkills || []).filter((s: any) => s.enabled && !usedSkills.has(s.name));
  if (unusedSkills.length > 3) suggestions.push(`${unusedSkills.length} skills never used. Consider disabling or promoting them.`);
  if (suggestions.length === 0) suggestions.push('System running well. No improvements suggested.');

  const learnings: string[] = [];
  for (const [name, s] of Object.entries(skillStats)) {
    if (s.errors > 2 && s.last_error) learnings.push(`Skill "${name}" fails frequently: ${lessonText(s.last_error)}`);
  }
  if (learnings.length > 0) {
    await supabase.from('agent_memory').upsert({
      key: `lesson:reflect_${new Date().toISOString().slice(0, 10)}`,
      value: { learnings, suggestions, generated_at: new Date().toISOString() },
      category: 'fact',
      created_by: 'flowpilot',
    }, { onConflict: 'key' });
  }

  // A reflection is read by the model at the end of a heartbeat, so it is
  // never folded: it answered every registered skill (~650 rows, ~80 000
  // characters, ~20 000 tokens) and every automation and objective whole —
  // a third of the run's budget, on the step that writes the summary
  // (prompt_sizes on www and nordbrygg, 2026-11-25). It answers counts, the
  // skills it judged, and the first REFLECT_LIST_LIMIT automations and
  // objectives in one line each; `full: true` is the way to the whole lists.
  type SkillRow = { enabled?: boolean };
  type AutomationRow = { name?: string; enabled?: boolean; skill_name?: string; run_count?: number };
  type ObjectiveRow = { goal?: string; status?: string };
  const enabledSkills = ((allSkills || []) as SkillRow[]).filter((s) => s.enabled);
  const compactAutomations = ((automations || []) as AutomationRow[]).map((a) => ({
    name: a.name, enabled: a.enabled, skill: a.skill_name, runs: a.run_count,
  }));
  const compactObjectives = ((objectives || []) as ObjectiveRow[]).map((o) => ({
    goal: String(o.goal ?? '').slice(0, 140), status: o.status,
  }));
  const lean = !args.full;
  return {
    period: '7 days',
    total_actions: activities.length,
    skill_usage: skillStats,
    registered_skills: allSkills?.length || 0,
    enabled_skills: enabledSkills.length,
    unused_enabled_skills: unusedSkills.length,
    active_automations: automations?.filter((a: any) => a.enabled).length || 0,
    total_automations: automations?.length || 0,
    active_objectives: objectives?.filter((o: any) => o.status === 'active').length || 0,
    automations: lean ? compactAutomations.slice(0, REFLECT_LIST_LIMIT) : automations || [],
    objectives: lean ? compactObjectives.slice(0, REFLECT_LIST_LIMIT) : objectives || [],
    ...(lean ? {} : { skills: allSkills || [] }),
    suggestions,
    auto_persisted_learnings: learnings.length,
    ...(lean && ((automations?.length || 0) > REFLECT_LIST_LIMIT || (objectives?.length || 0) > REFLECT_LIST_LIMIT || (allSkills?.length || 0) > 0)
      ? { note: `Counts and the first ${REFLECT_LIST_LIMIT} automations and objectives; the registered skills are counted, not listed. reflect({ full: true }) answers every list whole.` }
      : {}),
  };
}

// ─── Skill Chaining ───────────────────────────────────────────────────────────

export async function handleChainSkills(
  supabase: any, supabaseUrl: string, serviceKey: string,
  args: { steps: Array<{ skill_name: string; args?: Record<string, any> }>; stop_on_error?: boolean },
  via?: SkillRunVia,
) {
  const { steps = [], stop_on_error = true } = args;
  if (!steps.length) return { status: 'error', error: 'No steps provided' };
  if (steps.length > 6) return { status: 'error', error: 'Max 6 steps per chain' };

  const trace: any[] = [];
  let previousResult: any = null;

  for (const step of steps) {
    const resolvedArgs: Record<string, any> = { ...(step.args || {}) };
    if (previousResult) {
      resolvedArgs._previous_result = previousResult;
      for (const [k, v] of Object.entries(resolvedArgs)) {
        if (typeof v === 'string' && v.includes('{{prev.')) {
          resolvedArgs[k] = v.replace(/\{\{prev\.(\w+)\}\}/g, (_m, field) => {
            const val = previousResult?.[field] ?? previousResult?.result?.[field];
            return val !== undefined ? String(val) : '';
          });
        }
      }
    }

    // The quota stops the chain where it stands: later steps build on this one.
    const refusal = await cadenceGate(supabase, step.skill_name, via);
    if (refusal) {
      trace.push({ skill: step.skill_name, status: 'refused', result: refusal });
      break;
    }

    let result: any;
    try {
      const resp = await fetch(`${supabaseUrl}/functions/v1/agent-execute`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${serviceKey}`, 'apikey': serviceKey },
        body: JSON.stringify({ skill_name: step.skill_name, arguments: resolvedArgs, agent_type: 'flowpilot' }),
      });
      result = await resp.json();
    } catch (err: any) {
      result = { error: err.message };
    }

    const success = !result.error && result.status !== 'failed';
    trace.push({ skill: step.skill_name, status: success ? 'done' : 'failed', result });
    previousResult = result?.result || result;

    if (!success && stop_on_error) break;
  }

  const allSuccess = trace.every(t => t.status === 'done');
  return {
    status: allSuccess ? 'chain_completed' : 'chain_partial',
    steps_executed: trace.length,
    steps_total: steps.length,
    trace,
    final_result: previousResult,
  };
}

// ─── Outcome Evaluation ───────────────────────────────────────────────────────

/**
 * Does a SUCCESSFUL run's output carry an unmistakable failure? (the hard gate)
 *
 * It used to search the whole serialized output for '401' / '403' / '429' as
 * substrings. Every UUID is hex, so any output with ids in it could "contain
 * 403": on optic project_portfolio_brief (a list of task ids) was scored
 * negative on every run from 2026-10-13, and three in a row tripped the
 * consecutive-failure escalation, which sets enabled = false. FlowPilot
 * switched off Peter's portfolio sensor (and sync_skills_from_code) every
 * night until an admin page load switched them back on — and in between, the
 * gateway does not expose a disabled skill to Hermes either.
 *
 * Now the gate reads only the fields that SAY how a run went, two levels deep:
 * a status/code field must BE 401/403/429 or a failure word; an error/message/
 * reason text must carry a failure word or an HTTP-status phrase ("HTTP 403",
 * "429 Too Many Requests") — never a bare number ("Imported 401 contacts").
 */
const STATUS_FIELDS = /^(status|status_code|statusCode|code|http_status)$/;
const TEXT_FIELDS = /^(error|errors|message|reason)$/;
const FAILURE_WORDS = /\b(auth_failed|quota_hit|rate_limited|budget_exceeded|circuit_broken|timeout|timed out|unauthorized|forbidden|too many requests)\b/i;
const FAILURE_STATUS = /^(401|403|429)$/;
const HTTP_STATUS_IN_TEXT = /\b(?:HTTP|status|code)\s*:?\s*(401|403|429)\b|\b(401|403|429)\s+(?:Unauthorized|Forbidden|Too Many Requests)\b/i;

export function isHardGateFailure(output: unknown): boolean {
  let hit = false;
  const visit = (v: unknown, depth: number) => {
    if (hit || !v || typeof v !== 'object' || Array.isArray(v) || depth > 2) return;
    for (const [k, val] of Object.entries(v as Record<string, unknown>)) {
      if (STATUS_FIELDS.test(k) && (typeof val === 'string' || typeof val === 'number')) {
        const t = String(val).trim();
        if (FAILURE_STATUS.test(t) || FAILURE_WORDS.test(t)) { hit = true; return; }
      } else if (TEXT_FIELDS.test(k) && typeof val === 'string') {
        if (FAILURE_WORDS.test(val) || HTTP_STATUS_IN_TEXT.test(val)) { hit = true; return; }
      } else if (val && typeof val === 'object') {
        // an error OBJECT ({ error: { code: 401 } }) is read field by field

        visit(val, depth + 1);
      }
    }
  };
  visit(output, 0);
  return hit;
}

export async function handleEvaluateOutcomes(supabase: any, args: {
  limit?: number;
  skill_filter?: string;
  include_too_early?: boolean;
}) {
  const limit = args.limit || 5;
  const since = new Date();
  since.setDate(since.getDate() - 14);

  // Only FlowPilot's OWN actions: the outcome loop is how the operator learns
  // from what IT did. Cron housekeeping and other agents' calls are not its
  // decisions, and they never run out — liteit (2026-10-17) carried 261
  // unscored cron rows, so every heartbeat scored fifteen quote reminders and
  // billing runs with the model, spent its token budget on them and stopped
  // before the week's blog post. Their failures surface in Observability.
  let query = supabase
    .from('agent_activity')
    .select('id, skill_name, input, output, status, created_at, duration_ms, outcome_status')
    .gte('created_at', since.toISOString())
    .eq('agent', 'flowpilot')
    .eq('status', 'success')
    // A DECISION of the loop carries its run's trace (reason.ts stamps every
    // tool call). The rows that do not are housekeeping written under the
    // flowpilot name: instance-health's check, the heartbeat's integrity gate,
    // automation runs. liteit (2026-11-08…18) carried 105 unscored
    // instance_health_check rows; the heartbeat opened with evaluate_outcomes,
    // scored seven of them, and stopped at its token budget before the
    // week's blog post, day after day.
    .not('input->>trace_id', 'is', null)
    .order('created_at', { ascending: false })
    .limit(limit * 4);

  if (args.skill_filter) query = query.eq('skill_name', args.skill_filter);

  const { data: activities } = await query;
  if (!activities?.length) return { status: 'no_activities', count: 0 };

  let filteredActivities = activities.filter((a: any) =>
    a.outcome_status === null || (args.include_too_early && a.outcome_status === 'too_early')
  );

  if (!filteredActivities.length) return { status: 'all_evaluated', count: 0, message: 'All recent activities have been evaluated.' };

  // ─── Hard Gates: Auto-score obvious failures immediately ───────────────
  const autoScoredIds: string[] = [];

  for (const a of filteredActivities) {
    const isHardFailure = isHardGateFailure(a.output);
    if (isHardFailure) {
      await supabase.from('agent_activity').update({
        outcome_status: 'negative',
        outcome_data: { auto_gate: true, reason: 'Hard gate: output contains failure indicator' },
        outcome_evaluated_at: new Date().toISOString(),
      }).eq('id', a.id);
      autoScoredIds.push(a.id);
    }
  }

  // Remove auto-scored from manual eval list
  filteredActivities = filteredActivities.filter((a: any) => !autoScoredIds.includes(a.id));

  // ─── Reads are scored without the model ─────────────────────────────────
  // A read changes nothing whose outcome could be judged; the run that used
  // it is judged on its heartbeat row. Each one handed to the model cost a
  // record_outcome call (a full context resend), so they leave the queue as
  // 'neutral' here and the model sees only what it changed.
  type Unscored = { id: string; skill_name: string; input?: Record<string, unknown> | null };
  const readIds = (filteredActivities as Unscored[])
    .filter((a) => a.skill_name !== 'heartbeat' && isReadCall(a.skill_name, a.input || {}))
    .map((a) => a.id);
  if (readIds.length) {
    await supabase.from('agent_activity').update({
      outcome_status: 'neutral',
      outcome_data: { auto_gate: true, reason: 'A read changes nothing to judge' },
      outcome_evaluated_at: new Date().toISOString(),
    }).in('id', readIds);
    filteredActivities = (filteredActivities as Unscored[]).filter((a) => !readIds.includes(a.id));
  }
  filteredActivities = filteredActivities.slice(0, limit);
  if (!filteredActivities.length && !autoScoredIds.length) {
    return { status: 'all_evaluated', count: 0, reads_scored: readIds.length, message: 'Nothing to judge: the unscored actions were reads, scored neutral without you.' };
  }

  // ─── Consecutive Failure Escalation: auto-pause systemically broken skills ──
  const CONSECUTIVE_FAIL_THRESHOLD = 3;
  // FlowPilot's own rows only, like the evaluation above: it pauses a skill on
  // what IT saw fail, not on another agent's or a cron job's history.
  const { data: recentFailures } = await supabase
    .from('agent_activity')
    .select('skill_name, outcome_status, created_at')
    .eq('agent', 'flowpilot')
    .eq('outcome_status', 'negative')
    .order('created_at', { ascending: false })
    .limit(50);

  const escalatedSkills: string[] = [];
  if (recentFailures?.length) {
    // Group by skill and check for consecutive failures
    const skillStreaks: Record<string, number> = {};
    for (const f of recentFailures) {
      if (!f.skill_name) continue;
      skillStreaks[f.skill_name] = (skillStreaks[f.skill_name] || 0) + 1;
    }
    
    for (const [skillName, count] of Object.entries(skillStreaks)) {
      if (count >= CONSECUTIVE_FAIL_THRESHOLD) {
        // Check if it's truly consecutive (no successes in between)
        const { data: recentForSkill } = await supabase
          .from('agent_activity')
          .select('outcome_status')
          .eq('skill_name', skillName)
          .eq('agent', 'flowpilot')
          .not('outcome_status', 'is', null)
          .order('created_at', { ascending: false })
          .limit(CONSECUTIVE_FAIL_THRESHOLD);
        
        const allNegative = recentForSkill?.every((a: any) => a.outcome_status === 'negative');
        if (allNegative) {
          // Flag, never disable (2026-11-05). This disable never took for an
          // exposed skill (enabled:false alone is refused by the MCP
          // invariant), and it should not start now: a NEGATIVE OUTCOME is a
          // verdict on what an action achieved — the hard gates here are
          // 401/403/429/quota/timeout, i.e. credentials and providers — not
          // evidence that the skill's code is broken. Taking the skill away
          // from FlowPilot and every MCP agent fixes none of those. A broken
          // handler is runSelfHealing's to quarantine (status 'failed' with a
          // skill-fault code); this one tells the operator.
          escalatedSkills.push(skillName);
          console.log(`[evaluate_outcomes] Escalated skill '${skillName}' after ${CONSECUTIVE_FAIL_THRESHOLD} consecutive negative outcomes`);

          const { error: logErr } = await supabase.from('agent_activity').insert({
            agent: 'flowpilot',
            skill_name: 'system_outcome_escalation',
            input: { skill: skillName, reason: 'consecutive_negative_outcomes', threshold: CONSECUTIVE_FAIL_THRESHOLD },
            output: { flagged: true, disabled: false },
            status: 'success',
          });
          if (logErr) console.warn('[evaluate_outcomes] escalation not journaled:', logErr.message);
        }
      }
    }
  }

  if (!filteredActivities.length && autoScoredIds.length > 0) {
    return {
      status: 'auto_evaluated', count: autoScoredIds.length,
      escalated_skills: escalatedSkills.length > 0 ? escalatedSkills : undefined,
      message: `${autoScoredIds.length} activities auto-scored as negative via hard gates.${escalatedSkills.length > 0 ? ` Skills with ${CONSECUTIVE_FAIL_THRESHOLD}+ negative outcomes in a row (still enabled — find the cause: credentials, quota, input): ${escalatedSkills.join(', ')}` : ''}`,
    };
  }

  const now = new Date();
  const EVAL_WINDOW_HOURS = 24; // Frostie recommendation: 72h → 24h
  const enrichedActivities = filteredActivities.map((a: any) => {
    const createdAt = new Date(a.created_at);
    const hoursAgo = Math.round((now.getTime() - createdAt.getTime()) / 3600_000);
    return {
      id: a.id,
      skill_name: a.skill_name,
      input_summary: JSON.stringify(a.input || {}).slice(0, 200),
      output_summary: JSON.stringify(a.output || {}).slice(0, 300),
      created_at: a.created_at,
      hours_ago: hoursAgo,
      too_early: hoursAgo < EVAL_WINDOW_HOURS,
      duration_ms: a.duration_ms,
      current_outcome: a.outcome_status,
    };
  });

  const since7d = new Date();
  since7d.setDate(since7d.getDate() - 7);

  const [viewsResult, leadsResult, subscriberResult, dealsResult, bookingsResult, ordersResult, feedbackResult] = await Promise.all([
    supabase.from('page_views').select('page_slug', { count: 'exact', head: false })
      .gte('created_at', since7d.toISOString()).limit(500),
    supabase.from('leads').select('id, source, score, created_at')
      .gte('created_at', since7d.toISOString()).order('created_at', { ascending: false }).limit(50),
    supabase.from('newsletter_subscribers').select('id', { count: 'exact', head: true })
      .gte('created_at', since7d.toISOString()),
    supabase.from('deals').select('stage, value_cents, created_at')
      .gte('created_at', since7d.toISOString()).limit(50),
    supabase.from('bookings').select('id, status, created_at')
      .gte('created_at', since7d.toISOString()).limit(50),
    supabase.from('order_items').select('id, price_cents, created_at')
      .gte('created_at', since7d.toISOString()).limit(50),
    supabase.from('chat_feedback').select('rating, created_at')
      .gte('created_at', since7d.toISOString()).limit(50),
  ]);

  const pageViewCounts: Record<string, number> = {};
  for (const pv of (viewsResult.data || [])) {
    pageViewCounts[pv.page_slug] = (pageViewCounts[pv.page_slug] || 0) + 1;
  }

  const feedbackSummary: Record<string, number> = {};
  for (const f of (feedbackResult.data || [])) {
    feedbackSummary[f.rating] = (feedbackSummary[f.rating] || 0) + 1;
  }

  const correlationContext = {
    total_page_views_7d: viewsResult.data?.length || 0,
    top_pages: Object.entries(pageViewCounts).sort((a, b) => b[1] - a[1]).slice(0, 5),
    new_leads_7d: leadsResult.data?.length || 0,
    new_subscribers_7d: subscriberResult.count || 0,
    lead_sources: [...new Set((leadsResult.data || []).map((l: any) => l.source))],
    new_deals_7d: dealsResult.data?.length || 0,
    deal_value_7d: (dealsResult.data || []).reduce((s: number, d: any) => s + (d.value_cents || 0), 0),
    bookings_7d: bookingsResult.data?.length || 0,
    orders_7d: ordersResult.data?.length || 0,
    order_revenue_7d: (ordersResult.data || []).reduce((s: number, o: any) => s + (o.price_cents || 0), 0),
    chat_feedback_7d: feedbackSummary,
  };

  const { data: historicalOutcomes } = await supabase
    .from('agent_activity')
    .select('skill_name, outcome_status')
    .not('outcome_status', 'is', null)
    .neq('outcome_status', 'too_early')
    .order('created_at', { ascending: false })
    .limit(200);

  const scorecard: Record<string, { total: number; success: number; partial: number; neutral: number; negative: number; rate: number }> = {};
  for (const o of (historicalOutcomes || [])) {
    if (!o.skill_name) continue;
    if (!scorecard[o.skill_name]) scorecard[o.skill_name] = { total: 0, success: 0, partial: 0, neutral: 0, negative: 0, rate: 0 };
    const s = scorecard[o.skill_name];
    s.total++;
    if (o.outcome_status === 'success') s.success++;
    else if (o.outcome_status === 'partial') s.partial++;
    else if (o.outcome_status === 'neutral') s.neutral++;
    else if (o.outcome_status === 'negative') s.negative++;
  }
  for (const s of Object.values(scorecard)) {
    s.rate = s.total > 0 ? Math.round(((s.success + s.partial * 0.5) / s.total) * 100) : 0;
  }

  // ─── Scorecard Hard Gates: Flag underperforming skills ─────────────────
  const underperformingSkills: string[] = [];
  for (const [skillName, stats] of Object.entries(scorecard)) {
    if (stats.total >= 5 && stats.negative / stats.total > 0.6) {
      underperformingSkills.push(skillName);
    }
  }

  const { data: learnings } = await supabase
    .from('agent_memory')
    .select('key, value, created_at')
    .like('key', 'outcome_learning:%')
    .order('created_at', { ascending: false })
    .limit(10);

  // What the model is asked to judge is these activities (2026-11-25). The
  // answer carried the scorecard of every skill scored lately (23–32 on the
  // fleet) and ten learnings with the model's own outcome_data inside — about
  // 12 600 characters at the heartbeat's first step, resent on every step
  // until folded. The scorecard and the learnings now speak of the skills
  // being judged, plus any skill flagged as underperforming; a learning is
  // its lesson, not the data it was written from.
  const judged = new Set(enrichedActivities.map((a: { skill_name: string }) => a.skill_name));
  const relevantScorecard = Object.fromEntries(
    Object.entries(scorecard).filter(([name]) => judged.has(name) || underperformingSkills.includes(name)),
  );
  type LearningRow = { created_at?: string; value?: { skill?: string; outcome?: string; lesson?: string } | null };
  const recentLearnings = ((learnings || []) as LearningRow[])
    .filter((l) => typeof l.value?.skill === 'string' && judged.has(l.value.skill))
    .slice(0, 5)
    .map((l) => ({
      skill: l.value?.skill,
      outcome: l.value?.outcome,
      lesson: l.value?.lesson,
      date: l.created_at?.slice(0, 10),
    }));

  return {
    status: 'pending_evaluation',
    count: enrichedActivities.length,
    auto_scored: autoScoredIds.length > 0 ? autoScoredIds.length : undefined,
    escalated_skills: escalatedSkills.length > 0 ? escalatedSkills : undefined,
    activities: enrichedActivities,
    correlation_data: correlationContext,
    skill_scorecard: relevantScorecard,
    underperforming_skills: underperformingSkills.length > 0 ? underperformingSkills : undefined,
    recent_learnings: recentLearnings.length ? recentLearnings : undefined,
    eval_window_hours: EVAL_WINDOW_HOURS,
    instructions: `For each activity, assess impact using correlation_data. Activities marked too_early (<${EVAL_WINDOW_HOURS}h) should use 'too_early' status unless hard evidence exists. Check skill_scorecard for patterns. ${escalatedSkills.length > 0 ? `🛑 ESCALATED SKILLS (${CONSECUTIVE_FAIL_THRESHOLD}+ negative outcomes in a row, still enabled — find the cause before using them again): ${escalatedSkills.join(', ')}. ` : ''}${underperformingSkills.length > 0 ? `⚠️ UNDERPERFORMING SKILLS (>60% negative, consider disabling): ${underperformingSkills.join(', ')}. ` : ''}Review recent_learnings to avoid repeating mistakes. Call record_outcome for each activity.`,
  };
}

export async function handleRecordOutcome(supabase: any, args: {
  activity_id: string;
  outcome_status: string;
  outcome_data?: Record<string, any>;
}) {
  const validStatuses = ['success', 'partial', 'neutral', 'negative', 'too_early'];
  if (!validStatuses.includes(args.outcome_status)) {
    return { status: 'error', error: `Invalid outcome_status. Must be one of: ${validStatuses.join(', ')}` };
  }

  const { data, error } = await supabase
    .from('agent_activity')
    .update({
      outcome_status: args.outcome_status,
      outcome_data: args.outcome_data || {},
      outcome_evaluated_at: new Date().toISOString(),
    })
    .eq('id', args.activity_id)
    .select('id, skill_name, outcome_status')
    .single();

  if (error) return { status: 'error', error: error.message };

  if (args.outcome_status === 'negative' || args.outcome_status === 'neutral') {
    const skillName = data?.skill_name || 'unknown';
    await supabase.from('agent_memory').upsert({
      key: `outcome_learning:${skillName}:${new Date().toISOString().slice(0, 10)}`,
      value: {
        skill: skillName,
        outcome: args.outcome_status,
        data: args.outcome_data,
        lesson: `${skillName} produced ${args.outcome_status} result. Review strategy.`,
      },
      category: 'context',
      created_by: 'flowpilot',
    }, { onConflict: 'key' });
  }

  if (args.outcome_status === 'success' && args.outcome_data) {
    const skillName = data?.skill_name || 'unknown';
    await supabase.from('agent_memory').upsert({
      key: `outcome_success:${skillName}:${new Date().toISOString().slice(0, 10)}`,
      value: {
        skill: skillName,
        outcome: 'success',
        data: args.outcome_data,
        lesson: `${skillName} produced successful result. Replicate this approach.`,
      },
      category: 'context',
      created_by: 'flowpilot',
    }, { onConflict: 'key' });
  }

  return { status: 'recorded', activity: data };
}
