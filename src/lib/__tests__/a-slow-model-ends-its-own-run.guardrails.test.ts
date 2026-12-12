import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { deadlineStopsLoop } from '../../../supabase/functions/_shared/pilot/deadline.ts';

/**
 * LiteIT runs a local model (5–54 s per answer). Two mornings in a row the
 * heartbeat ran into its hard 120 s stop mid-step and the whole run was
 * discarded as a timeout. The loop now stops when the slowest step so far
 * would not fit before the surface's deadline, and ends the run itself.
 */
describe('deadlineStopsLoop', () => {
  const deadline = 110_000;
  it('no deadline never stops', () => {
    expect(deadlineStopsLoop(500_000, undefined, 60_000)).toBe(false);
  });
  it('the first step always starts before the deadline', () => {
    expect(deadlineStopsLoop(10_000, deadline, 0)).toBe(false);
  });
  it('stops at or past the deadline', () => {
    expect(deadlineStopsLoop(110_000, deadline, 0)).toBe(true);
    expect(deadlineStopsLoop(120_000, deadline, 1_000)).toBe(true);
  });
  it('stops when the slowest step would not fit', () => {
    // 06:01:53 on 2026-12-11: ~100 s in, the slowest step took 54 s.
    expect(deadlineStopsLoop(100_000, deadline, 54_000)).toBe(true);
    expect(deadlineStopsLoop(50_000, deadline, 54_000)).toBe(false);
  });
});

describe('the heartbeat hands the loop its deadline', () => {
  const hb = readFileSync('supabase/functions/flowpilot-heartbeat/index.ts', 'utf8');
  const loop = readFileSync('supabase/functions/_shared/pilot/reason.ts', 'utf8');
  it('both reason() calls carry deadlineAt inside the hard stop', () => {
    expect(hb.match(/deadlineAt: startTime \+ MAX_WALL_CLOCK_MS - LOOP_DEADLINE_MARGIN_MS/g)?.length).toBe(2);
  });
  it('the loop asks deadlineStopsLoop', () => {
    expect(loop).toContain('deadlineStopsLoop(Date.now(), config.deadlineAt, slowestStepMs)');
  });
});
