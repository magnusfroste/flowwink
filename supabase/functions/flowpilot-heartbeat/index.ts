import { loadEnabledModules } from '../_shared/modules.ts';
import { todayLine } from '../_shared/locale/today-line.ts';
import { loadHomeCached } from '../_shared/locale/load-home.ts';
import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { getServiceClient } from '../_shared/supabase-clients.ts';
import { requireServiceOrRole } from '../_shared/edge-auth.ts';
import { handler as rescheduleAutonomyCron } from '../_shared/handlers/update-autonomy-cron.ts';
import { readAllRows } from '../_shared/read-all-rows.ts';
import { enrichCronHealth, formatCronHealthSummary, loadInstanceBornAt, type CronHealthReport } from '../_shared/cron/health.ts';
import {
  resolveAiConfig,
  loadWorkspaceFiles,
  buildWorkspacePrompt,
  loadMemories,
  loadObjectives,
  buildSystemPrompt,
  loadSkillTools,
  getBuiltInTools,
  runSelfHealing,
  loadCMSSchema,
  loadHeartbeatState,
  saveHeartbeatState,
  detectSiteMaturity,
  loadCrossModuleInsights,
  loadHeartbeatProtocol,
  reason,
  parseReplyDirectives,
  completeBootstrap,
} from "../_shared/agent-reason.ts";
import { executeSkillRequest } from "../_shared/execute/core.ts";
import { tryAcquireLock, releaseLock } from "../_shared/concurrency.ts";
import { generateTraceId } from "../_shared/trace.ts";
import { loadContentMemoryBlock } from "../_shared/domains/content-memory.ts";
import { loadBusinessIdentityBlock, identityDepthForObjectives } from "../_shared/domains/business-identity-block.ts";
import { partitionByCadence } from "../_shared/pilot/cadence.ts";
import { ensureFlowPilotSoul } from "../_shared/pilot/ensure-soul.ts";
import type { TokenUsage } from "../_shared/types.ts";
import { isDueLocalHour } from '../_shared/locale/local-hour-gate.ts';

/**
 * FlowPilot Heartbeat — Autonomous Loop
 * 
 * Thin orchestration wrapper that:
 *   1. Gathers heartbeat-specific context (activity, stats, automations)
 *   2. Builds the system prompt via the prompt compiler
 *   3. Delegates to the shared reason() loop (no duplicated tool loop)
 *   4. Logs results and saves heartbeat state
 */

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version",
};

const MAX_ITERATIONS = 12;
const MAX_WALL_CLOCK_MS = 120_000; // 2 minutes — hard stop to prevent runaway (OpenClaw #3181)
// Room after the loop for the run's own bookkeeping (state, outcome, trace).
const LOOP_DEADLINE_MARGIN_MS = 10_000;

// ─── Context loaders (heartbeat-specific) ─────────────────────────────────────

async function loadRecentActivity(supabase: any): Promise<string> {
  const since = new Date();
  since.setDate(since.getDate() - 1);
  const { data } = await supabase
    .from("agent_activity")
    .select("skill_name, status, error_message, created_at")
    .gte("created_at", since.toISOString())
    .order("created_at", { ascending: false })
    .limit(20);
  if (!data?.length) return "\nNo activity in the last 24 hours.";
  return (
    "\n\nRecent activity (24h):\n" +
    data
      .map((a: any) => `- ${a.skill_name || "unknown"}: ${a.status}${a.error_message ? ` (${a.error_message})` : ""}`)
      .join("\n")
  );
}

async function loadSiteStats(supabase: any): Promise<string> {
  const weekAgo = new Date();
  weekAgo.setDate(weekAgo.getDate() - 7);

  const [views, leads, posts, subscribers] = await Promise.all([
    supabase.from("page_views").select("id", { count: "exact", head: true }).gte("created_at", weekAgo.toISOString()),
    supabase.from("leads").select("id", { count: "exact", head: true }).gte("created_at", weekAgo.toISOString()),
    supabase.from("blog_posts").select("id", { count: "exact", head: true }).eq("status", "published").gte("published_at", weekAgo.toISOString()),
    supabase.from("newsletter_subscribers").select("id", { count: "exact", head: true }).eq("status", "confirmed"),
  ]);

  // Recent output titles — the operator must SEE what it already produced, or a
  // recurring content objective degenerates into the same artifact re-worded
  // daily (observed in fast-sim: 6 near-identical blog titles in 6 days; then
  // for real on flowwink.com, 16 in six weeks). Shared with the ai-task content
  // path, which is where the real duplicates came from — see
  // _shared/domains/content-memory.ts.
  const contentMemory = await loadContentMemoryBlock(supabase, { limit: 10 });

  return `\n\nSite stats (7 days):
- Page views: ${views.count ?? 0}
- New leads: ${leads.count ?? 0}
- Blog posts published: ${posts.count ?? 0}
- Total confirmed subscribers: ${subscribers.count ?? 0}${contentMemory}`;
}

