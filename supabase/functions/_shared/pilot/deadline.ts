/**
 * Whether the loop may start another step before a surface's wall clock.
 *
 * A step is the model's answer plus the tools it calls. With a slow model
 * (LiteIT's local "kluster", 2026-12-10/11: 5–54 s per answer) a step started
 * with 20 s left ran past the heartbeat's hard 120 s stop, and the whole run —
 * its summary, its trace, the work it had done — was thrown away as a
 * timeout. So the loop stops when the slowest step so far would not fit in
 * the time left, and ends the run itself.
 *
 * No imports: the app's tests reach this file.
 */
export function deadlineStopsLoop(
  now: number,
  deadlineAt: number | undefined,
  slowestStepMs: number,
): boolean {
  if (!deadlineAt) return false;
  if (now >= deadlineAt) return true;
  return slowestStepMs > 0 && now + slowestStepMs > deadlineAt;
}
