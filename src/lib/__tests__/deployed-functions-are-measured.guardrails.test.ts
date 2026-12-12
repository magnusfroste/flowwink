/**
 * Guardrail: which edge functions are deployed is MEASURED, and only a
 * measurement raises the "deploy needed" alarm.
 *
 * Optic, 2026-12-09: the Modules page said einvoice and webmeet-ice were not
 * deployed and asked for `flowwink.sh /update-funcs`. Both answered. It read
 * `site_settings.edge_functions_deployed`, written once on 2026-08-05 by the
 * deploy script; every deploy since came through Supabase's GitHub integration,
 * which writes no list.
 */
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import {
  judgeFunctionProbe,
  probeEdgeFunctions,
  cleanFunctionNames,
} from '../../../supabase/functions/_shared/deploy/function-probe';
import { evaluateInstanceReadiness } from '@/lib/instance-readiness';

const ROOT = resolve(__dirname, '../../..');
const read = (p: string) => readFileSync(join(ROOT, p), 'utf8');

const GATEWAY_404 = '{"code":"NOT_FOUND","message":"Requested function was not found"}';

describe('judgeFunctionProbe', () => {
  it('missing only on the gateway\'s own NOT_FOUND', () => {
    expect(judgeFunctionProbe({ status: 404, errorCode: 'NOT_FOUND', body: GATEWAY_404 })).toBe('missing');
    expect(judgeFunctionProbe({ status: 404, errorCode: null, body: GATEWAY_404 })).toBe('missing');
  });

  it('a function that answers is deployed, whatever it answers', () => {
    expect(judgeFunctionProbe({ status: 200, errorCode: null, body: '' })).toBe('deployed');
    expect(judgeFunctionProbe({ status: 204, errorCode: null, body: '' })).toBe('deployed');
    expect(judgeFunctionProbe({ status: 401, errorCode: null, body: '' })).toBe('deployed');
    // Its own router's 404 is still the function answering.
    expect(judgeFunctionProbe({ status: 404, errorCode: null, body: '{"error":"no such route"}' })).toBe('deployed');
  });

  it('no answer is unknown, never a verdict', () => {
    expect(judgeFunctionProbe(null)).toBe('unknown');
  });
});

describe('probeEdgeFunctions', () => {
  it('asks each slug with OPTIONS on the project\'s own gateway and sorts the verdicts', async () => {
    const seen: Array<[string, string | undefined]> = [];
    const fake = (async (url: string, init?: RequestInit) => {
      seen.push([url, init?.method]);
      if (url.endsWith('/gone')) {
        return new Response(GATEWAY_404, { status: 404, headers: { 'sb-error-code': 'NOT_FOUND' } });
      }
      if (url.endsWith('/flaky')) throw new Error('network');
      return new Response(null, { status: 204 });
    }) as unknown as typeof fetch;

    const r = await probeEdgeFunctions('https://ref.supabase.co/', ['einvoice', 'gone', 'flaky', 'webmeet-ice'], { fetchImpl: fake });
    expect(r).toEqual({ deployed: ['einvoice', 'webmeet-ice'], missing: ['gone'], unknown: ['flaky'] });
    expect(seen.every(([u, m]) => u.startsWith('https://ref.supabase.co/functions/v1/') && m === 'OPTIONS')).toBe(true);
  });

  it('never fetches a name that is not a function slug', () => {
    expect(cleanFunctionNames(['einvoice', '../auth/v1/admin', 'https://evil', 'a b', 'webmeet-ice', 'einvoice', 7]))
      .toEqual(['einvoice', 'webmeet-ice']);
    expect(cleanFunctionNames('einvoice')).toEqual([]);
  });
});

describe('the instance-health door', () => {
  const src = read('supabase/functions/instance-health/index.ts');
  const at = src.indexOf("check === 'functions'");

  it('is an admin\'s (or the service role\'s) and probes only cleaned slugs', () => {
    expect(at).toBeGreaterThan(0);
    const block = src.slice(at, src.indexOf("check === 'cron'"));
    expect(block).toContain("requireServiceOrRole(req, supabase, 'admin')");
    expect(block).toContain('cleanFunctionNames(names)');
    expect(block).toContain("probeEdgeFunctions(Deno.env.get('SUPABASE_URL')");
  });

  it('refreshes the stored report only from a clean measurement', () => {
    const block = src.slice(at, src.indexOf("check === 'cron'"));
    expect(block).toMatch(/if \(report\.unknown\.length === 0\) \{[\s\S]*edge_functions_deployed[\s\S]*source: 'probe'/);
  });
});

describe('the UI', () => {
  it('only an admin measures — staff never call the admin door (two red proofs, 12-10 and 12-11)', () => {
    const hook = read('src/hooks/useDeployedEdgeFunctions.ts');
    const fn = hook.slice(hook.indexOf('export function useDeployedEdgeFunctions'));
    const guard = fn.indexOf('if (!realIsAdmin) return readReport();');
    expect(guard).toBeGreaterThan(0);
    expect(guard).toBeLessThan(fn.indexOf("functions.invoke('instance-health'"));
    expect(fn).toContain("queryKey: ['deployed-edge-functions', realIsAdmin ? 'probe' : 'report']");
  });

  it('the hook measures first and labels a report as a report', () => {
    const hook = read('src/hooks/useDeployedEdgeFunctions.ts');
    expect(hook).toContain("check: 'functions'");
    expect(hook).toContain("answer?.source === 'probe'");
    expect(hook).toContain("source: 'report'");
  });

  it('the Modules card raises "deploy needed" only on a measurement', () => {
    const card = read('src/components/admin/modules/EdgeFunctionUsageCard.tsx');
    expect(card).toContain("deployed?.source === 'probe' ? deployed.functions : null");
  });

  it('the readiness row is green on a measurement, and only then', () => {
    const base = { deployedAt: '2026-12-09T00:00:00Z', expected: ['einvoice', 'webmeet-ice'] };
    const row = (edge: Parameters<typeof evaluateInstanceReadiness>[0]['edge']) =>
      evaluateInstanceReadiness({
        ...minimalInput(),
        edge,
      }).find((r) => r.id === 'edge_functions')!;

    expect(row({ ...base, deployed: ['einvoice', 'webmeet-ice'], source: 'probe' }).status).toBe('ok');
    expect(row({ ...base, deployed: ['einvoice'], source: 'probe' }).status).toBe('drift');
    expect(row({ ...base, deployed: ['einvoice', 'webmeet-ice'], source: 'report' }).status).toBe('unverifiable');
  });
});

function minimalInput(): Parameters<typeof evaluateInstanceReadiness>[0] {
  return {
    schema: { applied: null, expected: [] },
    skills: { total: null, enabled: null, stampHash: null, expectedHash: '', expectedCount: 0, platformFloor: 0 },
    edge: { deployed: null, deployedAt: null, expected: [] },
    cron: { jobs: null, available: null },
    ai: { configured: true },
    siteUrl: { configured: null, origin: null },
    modules: { chosen: true, enabledCount: 1 },
  } as unknown as Parameters<typeof evaluateInstanceReadiness>[0];
}