async function loadLinkedAutomations(supabase: any): Promise<string> {
  const { data } = await supabase
    .from('agent_automations')
    .select('id, name, skill_name, trigger_type, trigger_config, skill_arguments, enabled, last_triggered_at, next_run_at, run_count, last_error')
    .eq('enabled', true)
    .order('created_at', { ascending: false });
  if (!data?.length) return '\nNo enabled automations.';

  const now = new Date();
  let out = '\n\nEnabled automations:';
  for (const a of data) {
    const due = a.next_run_at && new Date(a.next_run_at) <= now ? ' ⏰ DUE' : '';
    out += `\n-${due} [${a.id.slice(0, 8)}] "${a.name}" → skill: ${a.skill_name} | runs: ${a.run_count} | last_error: ${a.last_error || 'none'}`;
  }
  return out;
}

// ─── Approval follow-through pre-pass ─────────────────────────────────────────
// Hermes pattern: resumption is FIRST-CLASS. Before the operator reasons about
// new work, it completes what a human already approved — and the result is fed
// into this cycle's context so the operator SEES its decisions land. The 5-min
// cron does the low-latency sweep; this pre-pass makes the loop self-contained
// (an instance with only the heartbeat cron still follows through). Idempotent
// and bounded — the sweep never retries failures, so double-invocation is safe.
async function runFollowThroughPrePass(supabaseUrl: string, serviceKey: string, traceId: string): Promise<string> {
  try {
    const ctrl = new AbortController();
    const to = setTimeout(() => ctrl.abort(), 25_000); // never let the pre-pass eat the heartbeat
    const resp = await fetch(`${supabaseUrl}/functions/v1/flowpilot-lifecycle?task=followthrough`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${serviceKey}` },
      body: JSON.stringify({ limit: 10, source: 'heartbeat_prepass', trace_id: traceId }),
      signal: ctrl.signal,
    });
    clearTimeout(to);
    const out = await resp.json().catch(() => ({}));
    if (!resp.ok || out?.skipped) return '';
    const { candidates = 0, resumed = 0, failed = 0, results = [] } = out;
    if (!candidates) return '';
    const lines = (results as any[]).slice(0, 10).map((r) =>
      `- ${r.skill}: ${r.resumed ? 'completed ✓' : `failed (${String(r.error || '').slice(0, 80)})`}`);
    console.log(`[heartbeat] trace=${traceId} Follow-through pre-pass: ${resumed}/${candidates} completed, ${failed} failed`);
    return `\n\nAPPROVED-ACTION FOLLOW-THROUGH (just executed, this cycle):\n${lines.join('\n')}\nThese human-approved actions are now DONE (or failed as noted) — evaluate their outcomes, do not re-propose them.`;
  } catch (e) {
    console.warn(`[heartbeat] trace=${traceId} Follow-through pre-pass failed (non-fatal):`, e);
    return '';
  }
}

// Resumption Phase 2: reconcile interrupted runs and pick up paused ones,
// returning a resume directive to inject into this cycle's context. Same safe
// pre-pass shape as follow-through — additive, bounded, never fatal.
async function runResumePrePass(supabaseUrl: string, serviceKey: string, traceId: string): Promise<string> {
  try {
    const ctrl = new AbortController();
    const to = setTimeout(() => ctrl.abort(), 15_000);
    const resp = await fetch(`${supabaseUrl}/functions/v1/flowpilot-lifecycle?task=resume`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${serviceKey}` },
      body: JSON.stringify({ source: 'heartbeat_prepass', trace_id: traceId }),
      signal: ctrl.signal,
    });
    clearTimeout(to);
    const out = await resp.json().catch(() => ({}));
    if (!resp.ok || out?.skipped || !out?.context) return '';
    console.log(`[heartbeat] trace=${traceId} Resume pre-pass: reconciled ${out.reconciled ?? 0}, resuming ${out.resuming ?? 0}`);
    return `\n\n${out.context}`;
  } catch (e) {
    console.warn(`[heartbeat] trace=${traceId} Resume pre-pass failed (non-fatal):`, e);
    return '';
  }
}

// ─── Integrity gate ───────────────────────────────────────────────────────────

