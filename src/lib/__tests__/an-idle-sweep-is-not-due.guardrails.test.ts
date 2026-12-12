import { describe, expect, it } from 'vitest';
import { automationsForPrompt, type HeartbeatAutomationRow } from '../../../supabase/functions/_shared/automations/heartbeat-automations.ts';

/**
 * The heartbeat listed every enabled automation each step and marked idle
 * sweeps "⏰ DUE" (www and LiteIT: 4–7 every morning) under "execute DUE
 * automations". Now it names only what needs the operator.
 */
const NOW = Date.parse('2026-12-12T20:40:00Z');
const row = (o: Partial<HeartbeatAutomationRow>): HeartbeatAutomationRow => ({
  id: '0123456789abcdef', name: 'job', skill_name: 'some_skill', run_count: 3, last_error: null,
  enabled: true, trigger_type: 'cron', trigger_config: {}, last_triggered_at: null, next_run_at: null, ...o,
});

describe('automationsForPrompt', () => {
  it('an idle probed sweep is counted, not listed as due', () => {
    const out = automationsForPrompt([row({
      name: 'Score visitor intent', trigger_config: { work_probe: 'visitor_intent' },
      next_run_at: '2026-12-12T07:18:00Z', last_triggered_at: '2026-12-12T20:33:00Z',
    })], NOW);
    expect(out).not.toContain('DUE');
    expect(out).not.toContain('Score visitor intent');
    expect(out).toContain('1 of them sweeps idle');
  });
  it('an overdue job is listed as due', () => {
    const out = automationsForPrompt([row({ name: 'Weekly digest', next_run_at: '2026-12-12T07:00:00Z', last_triggered_at: '2026-12-05T07:00:00Z' })], NOW);
    expect(out).toContain('⏰ DUE');
    expect(out).toContain('Weekly digest');
  });
  it('a job with a last error is listed', () => {
    const out = automationsForPrompt([row({ name: 'Sync', next_run_at: '2026-12-13T07:00:00Z', last_error: 'boom' })], NOW);
    expect(out).toContain('last_error: boom');
    expect(out).not.toContain('DUE');
  });
  it('sixty healthy automations are one line', () => {
    const rows = Array.from({ length: 60 }, (_, i) => row({ id: `${i}`.padStart(16, '0'), next_run_at: '2026-12-13T07:00:00Z' }));
    const out = automationsForPrompt(rows, NOW);
    expect(out.length).toBeLessThan(200);
    expect(out).toContain('60 enabled; 60 run on their own');
  });
  it('none is said', () => {
    expect(automationsForPrompt([], NOW)).toContain('No enabled automations');
  });
});
