import type { Booking } from '@/hooks/useBookings';

/** How a booking's status reads, for the calendar and the booking page. */
export const BOOKING_STATUS_LABELS: Record<string, string> = {
  pending: 'Pending',
  confirmed: 'Confirmed',
  cancelled: 'Cancelled',
  completed: 'Completed',
  no_show: 'No-show',
};

/** No-show only makes sense for a past, confirmed booking the customer never attended. */
export function canMarkNoShow(booking: Pick<Booking, 'status' | 'start_time'>, now: Date = new Date()): boolean {
  return booking.status === 'confirmed' && new Date(booking.start_time) < now;
}

export interface BookingEvent {
  kind: 'booked' | 'confirmation' | 'reminder' | 'cancelled';
  at: string;
  label: string;
}

/**
 * What happened with a booking, newest first — read from the stamps the row
 * carries (the confirmation and reminder are claimed before they are sent and
 * given back when nothing went out, so a stamp is a mail that left).
 */
export function bookingHistory(
  b: Pick<Booking, 'created_at' | 'confirmation_sent_at' | 'reminder_sent_at' | 'cancelled_at' | 'cancelled_reason' | 'customer_email'>,
): BookingEvent[] {
  const events: BookingEvent[] = [{ kind: 'booked', at: b.created_at, label: 'Booked' }];
  if (b.confirmation_sent_at) events.push({ kind: 'confirmation', at: b.confirmation_sent_at, label: `Confirmation e-mailed to ${b.customer_email}` });
  if (b.reminder_sent_at) events.push({ kind: 'reminder', at: b.reminder_sent_at, label: 'Reminder e-mailed' });
  if (b.cancelled_at) events.push({ kind: 'cancelled', at: b.cancelled_at, label: b.cancelled_reason ? `Cancelled — ${b.cancelled_reason}` : 'Cancelled' });
  return events.sort((x, y) => y.at.localeCompare(x.at));
}