async function runIntegrityGate(supabase: any): Promise<string> {
  try {
    // Paginated. Two things downstream depend on this being the WHOLE enabled
    // register: the counts it publishes, and `skillNames`, which decides which
    // automations are called broken. PostgREST caps an unbounded select at
    // 1000 rows in silence (agent_skills: 540 on optic, 2026-08-23, growing
    // with every module) — so past the cap the gate would invent "N automations
    // reference missing skills" for automations pointing at skills it simply
    // never read, and write a `failed` activity row on the strength of it. The
    // whole population IS the question here, so pagination is the remedy.
    const skillsRead = await readAllRows(supabase, 'agent_skills', {
      columns: 'name, instructions, tool_definition, description',
      orderBy: 'name',
      filter: (q) => q.eq('enabled', true),
    });

    const skills = skillsRead.rows;
    const integrityIssues: string[] = [];
    const registerComplete = !skillsRead.truncated && !skillsRead.error;
    if (!registerComplete) {
      console.warn(
        `[heartbeat] Skill register read incomplete (${skillsRead.error ?? 'page ceiling reached'}) — ` +
        'skipping the automation cross-check rather than accusing skills that were never read.',
      );
    }

    const noInstr = skills.filter((s: any) => !s.instructions || s.instructions.trim() === '');
    if (noInstr.length > 0) integrityIssues.push(`${noInstr.length} skills missing instructions`);

    const badTd = skills.filter((s: any) => {
      const td = typeof s.tool_definition === 'string' ? JSON.parse(s.tool_definition) : s.tool_definition;
      return !td?.function?.name;
    });
    if (badTd.length > 0) integrityIssues.push(`${badTd.length} skills with invalid tool definitions`);

    const { data: memKeys } = await supabase
      .from('agent_memory')
      .select('key')
      .in('key', ['soul', 'identity', 'agents']);
    const missing = ['soul', 'identity', 'agents'].filter(k => !(memKeys || []).some((m: any) => m.key === k));
    if (missing.length > 0) integrityIssues.push(`Missing memory keys: ${missing.join(', ')}`);

    // Only cross-check automations against a register we know we read whole —
    // "missing skill" is a claim about absence, and absence from a short read
    // is not absence.
    if (registerComplete) {
      const { data: autos } = await supabase
        .from('agent_automations')
        .select('name, skill_name')
        .eq('enabled', true);
      const skillNames = new Set(skills.map((s: any) => s.name));
      const broken = (autos || []).filter((a: any) => a.skill_name && !skillNames.has(a.skill_name));
      if (broken.length > 0) integrityIssues.push(`${broken.length} automations reference missing skills`);
    }

    if (integrityIssues.length > 0) {
      await supabase.from('agent_activity').insert({
        agent: 'flowpilot',
        skill_name: 'system_integrity_check',
        input: { source: 'heartbeat_gate' },
        output: { issues: integrityIssues, issue_count: integrityIssues.length },
        status: integrityIssues.length > 2 ? 'failed' : 'success',
      });
      console.log(`[heartbeat] Integrity gate: ${integrityIssues.length} issues found`);
      return `\n\n⚠️ SYSTEM INTEGRITY ISSUES DETECTED:\n${integrityIssues.map(i => `- ${i}`).join('\n')}\nConsider creating an objective to fix these if none exists.`;
    }
    console.log('[heartbeat] Integrity gate: all checks passed ✓');
    return '';
  } catch (intErr) {
    console.warn('[heartbeat] Integrity gate failed (non-fatal):', intErr);
    return '';
  }
}

// Scheduled-job health gate (hardening #1, layer 3). Deterministically detects
// unhealthy pg_cron jobs via the SHARED cron-health brain — which judges them
// on pg_cron's OWN evidence (job_run_details: failed runs, never ran,
// foreign_host), never on the agent-automation cron parser. Silent when
// healthy.
//
// CHANNEL RULE (River incident, Magnus 2026-08-28): ops findings are ROUTED to
// the Daily Briefing (which carries the same evidence-backed section) and to
// /admin/system → Observability. They must NEVER be posted to River — River is
// the team's social feed, reserved for positive/informative posts. This gate
// therefore injects context for root-cause work only, and explicitly forbids
// broadcasting it.
async function runCronHealthGate(supabase: any): Promise<string> {
  try {
    const { data, error } = await supabase.rpc('cron_health_report');
    if (error || !data) return '';
    const enriched = enrichCronHealth(data as CronHealthReport, new Date(), { bornAt: await loadInstanceBornAt(supabase), moduleOn: await loadEnabledModules(supabase) });
    const summary = formatCronHealthSummary(enriched);
    if (!summary) return '';

    return `\n\nSCHEDULED-JOB HEALTH (deterministic check — ${enriched.flags.jobs_red} unhealthy job(s)${enriched.pulse.starving ? ', database pulse starving' : ''}, evidence from cron.job_run_details):\n${summary}\nROUTING: this is OPS telemetry. It is already surfaced in /admin/system → Observability, and the daily feedback_ping files what is the platform's fault upstream. Do NOT post it to River (post_to_river) — River is for positive/informative team posts only. If a root-cause fix is within your skills, work it as an objective. If the platform itself is at fault (a job pointing at another instance, a platform function failing on every run), report it once with submit_feedback (board bug) so it is fixed upstream; otherwise leave it for the admin surfaces.`;
  } catch (chErr) {
    console.warn('[heartbeat] Cron-health gate failed (non-fatal):', chErr);
    return '';
  }
}

// ─── Main handler ─────────────────────────────────────────────────────────────

/**
 * 'narrative' when an objective this run may still deliver writes for the
 * public, else 'core' (identityDepthForObjectives). An objective whose cadence
 * is already met this period cannot write, so it does not widen the block.
 * Any failure reads wide: a thinner identity on a writing run is the worse error.
 */
async function identityDepthForRun(supabase: unknown): Promise<'core' | 'narrative'> {
  try {
    const db = supabase as { from(t: string): { select(c: string): { eq(c: string, v: string): PromiseLike<{ data: Array<{ goal?: unknown; constraints?: unknown }> | null; error: unknown }> } } };
    const { data, error } = await db.from('agent_objectives').select('goal, constraints').eq('status', 'active');
    if (error) return 'narrative';
    const { actionable } = await partitionByCadence(supabase, data || []);
    return identityDepthForObjectives(actionable);
  } catch {
    return 'narrative';
  }
}

serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

      const supabase = getServiceClient();

  const startTime = Date.now();
  const traceId = generateTraceId('hb');

  // Scheduled ticks carry the wanted LOCAL hours; run only when the business's
  // clock shows one (see _shared/locale/local-hour-gate.ts). A manual call has
  // no local_hours and always runs.
  const schedule = await req.clone().json().catch(() => null) as { local_hours?: number[] } | null;

  // ─── AUTH GATE ───────────────────────────────────────────────────────────
  // The heartbeat runs FlowPilot with the service-role client: a run costs AI
  // tokens and takes real actions. It is deployed --no-verify-jwt (cron and
  // internal callers carry no user JWT), so the caller is authenticated here:
  // the service role, or an admin. Until 2026-10-30 anyone on the internet
  // could start a run. The cron jobs used to carry the publishable key; a
  // refused SCHEDULED tick (it carries local_hours) re-registers the jobs with
  // the service key, so the next tick runs — one missed tick, never a dead
  // operator.
  const auth = await requireServiceOrRole(req, supabase);
  if (!auth.authorized) {
    let healed: string | null = null;
    if (Array.isArray(schedule?.local_hours)) {
      try {
        const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '';
        const res = await rescheduleAutonomyCron(new Request(req.url, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${serviceKey}` },
          body: '{}',
        }));
        healed = res.ok ? 'cron jobs re-registered with the service key; the next scheduled tick runs' : `re-register failed: HTTP ${res.status}`;
      } catch (e) {
        healed = `re-register failed: ${e instanceof Error ? e.message : String(e)}`;
      }
      console.warn(`[heartbeat] trace=${traceId} scheduled tick refused (stale credential) — ${healed}`);
    }
    return new Response(JSON.stringify({
      error: 'Unauthorized',
      hint: 'flowpilot-heartbeat accepts the service role or an admin session. A cron job registered with the publishable key is re-registered on its next tick; to do it now, save Autonomy in the FlowPilot cockpit (update_autonomy_cadence).',
      ...(healed ? { healed } : {}),
    }), { status: 401, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
  }

  if (Array.isArray(schedule?.local_hours)) {
    const tz = (await loadHomeCached(supabase)).timeZone;
    if (!isDueLocalHour(schedule.local_hours, tz)) {
      return new Response(JSON.stringify({ skipped: 'not a scheduled local hour', time_zone: tz }), {
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }
  }

  try {
    // Module gate — skip heartbeat if FlowPilot module is disabled.
    // FlowPilot is an OPTIONAL operator layer; FlowWink SaaS works without it.
    // Source of truth: site_settings.modules.flowpilot.enabled (default: false).
    const { data: moduleSettings } = await supabase
      .from('site_settings')
      .select('value')
      .eq('key', 'modules')
      .maybeSingle();

    const flowpilotEnabled = (moduleSettings?.value as any)?.flowpilot?.enabled === true;
    if (!flowpilotEnabled) {
      console.log(`[heartbeat] trace=${traceId} FlowPilot module disabled — skipping`);
      return new Response(
        JSON.stringify({ skipped: true, reason: 'flowpilot_disabled', trace_id: traceId }),
        { headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }
    // Soul gate — fail forward. A server-side rebuild (the sandbox's nightly
    // reset) or a fresh install can leave FlowPilot without soul, identity,
    // agent rules or starter objectives; until 2026-10-20 the heartbeat only
    // REPORTED that ("Missing memory keys") every tick and waited for an admin
    // to open the site. Seed the defaults here instead, insert-if-absent, so
    // the operator the module promises exists the moment the module is on.
    try {
      const seeded = await ensureFlowPilotSoul(supabase);
      if (seeded.memory.length || seeded.objectives.length) {
        console.log(`[heartbeat] trace=${traceId} Seeded FlowPilot defaults: memory=[${seeded.memory.join(', ')}] objectives=${seeded.objectives.length} identity_ready=${seeded.identity_ready}`);
      }
      if (seeded.errors.length) console.error(`[heartbeat] trace=${traceId} soul seed errors: ${seeded.errors.join('; ')}`);
    } catch (soulErr) {
      console.error(`[heartbeat] trace=${traceId} soul seed threw:`, soulErr instanceof Error ? soulErr.message : String(soulErr));
    }

    // Brain gate — an instance with no AI provider has nothing to think with.
    // That is a skip, not a failure. Before this gate the throw landed in the
    // catch below: a 'failed' agent_activity row and a 500 on every tick of
    // every fresh install without keys (cron twice daily, plus the admin
    // shell's one-off after a soul repair) — the nightly fresh-install sweep
    // read it as a page error on whichever admin route the tick landed on.
    // Probed BEFORE the backoff and the lock: two settings reads, no side
    // effects, and the failure streak is not fed by a configuration state.
    try {
      await resolveAiConfig(supabase, 'fast');
    } catch (cfgErr) {
      if (!/No AI provider configured/i.test((cfgErr as Error)?.message ?? '')) throw cfgErr;
      console.log(`[heartbeat] trace=${traceId} No AI provider configured — skipping`);
      return new Response(
        JSON.stringify({ skipped: true, reason: 'no_ai_provider', trace_id: traceId }),
        { headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }
    // Exponential backoff — check *recent* consecutive heartbeat failures.
    // Bound to a 48h window: backoff should react to a current outage, never to
    // stale history. Without this window a handful of month-old failures (e.g.
    // left over from before an auth/config fix) sit at the top of the list and
    // perpetually trigger the skip below, because skipped runs log nothing so
    // the failure streak can never be cleared by a fresh success.
    const backoffWindowStart = new Date(Date.now() - 48 * 60 * 60 * 1000).toISOString();
    const { data: recentHeartbeats } = await supabase
      .from('agent_activity')
      .select('status')
      .eq('skill_name', 'heartbeat')
      .gte('created_at', backoffWindowStart)
      .order('created_at', { ascending: false })
      .limit(5);

    const consecutiveFailures = (recentHeartbeats || []).findIndex((h: any) => h.status === 'success');
    const failStreak = consecutiveFailures === -1 ? (recentHeartbeats || []).length : consecutiveFailures;
    
    if (failStreak >= 3) {
      // Exponential backoff: skip every 2^(failStreak-2) runs
      const skipProbability = 1 - (1 / Math.pow(2, failStreak - 2));
      if (Math.random() < skipProbability) {
        console.log(`[heartbeat] trace=${traceId} Backoff active (${failStreak} consecutive failures, ${Math.round(skipProbability * 100)}% skip rate) — skipping`);
        return new Response(
          JSON.stringify({ skipped: true, reason: 'exponential_backoff', fail_streak: failStreak, trace_id: traceId }),
          { headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
        );
      }
      console.log(`[heartbeat] trace=${traceId} Backoff: ${failStreak} failures but proceeding this run`);
    }

    // Concurrency guard — only one heartbeat at a time (TTL: 10 minutes)
    const lockAcquired = await tryAcquireLock(supabase, 'heartbeat', 'heartbeat', 600);
    if (!lockAcquired) {
      console.log(`[heartbeat] trace=${traceId} Another heartbeat is already running — skipping`);
      return new Response(
        JSON.stringify({ skipped: true, reason: 'concurrent_heartbeat', trace_id: traceId }),
        { headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    // Intensity override (cost control + local fast-simulation), read before
    // context-gathering so it can also drop the CPU-heaviest loaders. Applied
    // only when the 'heartbeat_overrides' site_settings key exists; absent in
    // production → zero effect.
    const { data: hbOv } = await supabase
      .from('site_settings').select('value').eq('key', 'heartbeat_overrides').maybeSingle();
    const ov = (hbOv?.value || null) as
      { tokenBudget?: number; maxIterations?: number; skillCategories?: string[]; lightContext?: boolean; dispatchMode?: boolean; tier?: 'fast' | 'reasoning'; idleShortCircuit?: boolean } | null;
    // Dispatch surface ON by default — the 600+ business skills reach the
    // operator via search_skills/execute_skill (2 tools) instead of a pre-narrowed
    // set baked into the tool array. Set heartbeat_overrides.dispatchMode=false to
    // A/B the legacy pre-narrow path.
    const dispatchMode = ov?.dispatchMode !== false;
    const light = !!ov?.lightContext;
    // Model tier is a DIAL (cost control): routine autonomous cycles run on
    // the 'fast' tier (≈5× cheaper; gpt-4.1-mini class). Dial UP per instance
    // with heartbeat_overrides.tier='reasoning' when the operator's workload
    // warrants the flagship model. Observed before this dial existed: hourly
    // heartbeats at tier 'reasoning' burned ~3M prompt tokens/day (~$6-7/day).
    const hbTier: 'fast' | 'reasoning' = ov?.tier === 'reasoning' ? 'reasoning' : 'fast';

    // 0a. Follow-through pre-pass — complete human-approved actions BEFORE
    // reasoning, and surface the results in this cycle's context.
    const supabaseUrl = Deno.env.get('SUPABASE_URL')!;
    const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
    const followThroughCtx = await runFollowThroughPrePass(supabaseUrl, serviceKey, traceId);
    // Resume pre-pass runs alongside follow-through; its directive joins the
    // cycle context so the operator continues interrupted plans from the cursor.
    const resumeCtx = await runResumePrePass(supabaseUrl, serviceKey, traceId);

    // Idle short-circuit (cost lever 3): a heartbeat with NO active
    // objectives and NO follow-through output has no standing work — skip
    // the reasoning loop instead of paying a full context build + N ReAct
    // iterations to conclude "nothing to do". An emptiness check, not
    // intent routing (Law 1 safe). Dial off per instance with
    // heartbeat_overrides.idleShortCircuit=false.
    if (ov?.idleShortCircuit !== false && !followThroughCtx && !resumeCtx) {
      const { count: activeObjectiveCount } = await supabase
        .from('agent_objectives')
        .select('id', { count: 'exact', head: true })
        .eq('status', 'active');
      if ((activeObjectiveCount ?? 0) === 0) {
        console.log(`[heartbeat] trace=${traceId} Idle short-circuit: no active objectives, no follow-through work`);
        return new Response(
          JSON.stringify({ skipped: true, reason: 'idle_no_standing_work', trace_id: traceId }),
          { headers: { ...corsHeaders, 'Content-Type': 'application/json' } },
        );
      }
    }

    // 0. Integrity gate + context gathering in parallel. In lightContext mode the
    // analytical loaders (integrity gate, self-healing, CMS schema, cross-module
    // insights, maturity scan) are stubbed to cut DB round-trips, tokens and cost
    // for local fast-simulation — the operator keeps its soul, memories,
    // objectives, activity, stats and automations. (These loaders are I/O-bound,
    // not CPU-bound: full context-gathering runs locally in a few seconds. The
    // thing that actually broke local full runs was reason()'s tool-array
    // exceeding the provider's 128 cap on a tier reload — fixed in reason.ts.)
    const [integrityContext, cronHealthContext, { soul, identity, agents, tools, user, bootstrap }, memoryCtx, objectiveCtx, activityCtx, statsCtx, automationCtx, healingReport, cmsSchemaCtx, heartbeatStateCtx, siteMaturity, crossModuleCtx, customProtocol, businessIdentityCtx] = await Promise.all([
      light ? Promise.resolve('') : runIntegrityGate(supabase),
      light ? Promise.resolve('') : runCronHealthGate(supabase),
      loadWorkspaceFiles(supabase),
      loadMemories(supabase),
      loadObjectives(supabase, { unlockedOnly: true }),
      loadRecentActivity(supabase),
      loadSiteStats(supabase),
      loadLinkedAutomations(supabase),
      light ? Promise.resolve('') : runSelfHealing(supabase),
      light ? Promise.resolve('') : loadCMSSchema(supabase),
      loadHeartbeatState(supabase),
      light ? Promise.resolve({ isFresh: false }) : detectSiteMaturity(supabase),
      light ? Promise.resolve('') : loadCrossModuleInsights(supabase),
      loadHeartbeatProtocol(supabase),
      // The COMPANY's identity. Audited 2026-08-22: workspace-chat's comment
      // claims "the same grounding as the public chat and the ReAct engine" —
      // true of agent-operate, but the HEARTBEAT, the mouth that writes most and
      // is watched least, passed nothing. 'narrative' because this loop authors
      // blog posts and campaigns unattended, and ~900 tokens against a
      // 120-180k budget is under 1% of one cycle.
      // 2026-11-26: the narrative block grew to 6-8k characters (proof points,
      // testimonials, angles) and is resent on every step, while most runs write
      // nothing — nordbrygg's twice-daily stock check never does. The wide one
      // goes only to a run that has a content objective to deliver (the class
      // that declares requires_business_identity); every other run gets the
      // core: who we are, what we sell, the rules. The writer is the model
      // here, not write_blog_post, so a writing run keeps the wide one.
      identityDepthForRun(supabase).then((depth) => loadBusinessIdentityBlock(supabase, depth)),
    ]);

    // 1. Token budget — give fresh sites more room to work
    let TOKEN_BUDGET = siteMaturity.isFresh ? 180_000 : 120_000;
    let maxIter = siteMaturity.isFresh ? 18 : 15;
    let skillCategories = ['content', 'analytics', 'system', 'growth', 'crm', 'communication', 'search'];

    // Apply the budget/iteration/skill side of the override read above.
    if (ov) {
      if (ov.tokenBudget) TOKEN_BUDGET = Math.min(TOKEN_BUDGET, ov.tokenBudget);
      if (ov.maxIterations) maxIter = Math.min(maxIter, ov.maxIterations);
      if (Array.isArray(ov.skillCategories) && ov.skillCategories.length) skillCategories = ov.skillCategories;
      console.log(`[heartbeat] trace=${traceId} Intensity override active: budget=${TOKEN_BUDGET} iter=${maxIter} cats=${skillCategories.length}`);
    }

    console.log(`[heartbeat] trace=${traceId} Site maturity: ${siteMaturity.isFresh ? 'FRESH' : 'mature'}, budget: ${TOKEN_BUDGET}${customProtocol ? ', custom protocol' : ''}`);

    // 2. Build system prompt via prompt compiler
    const workspacePrompt = buildWorkspacePrompt(soul, identity, agents, tools, user, bootstrap);
    const systemPrompt = buildSystemPrompt({
      mode: 'heartbeat',
      soulPrompt: workspacePrompt,
      agents,
      memoryContext: memoryCtx,
      objectiveContext: objectiveCtx,
      activityContext: activityCtx,
      statsContext: statsCtx + (crossModuleCtx || '') + integrityContext + cronHealthContext + followThroughCtx + resumeCtx,
      automationContext: automationCtx,
      healingReport: healingReport,
      cmsSchemaContext: cmsSchemaCtx,
      heartbeatState: heartbeatStateCtx,
      tokenBudget: TOKEN_BUDGET,
      maxIterations: maxIter,
      siteMaturity,
      customHeartbeatProtocol: customProtocol ?? undefined,
      businessIdentityContext: businessIdentityCtx,
      dispatchMode,
    });

    // What the instructions are made of, in characters, before each section's
    // cut (prompt-compiler.ts truncates per section): every step resends them,
    // and the run's prompt_sizes event says only their total (2026-11-25).
    const len = (v: unknown) => (typeof v === 'string' ? v.length : 0);
    const promptParts: Record<string, number> = {
      total: systemPrompt.length,
      workspace: len(workspacePrompt),
      business_identity: len(businessIdentityCtx),
      memory: len(memoryCtx),
      objectives: len(objectiveCtx),
      activity: len(activityCtx),
      automations: len(automationCtx),
      stats: len(statsCtx),
      cross_module: len(crossModuleCtx),
      integrity: len(integrityContext),
      cron_health: len(cronHealthContext),
      follow_through: len(followThroughCtx),
      resume: len(resumeCtx),
      healing: len(healingReport),
      cms_schema: len(cmsSchemaCtx),
      state: len(heartbeatStateCtx),
      protocol: len(customProtocol ?? ''),
    };

    // 3. Delegate to the shared reason() loop — NO duplicated tool loop
    //    Wall-clock guard: wrap in a timeout to prevent runaway (OpenClaw #3181)
    const reasonPromise = reason(supabase, [
      { role: "system", content: systemPrompt },
      // "This period" is the business's period: the agent gets the business's
      // date and clock, not only a UTC instant.
      { role: "user", content: `${todayLine(await loadHomeCached(supabase))}\nHeartbeat triggered at ${new Date().toISOString()}. Evaluate outcomes, then WORK your active objectives to a concrete result THIS cycle: for each active objective, check whether its expected output for this period already exists (a real artifact, not just a logged attempt). If it does NOT, produce it now — search_skills → generate the output yourself → execute_skill — before you reflect. Do not end on review/admin only; a heartbeat that touched no objective output is a wasted cycle.` },
    ], {
      scope: 'internal',
      runSkill: executeSkillRequest,
      maxIterations: maxIter,
      tier: hbTier,
      traceId,
      builtInToolGroups: ['memory', 'objectives', 'reflect', 'planning', 'automations-exec'],
      tokenBudget: TOKEN_BUDGET,
      dispatchMode,
      // In dispatch mode ALL modules are reachable via search_skills (no pre-narrow,
      // no provider tool-cap), so don't restrict the catalog. The legacy pre-narrow
      // path still scopes to these categories to stay under the cap.
      skillCategories: dispatchMode ? undefined : skillCategories,
      // Feed the relevance scorer the operator's actual goals — not just the
      // generic trigger phrase — so objective-fulfilling skills (write_blog_post,
      // newsletter, …) surface instead of only meta tools. (Fix for the
      // "deliberates but never executes" loop.)
      scoringIntent: (objectiveCtx || '').slice(0, 1500),
      enforceCadence: true,
      // The loop ends the run itself before the hard stop below: a step that
      // would not fit is not started (deadline.ts). The race stays as the net.
      deadlineAt: startTime + MAX_WALL_CLOCK_MS - LOOP_DEADLINE_MARGIN_MS,
    });

    const timeoutPromise = new Promise<never>((_, reject) =>
      setTimeout(() => reject(new Error(`Heartbeat wall-clock timeout (${MAX_WALL_CLOCK_MS}ms)`)), MAX_WALL_CLOCK_MS)
    );

    let result = await Promise.race([reasonPromise, timeoutPromise]);

    // 3b. Completion pass — kill the hollow turn (Hermes: a cycle ends with an
    // artifact or an explicit "nothing to do", never with a declared intention).
    // If active objectives exist and the cycle executed ZERO successful business
    // skills, give the operator ONE bounded corrective continuation. This is an
    // outcome check, not intent routing (Law 1 safe): we never pick a skill for
    // it — we demand it either produces its objective output or explicitly
    // concludes NO_REPLY after verifying the output already exists.
    const businessSuccesses = (result.skillResults || []).filter((r: any) => r.status === 'success').length;
    if (businessSuccesses === 0) {
      const { count: activeObjectives } = await supabase
        .from('agent_objectives')
        .select('id', { count: 'exact', head: true })
        .eq('status', 'active');
      const elapsed = Date.now() - startTime;
      const wallClockLeft = MAX_WALL_CLOCK_MS - elapsed;
      const budgetLeft = TOKEN_BUDGET - (result.tokenUsage?.total_tokens || 0);
      if ((activeObjectives || 0) > 0 && wallClockLeft > 30_000 && budgetLeft > 10_000) {
        console.log(`[heartbeat] trace=${traceId} Hollow turn detected (${activeObjectives} active objectives, 0 business skills) — running completion pass`);
        const completionPromise = reason(supabase, [
          { role: 'system', content: systemPrompt },
          { role: 'user', content: `COMPLETION PASS. Your previous cycle this heartbeat ended without executing any business skill, but ${activeObjectives} objective(s) are active. Your last words were: "${String(result.response || '').slice(-600)}". A declared intention is not an outcome. For each active objective: verify whether its expected output for this period ALREADY exists as a real artifact. If it exists for all of them, reply exactly NO_REPLY. Otherwise produce the missing output NOW — search_skills → execute_skill — before replying. Do not plan, do not reflect; execute or conclude.` },
        ], {
          scope: 'internal',
          runSkill: executeSkillRequest,
          maxIterations: Math.min(6, maxIter),
          tier: hbTier,
          traceId: `${traceId}-cp`,
          builtInToolGroups: ['objectives', 'planning'],
          tokenBudget: Math.min(budgetLeft, 60_000),
          dispatchMode,
          skillCategories: dispatchMode ? undefined : skillCategories,
          scoringIntent: (objectiveCtx || '').slice(0, 1500),
          enforceCadence: true,
          deadlineAt: startTime + MAX_WALL_CLOCK_MS - LOOP_DEADLINE_MARGIN_MS,
        });
        const cpTimeout = new Promise<never>((_, reject) =>
          setTimeout(() => reject(new Error('completion-pass timeout')), wallClockLeft - 5_000));
        try {
          const cp = await Promise.race([completionPromise, cpTimeout]);
          // Merge: the heartbeat's outcome is the union of both passes.
          result = {
            ...result,
            response: cp.response || result.response,
            actionsExecuted: [...result.actionsExecuted, ...cp.actionsExecuted],
            skillResults: [...(result.skillResults || []), ...(cp.skillResults || [])],
            tokenUsage: {
              prompt_tokens: (result.tokenUsage?.prompt_tokens || 0) + (cp.tokenUsage?.prompt_tokens || 0),
              completion_tokens: (result.tokenUsage?.completion_tokens || 0) + (cp.tokenUsage?.completion_tokens || 0),
              total_tokens: (result.tokenUsage?.total_tokens || 0) + (cp.tokenUsage?.total_tokens || 0),
            },
          };
          const cpSuccesses = (cp.skillResults || []).filter((r: any) => r.status === 'success').length;
          console.log(`[heartbeat] trace=${traceId} Completion pass: ${cpSuccesses} business skill(s) executed`);
        } catch (cpErr) {
          console.warn(`[heartbeat] trace=${traceId} Completion pass failed (non-fatal):`, cpErr);
        }
      }
    }

    const duration = Date.now() - startTime;

    // Parse reply directives (OpenClaw Protocol Specs L5)
    const { directive, cleanContent } = parseReplyDirectives(result.response);
    const isIdle = directive === 'NO_REPLY';

    // 4. Save heartbeat state for next run
    await saveHeartbeatState(supabase, {
      last_run: new Date().toISOString(),
      objectives_advanced: result.actionsExecuted.filter(a => a === 'advance_plan' || a === 'objective_complete'),
      next_priorities: [],
      pending_actions: [],
      token_usage: result.tokenUsage || { prompt_tokens: 0, completion_tokens: 0, total_tokens: 0 },
      iteration_count: result.actionsExecuted.length,
    });

    // 4b. Complete bootstrap if it was active (OpenClaw BOOTSTRAP.md — one-time ritual)
    if (bootstrap && !bootstrap.completed) {
      await completeBootstrap(supabase);
      console.log(`[heartbeat] trace=${traceId} Bootstrap ritual completed`);
    }

    // 5. Log heartbeat with trace ID — use 'idle' distinction for NO_REPLY
    await supabase.from("agent_activity").insert({
      agent: "flowpilot",
      skill_name: "heartbeat",
      input: { trigger: "scheduled", actions: result.actionsExecuted, trace_id: traceId, directive },
      output: { summary: (isIdle ? 'Idle — no actions needed' : cleanContent).slice(0, 2000), prompt_parts: promptParts },
      // The run's header row: in the trace_id COLUMN, so the Trace tab's read
      // model groups it with the run's steps (it used to sit in input only).
      trace_id: traceId,
      status: "success",
      duration_ms: duration,
      token_usage: result.tokenUsage,
    });

    console.log(`[heartbeat] trace=${traceId} Complete in ${duration}ms, ${result.actionsExecuted.length} actions, ${result.tokenUsage?.total_tokens || 0} tokens`);

    return new Response(
      JSON.stringify({
        status: "ok",
        trace_id: traceId,
        duration_ms: duration,
        actions: result.actionsExecuted,
        token_usage: result.tokenUsage,
        summary: result.response.slice(0, 500),
      }),
      { headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  } catch (err: any) {
    const duration = Date.now() - startTime;
    const isTimeout = err.message?.includes('wall-clock timeout');
    console.error(`[heartbeat] trace=${traceId} ${isTimeout ? 'Timeout' : 'Error'}:`, err);

    // Checkpoint save — preserve partial progress on failure/timeout
    try {
      await saveHeartbeatState(supabase, {
        last_run: new Date().toISOString(),
        objectives_advanced: [],
        next_priorities: [],
        pending_actions: [],
        token_usage: { prompt_tokens: 0, completion_tokens: 0, total_tokens: 0 },
        iteration_count: 0,
        error: err.message,
        was_timeout: isTimeout,
      });
    } catch { /* best effort checkpoint */ }

    // 'failed' — agent_activity.status is an enum without 'timeout'; the row
    // said "timeout" until 2026-11-24 and Postgres refused it, so every
    // timed-out heartbeat left no journal row at all (liteit 11-12, 11-24).
    // Whether it was the clock is output.was_timeout.
    const { error: journalError } = await supabase.from("agent_activity").insert({
      agent: "flowpilot",
      skill_name: "heartbeat",
      input: { trigger: "scheduled", trace_id: traceId },
      output: { checkpoint: true, was_timeout: isTimeout, partial_run: true },
      status: "failed",
      error_message: (err.message || "Unknown error").slice(0, 500),
      duration_ms: duration,
      token_usage: { prompt_tokens: 0, completion_tokens: 0, total_tokens: 0 },
    });
    if (journalError) console.error(`[heartbeat] trace=${traceId} could not journal the failed run:`, journalError.message);

    return new Response(
      JSON.stringify({ error: err.message || "Internal error", trace_id: traceId }),
      { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  } finally {
    await releaseLock(supabase, 'heartbeat');
  }
});
