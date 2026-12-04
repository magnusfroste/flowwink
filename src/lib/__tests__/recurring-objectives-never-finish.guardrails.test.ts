import { describe, expect, it } from 'vitest';
import { isRecurringObjective } from '../../../supabase/functions/_shared/pilot/cadence.ts';

/**
 * A recurring objective is never completed by the agent (www, 2026-12-02: the
 * week's post published, both weekly blog objectives completed, and with no
 * active objective the heartbeat idled from then on).
 */
describe('isRecurringObjective', () => {
  it('a standing objective and a cadence recur', () => {
    expect(isRecurringObjective({ standing: true })).toBe(true);
    expect(isRecurringObjective({ cadence: { max: 1, per: 'week', counts: 'write_blog_post' } })).toBe(true);
    expect(isRecurringObjective({ cadence: { max: 2, per: 'day', every: 3, counts: 'generate_social_post' } })).toBe(true);
  });
  it('a one-off objective, or a malformed cadence, does not', () => {
    expect(isRecurringObjective({})).toBe(false);
    expect(isRecurringObjective(null)).toBe(false);
    expect(isRecurringObjective({ deadline: '2026-12-31' })).toBe(false);
    expect(isRecurringObjective({ cadence: { max: 1, per: 'week' } })).toBe(false);
    expect(isRecurringObjective({ cadence: { max: 0, per: 'week', counts: 'x' } })).toBe(false);
  });
});
