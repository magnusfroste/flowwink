import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/hooks/useAuth';
import { ALL_EDGE_FUNCTIONS } from '@/lib/edge-function-registry';
import instanceManifest from '../../supabase/seed/instance-manifest.json';

/**
 * The edge functions that answer on this instance.
 *
 * Measured first (2026-12-09): `instance-health` with `check: 'functions'`
 * sends one OPTIONS per slug to this project's own gateway and reports which
 * answer (`_shared/deploy/function-probe.ts`) — `missing` only on the
 * gateway's own NOT_FOUND. Before, this read `site_settings.
 * edge_functions_deployed`, which only `flowwink.sh /update-funcs` writes: on
 * optic it was four months old, every deploy since had come through Supabase's
 * GitHub integration, and the Modules page asked for a deploy of two functions
 * that answered.
 *
 * The report is the fallback, labelled as such (`source: 'report'`): when the
 * probe cannot run (an older instance-health without the check, no admin
 * session) the UI reads what the deploy tool last said, and says so.
 * `functions: null` = nothing measured and nothing reported.
 *
 * Only an admin measures (2026-12-12): the door answers an admin and the
 * service role, and the readiness checklist mounts this hook on /admin for
 * every staff member. A project manager's /admin made a 401 call, the nightly
 * view sweep counted it, and two nights of fleet syncs stopped on a red proof.
 * Anyone else reads the report — and the Modules card never alarms on one.
 */
export interface DeployedEdgeFunctions {
  functions: string[] | null;
  updatedAt: string | null;
  /** 'probe' = measured just now; 'report' = the deploy tool's last word. */
  source: 'probe' | 'report' | null;
}

/** Every slug this build knows: the registry and the build manifest. */
export function functionsToProbe(): string[] {
  const fromManifest = Object.keys(
    (instanceManifest as { layers?: { edge_functions?: { functions?: Record<string, unknown> } } })
      .layers?.edge_functions?.functions ?? {},
  );
  return [...new Set([...ALL_EDGE_FUNCTIONS, ...fromManifest])].sort();
}

interface ProbeAnswer {
  source?: string;
  probed_at?: string;
  deployed?: string[];
  missing?: string[];
  unknown?: string[];
}

async function readReport(): Promise<DeployedEdgeFunctions> {
  const { data, error } = await supabase
    .from('site_settings')
    .select('value')
    .eq('key', 'edge_functions_deployed')
    .maybeSingle();
  if (error) throw error;

  const value = (data?.value ?? null) as
    | { functions?: string[]; updated_at?: string }
    | string[]
    | null;

  if (Array.isArray(value)) return { functions: value, updatedAt: null, source: 'report' };
  const functions = Array.isArray(value?.functions) ? value!.functions : null;
  return { functions, updatedAt: value?.updated_at ?? null, source: functions ? 'report' : null };
}

export function useDeployedEdgeFunctions() {
  // The real role, not a role preview: the door asks the database, not the view.
  const { realIsAdmin } = useAuth();
  return useQuery<DeployedEdgeFunctions>({
    queryKey: ['deployed-edge-functions', realIsAdmin ? 'probe' : 'report'],
    queryFn: async () => {
      if (!realIsAdmin) return readReport();
      try {
        const { data, error } = await supabase.functions.invoke('instance-health', {
          body: { check: 'functions', names: functionsToProbe() },
        });
        const answer = (data ?? null) as ProbeAnswer | null;
        // An older instance-health ignores the check and answers its full
        // health report — no `source: 'probe'`, so it is not a measurement.
        // A probe that could not reach some slugs is not one either.
        if (!error && answer?.source === 'probe' && Array.isArray(answer.deployed)
          && (answer.unknown ?? []).length === 0) {
          return { functions: answer.deployed, updatedAt: answer.probed_at ?? null, source: 'probe' };
        }
      } catch { /* fall back to the report */ }
      return readReport();
    },
    // One OPTIONS per function is an invocation each; a deploy does not
    // change by the minute.
    staleTime: 10 * 60_000,
  });
}
