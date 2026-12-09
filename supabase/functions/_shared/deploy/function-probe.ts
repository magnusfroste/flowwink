/**
 * Which edge functions answer on this project — measured, not reported
 * (2026-12-09).
 *
 * The Modules page said "2 enabled module(s) have edge functions that aren't
 * deployed — run flowwink.sh /update-funcs" on optic, about einvoice and
 * webmeet-ice. Both answered. What it read was
 * `site_settings.edge_functions_deployed`, a list only `flowwink.sh
 * /update-funcs` writes: on optic it was written on 2026-08-05, and every
 * deploy since came through Supabase's GitHub integration, which writes no
 * list. A stale report reads the same as a missing deploy — on every fork that
 * deploys from GitHub.
 *
 * The gateway says it outright: a slug with no function behind it answers
 * 404 with `sb-error-code: NOT_FOUND` and `{"code":"NOT_FOUND","message":
 * "Requested function was not found"}`. A deployed function answers its own
 * OPTIONS (CORS preflight: 200 or 204), whatever its JWT setting. OPTIONS
 * runs no work in a function. So: `missing` only on the gateway's own
 * NOT_FOUND, `deployed` on any other answer, `unknown` when nothing answered —
 * never a guess either way.
 */

export type ProbeVerdict = 'deployed' | 'missing' | 'unknown';

export interface ProbeAnswer {
  status: number;
  /** The `sb-error-code` header, when the gateway set one. */
  errorCode: string | null;
  /** The body, as text (only read on a 404). */
  body: string;
}

export function judgeFunctionProbe(answer: ProbeAnswer | null): ProbeVerdict {
  if (!answer) return 'unknown';
  if (answer.status !== 404) return 'deployed';
  if ((answer.errorCode ?? '').toUpperCase() === 'NOT_FOUND') return 'missing';
  try {
    const parsed = JSON.parse(answer.body) as { code?: unknown; message?: unknown };
    if (parsed?.code === 'NOT_FOUND' && /function was not found/i.test(String(parsed.message ?? ''))) {
      return 'missing';
    }
  } catch { /* not the gateway's JSON */ }
  // A 404 the function itself wrote (its own router) — it is there.
  return 'deployed';
}

/** A function slug as Supabase accepts one; anything else is never fetched. */
export const FUNCTION_SLUG = /^[a-z0-9][a-z0-9_-]{0,62}$/;
export const MAX_PROBED_FUNCTIONS = 150;

export function cleanFunctionNames(input: unknown): string[] {
  if (!Array.isArray(input)) return [];
  const out = new Set<string>();
  for (const n of input) {
    if (typeof n === 'string' && FUNCTION_SLUG.test(n)) out.add(n);
    if (out.size >= MAX_PROBED_FUNCTIONS) break;
  }
  return [...out].sort();
}

export interface ProbeReport {
  deployed: string[];
  missing: string[];
  unknown: string[];
}

export async function probeEdgeFunctions(
  baseUrl: string,
  names: string[],
  opts: { fetchImpl?: typeof fetch; concurrency?: number; timeoutMs?: number } = {},
): Promise<ProbeReport> {
  const doFetch = opts.fetchImpl ?? fetch;
  const concurrency = Math.max(1, opts.concurrency ?? 12);
  const timeoutMs = opts.timeoutMs ?? 5000;
  const root = baseUrl.replace(/\/+$/, '');
  const report: ProbeReport = { deployed: [], missing: [], unknown: [] };

  const one = async (name: string): Promise<void> => {
    let answer: ProbeAnswer | null = null;
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), timeoutMs);
    try {
      const res = await doFetch(`${root}/functions/v1/${name}`, { method: 'OPTIONS', signal: ctrl.signal });
      const body = res.status === 404 ? await res.text().catch(() => '') : '';
      if (res.status !== 404) await res.body?.cancel().catch(() => {});
      answer = { status: res.status, errorCode: res.headers.get('sb-error-code'), body };
    } catch {
      answer = null;
    } finally {
      clearTimeout(timer);
    }
    report[judgeFunctionProbe(answer)].push(name);
  };

  for (let i = 0; i < names.length; i += concurrency) {
    await Promise.all(names.slice(i, i + concurrency).map(one));
  }
  report.deployed.sort();
  report.missing.sort();
  report.unknown.sort();
  return report;
}
