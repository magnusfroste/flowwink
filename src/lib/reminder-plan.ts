/**
 * An agreement's payment-reminder plan, in words.
 *
 * The plan is stored as days from the invoice's due date (negative = before
 * it). The panel showed the raw list and "Parsed: -3, 7, 14"; the person
 * switching it on should read what the customer will get.
 */

/** The days a text field holds: whole numbers, once each, in order. */
export function parseReminderDays(text: string): number[] {
  const days = text
    .split(/[,;\s]+/)
    .map((s) => s.trim())
    .filter((s) => /^-?\d{1,3}$/.test(s))
    .map(Number);
  return [...new Set(days)].sort((a, b) => a - b);
}

const list = (days: number[]) =>
  days.length <= 1 ? days.join('') : `${days.slice(0, -1).join(', ')} and ${days[days.length - 1]}`;

/** "7 and 14 days after the due date" — or what the plan sends before and on it. */
export function reminderPlanInWords(days: number[]): string {
  const before = days.filter((d) => d < 0).map((d) => -d).sort((a, b) => b - a);
  const after = days.filter((d) => d > 0);
  const parts: string[] = [];
  if (before.length) parts.push(`${list(before)} ${before.length === 1 && before[0] === 1 ? 'day' : 'days'} before the due date`);
  if (days.includes(0)) parts.push('on the due date');
  if (after.length) parts.push(`${list(after)} ${after.length === 1 && after[0] === 1 ? 'day' : 'days'} after the due date`);
  if (parts.length === 0) return 'No day is set, so no reminder is sent.';
  const when = parts.length === 1 ? parts[0] : `${parts.slice(0, -1).join(', ')} and ${parts[parts.length - 1]}`;
  return `While an invoice is unpaid, the customer is e-mailed a reminder ${when}.`;
}
