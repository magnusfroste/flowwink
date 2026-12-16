import { describe, it, expect } from 'vitest';
import { parseReminderDays, reminderPlanInWords } from '@/lib/reminder-plan';

describe('an agreement\'s reminder plan, in words', () => {
  it('reads the days a person typed: whole numbers, once each, in order', () => {
    expect(parseReminderDays('14, 7')).toEqual([7, 14]);
    expect(parseReminderDays(' -3;7  7, x, 1.5, ')).toEqual([-3, 7]);
    expect(parseReminderDays('')).toEqual([]);
  });

  it('says what the customer gets', () => {
    expect(reminderPlanInWords([7, 14])).toBe('While an invoice is unpaid, the customer is e-mailed a reminder 7 and 14 days after the due date.');
    expect(reminderPlanInWords([1])).toBe('While an invoice is unpaid, the customer is e-mailed a reminder 1 day after the due date.');
    expect(reminderPlanInWords([-3, 0, 7, 14, 30])).toBe(
      'While an invoice is unpaid, the customer is e-mailed a reminder 3 days before the due date, on the due date and 7, 14 and 30 days after the due date.');
    expect(reminderPlanInWords([])).toBe('No day is set, so no reminder is sent.');
  });
});
