import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { traceAgentFilter, TRACE_AGENTS } from '../../../supabase/functions/_shared/trace/read-model.ts';

/**
 * get_agent_trace offered `agent: heartbeat` in its own schema, and the filter
 * went to the agent_type enum: "invalid input value for enum agent_type:
 * heartbeat" (LiteIT, 2026-12). A heartbeat is FlowPilot's run under an hb_
 * trace id; an unknown name is answered, never sent to the database.
 */
describe('traceAgentFilter', () => {
  it('no filter, all and * list everything', () => {
    expect(traceAgentFilter(undefined).kind).toBe('none');
    expect(traceAgentFilter('all').kind).toBe('none');
    expect(traceAgentFilter('*').kind).toBe('none');
  });
  it('heartbeat is the hb_ trace prefix', () => {
    expect(traceAgentFilter('heartbeat')).toEqual({ kind: 'trace_prefix', value: 'hb_' });
    expect(traceAgentFilter(' Heartbeat ')).toEqual({ kind: 'trace_prefix', value: 'hb_' });
  });
  it('a driver is the agent column', () => {
    for (const a of TRACE_AGENTS) expect(traceAgentFilter(a)).toEqual({ kind: 'agent', value: a });
  });
  it('anything else is unknown', () => {
    expect(traceAgentFilter('openclaw').kind).toBe('unknown');
  });
  it('the heartbeat stamps hb_ trace ids', () => {
    expect(readFileSync('supabase/functions/flowpilot-heartbeat/index.ts', 'utf8')).toContain("generateTraceId('hb')");
  });
  it('the enum list matches the migrations', () => {
    const sql = readFileSync('supabase/migrations/20260811120000_the-activity-log-knows-all-its-actors.sql', 'utf8');
    for (const v of ['admin_ui', 'flowwork']) expect(sql).toContain(`'${v}'`);
  });
});
