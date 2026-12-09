import { loadEnabledModules } from '../_shared/modules.ts';
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';
import { getServiceClient } from '../_shared/supabase-clients.ts';
import { computeSkillHash, runIntegrityChecks } from '../_shared/integrity.ts';
import { readAllRows } from '../_shared/read-all-rows.ts';
import type { HealthCheckResult } from '../_shared/integrity.ts';
import { requireServiceOrRole, unauthorized } from '../_shared/edge-auth.ts';
import { enrichCronHealth, loadInstanceBornAt, type CronHealthReport } from '../_shared/cron/health.ts';
import { cleanFunctionNames, probeEdgeFunctions } from '../_shared/deploy/function-probe.ts';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version',
};

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response(null, { headers: corsHeaders });
  }

      const supabase = getServiceClient();

  // ── check=cron — the scheduled-job health report ──────────────────────────
  // Folded in from the standalone cron-health function (edge-surface B5, the
  // freeze principle applied retroactively). Calls the cron_health_report()
  // RPC and enriches it via the SHARED cron-health brain — which judges
  // pg_cron jobs on pg_cron's own job_run_details evidence only (never the
  // agent-automation cron parser; see the River-incident note in
  // _shared/cron/health.ts) — so the admin card and the heartbeat gate read
  // the exact same brain. Keeps cron-health's own gate: admin-JWT or
  // service-role only.
  {
    let check = new URL(req.url).searchParams.get('check') ?? '';
    let names: unknown = null;
    if (!check && req.method === 'POST') {
      try {
        const body = await req.clone().json();
        check = body?.check ?? '';
        names = body?.names ?? null;
      } catch { /* no body */ }
    }

    // ── check=functions — which edge functions answer here (2026-12-09) ─────
    // Measured with an OPTIONS per slug against this project's own gateway
    // (_shared/deploy/function-probe.ts), never read from the deploy tool's
    // report: on optic that report was four months old and the Modules page
    // asked for a deploy of two functions that answered. A clean measurement
    // also refreshes site_settings.edge_functions_deployed, so the report
    // stops lying to anything else that reads it.
    if (check === 'functions') {
      try {
        const auth = await requireServiceOrRole(req, supabase, 'admin');
        if (!auth.authorized) return unauthorized(corsHeaders);
        const wanted = cleanFunctionNames(names);
        if (wanted.length === 0) {
          return new Response(JSON.stringify({ error: 'names: a list of function slugs is required' }), {
            status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' },
          });
        }
        const report = await probeEdgeFunctions(Deno.env.get('SUPABASE_URL') ?? '', wanted);
        const probedAt = new Date().toISOString();
        if (report.unknown.length === 0) {
          await supabase.from('site_settings').upsert(
            { key: 'edge_functions_deployed', value: { functions: report.deployed, updated_at: probedAt, source: 'probe' } },
            { onConflict: 'key' },
          );
        }
        return new Response(JSON.stringify({ source: 'probe', probed_at: probedAt, ...report }), {
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        });
      } catch (e) {
        return new Response(JSON.stringify({ error: (e as Error).message }), {
          status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        });
      }
    }
    if (check === 'cron') {
      try {
        const auth = await requireServiceOrRole(req, supabase, 'admin');
        if (!auth.authorized) return unauthorized(corsHeaders);

        const { data, error } = await supabase.rpc('cron_health_report');
        if (error) {
          return new Response(JSON.stringify({ error: `cron_health_report failed: ${error.message}` }), {
            status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' },
          });
        }
        const enriched = enrichCronHealth((data ?? {}) as CronHealthReport, new Date(), { bornAt: await loadInstanceBornAt(supabase), moduleOn: await loadEnabledModules(supabase) });
        return new Response(JSON.stringify(enriched), {
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        });
      } catch (e) {
        return new Response(JSON.stringify({ error: (e as Error).message }), {
          status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        });
      }
    }
  }

  try {
    let checksTotal = 0;
    let checksPassed = 0;

    // ── 1. Skills ──────────────────────────────────────────────────────
    // Paginated. The hash is a fingerprint of the WHOLE enabled register, and
    // it is compared against a baseline computed elsewhere. Read a prefix and
    // the two hashes can never agree again: `hashMatch` goes permanently false
    // and this health check spends the rest of its life reporting drift it
    // caused itself. PostgREST caps an unbounded select at 1000 rows in
    // silence; agent_skills measured 540 (538 enabled) on optic on 2026-08-23.
    const skillsRead = await readAllRows(supabase, 'agent_skills', {
      columns: 'name, instructions, enabled',
      orderBy: 'name',
    });
    const allSkills = skillsRead.rows;
    const enabledSkills = allSkills.filter((s: any) => s.enabled);
    // A hash over a read we know is short is a lie with a checksum on it —
    // better to report "no comparison possible" than a false mismatch.
    const skillReadComplete = !skillsRead.truncated && !skillsRead.error;
    const skillHash = skillReadComplete ? await computeSkillHash(enabledSkills) : null;

    // Load expected hash from agent_memory
    const { data: hashMem } = await supabase
      .from('agent_memory')
      .select('value')
      .eq('key', 'expected_skill_hash')
      .maybeSingle();
    
    const expectedHash = hashMem?.value?.hash ?? null;
    const hashMatch = expectedHash && skillHash ? skillHash === expectedHash : null;

    checksTotal++;
    if (enabledSkills.length >= 10) checksPassed++;

    checksTotal++;
    // Pass on match or when there is no baseline to compare against; fail on a
    // read we could not complete, so an unreadable register never looks healthy.
    if (hashMatch !== false && skillReadComplete) checksPassed++;

    // ── 2. Memory keys ────────────────────────────────────────────────
    const { data: memKeys } = await supabase
      .from('agent_memory')
      .select('key')
      .in('key', ['soul', 'identity', 'agents']);
    
    const foundKeys = new Set((memKeys || []).map((m: any) => m.key));
    const memoryStatus = {
      soul: foundKeys.has('soul'),
      identity: foundKeys.has('identity'),
      agents: foundKeys.has('agents'),
    };

    checksTotal++;
    if (memoryStatus.soul && memoryStatus.identity) checksPassed++;

    // ── 3. Heartbeat freshness (only relevant when FlowPilot is enabled) ──
    const { data: modulesRow } = await supabase
      .from('site_settings')
      .select('value')
      .eq('key', 'modules')
      .maybeSingle();
    const modulesValue = (modulesRow?.value ?? {}) as Record<string, { enabled?: boolean }>;
    const flowpilotEnabled = modulesValue?.flowpilot?.enabled === true;

    const { data: lastHb } = await supabase
      .from('agent_memory')
      .select('updated_at')
      .eq('key', 'heartbeat_state')
      .maybeSingle();

    let heartbeatAgeHours: number | null = null;
    let heartbeatStale = false;
    let heartbeatSkipped = false;

    if (!flowpilotEnabled) {
      heartbeatSkipped = true;
    } else if (lastHb?.updated_at) {
      heartbeatAgeHours = (Date.now() - new Date(lastHb.updated_at).getTime()) / 3_600_000;
      heartbeatStale = heartbeatAgeHours > 48;
    } else {
      heartbeatStale = true;
    }

    if (!heartbeatSkipped) {
      checksTotal++;
      if (!heartbeatStale) checksPassed++;
    }

    // ── 4. Integrity checks ──────────────────────────────────────────
    const integrity = await runIntegrityChecks(supabase);

    checksTotal++;
    if (integrity.score >= 80) checksPassed++;

    // ── Determine overall status ─────────────────────────────────────
    const ratio = checksPassed / checksTotal;
    let status: 'healthy' | 'degraded' | 'unhealthy';
    if (ratio >= 0.8) status = 'healthy';
    else if (ratio >= 0.5) status = 'degraded';
    else status = 'unhealthy';

    // If skill hash drifted, auto-update the baseline (skills changed via module bootstrap)
    if (hashMatch === false && enabledSkills.length >= 10) {
      try {
        await supabase.from('agent_memory').upsert({
          key: 'expected_skill_hash',
          value: { hash: skillHash, skill_count: enabledSkills.length, computed_at: new Date().toISOString(), auto_updated: true },
          category: 'context',
          created_by: 'flowpilot',
        }, { onConflict: 'key' });
        console.log(`[instance-health] Auto-updated expected_skill_hash: ${skillHash?.slice(0, 16)}... (${enabledSkills.length} skills)`);
        // Re-evaluate as match after auto-update
      } catch { /* non-fatal */ }
    } else if (hashMatch === false) {
      status = status === 'healthy' ? 'degraded' : status;
    }

    const result: HealthCheckResult = {
      status,
      checked_at: new Date().toISOString(),
      version: {
        skill_count: allSkills.length,
        enabled_count: enabledSkills.length,
        skill_hash: skillHash,
        expected_hash: expectedHash,
        hash_match: hashMatch,
      },
      memory: memoryStatus,
      heartbeat: {
        last_run: lastHb?.updated_at ?? null,
        age_hours: heartbeatAgeHours ? Math.round(heartbeatAgeHours * 10) / 10 : null,
        stale: heartbeatStale,
        skipped: heartbeatSkipped,
        reason: heartbeatSkipped ? 'flowpilot_disabled' : undefined,
      },
      integrity: {
        score: integrity.score,
        issues: integrity.issues,
      },
      checks_passed: checksPassed,
      checks_total: checksTotal,
    };

    // Log result to agent_activity for historical tracking
    try {
      await supabase.from('agent_activity').insert({
        agent: 'flowpilot',
        skill_name: 'instance_health_check',
        input: { trigger: 'api' },
        output: { status: result.status, score: integrity.score, hash_match: hashMatch },
        status: result.status === 'unhealthy' ? 'failed' : 'success',
        duration_ms: 0,
      });
    } catch { /* non-fatal */ }

    return new Response(JSON.stringify(result), {
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  } catch (err: any) {
    console.error('[instance-health] Error:', err);
    return new Response(
      JSON.stringify({ status: 'unhealthy', error: err.message }),
      { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    );
  }
});
