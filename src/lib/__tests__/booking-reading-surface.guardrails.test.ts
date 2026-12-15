/**
 * A booking is a record with an address (docs/contributing/admin-surfaces.md):
 * the appointment in the middle — when, what, the meeting link, what the
 * customer answered and wrote; what happened with it in the Activity panel;
 * status, staff, the customer and internal notes in the side panel; the
 * customer's name in the breadcrumb is its menu.
 *
 * Before (until 2026-12-15): a dialog over the calendar with no address of its
 * own, and a red Delete button as its only footer.
 */
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { bookingHistory, canMarkNoShow } from '@/lib/booking-record';

const read = (p: string) => readFileSync(join(process.cwd(), p), 'utf-8');
const page = read('src/pages/admin/BookingDetailPage.tsx');
const calendar = read('src/pages/admin/BookingsPage.tsx');
const main = page.slice(page.indexOf('<main'), page.indexOf('</main>'));
const bar = page.slice(page.indexOf('aria-label="Breadcrumb"'), page.indexOf('<main'));

describe('a booking has an address', () => {
  it('is a page of its own, and the calendar and the list open it', () => {
    expect(read('src/App.tsx')).toMatch(/path: "\/admin\/bookings\/:id", element: <BookingDetailPage \/>/);
    expect(calendar).not.toContain('<Dialog ');
    expect(calendar).toMatch(/navigate\(`\/admin\/bookings\/\$\{booking\.id\}`\)/);
    expect(calendar).not.toContain('setSelectedBooking');
  });

  it('a link to a booking goes to its page', () => {
    expect(read('src/lib/entity-link.ts')).toMatch(/case 'booking': return `\/admin\/bookings\/\$\{entityId\}`/);
    expect(read('src/lib/agent-work.ts')).toMatch(/param: 'booking_id', entity: 'booking'[\s\S]{0,80}`\/admin\/bookings\/\$\{id\}`/);
  });
});

describe('the middle is the appointment', () => {
  it('the customer, one line, when, the meeting, the answers and the notes', () => {
    expect(main).toMatch(/<h1[^>]*>\{booking\.customer_name\}<\/h1>/);
    for (const c of ['{longDay}', '{when}', 'data-booking-meeting-url', 'data-booking-intake', 'From the customer']) {
      expect(main, c).toContain(c);
    }
  });

  it('status, staff, internal notes and history are panel sections, not the middle', () => {
    for (const c of ['<Select', 'internal_notes', '<EntityActivityTimeline', 'bookingHistory']) {
      expect(main, c).not.toContain(c);
    }
  });
});

describe('two panels and a name menu, as a contact', () => {
  it('Activity is open by default and tells what happened; the side panel is what we know, closed', () => {
    expect(page).toMatch(/useSidePanelState\('booking-activity', 'history', true\)/);
    expect(page).toMatch(/useSidePanelState\('booking', 'booking'\)/);
    const activity = page.slice(page.indexOf('const activitySections'), page.indexOf('const sections'));
    expect(page).toContain('const history = bookingHistory(booking)');
    expect(activity).toContain('history.map(');
    expect(activity).toContain('<EntityActivityTimeline entityType="booking"');
    expect(activity).toContain('<AgentWorkList scope={{ bookingId: booking.id }}');
    const details = page.slice(page.indexOf('const sections'), page.indexOf('const ask'));
    for (const c of ['>Status<', '>Staff<', '>Customer<', '>Internal notes<']) expect(details, c).toContain(c);
    expect(page).toMatch(/ask=\{ask\}/);
  });

  it('the name is its menu, delete last and behind a confirmation; no ··· in the top bar', () => {
    expect(bar).toMatch(/<RecordTitleMenu name=\{booking\.customer_name\}/);
    expect(bar).not.toContain('MoreHorizontal');
    expect(bar).toMatch(/<DropdownMenuSeparator \/>\s*<DropdownMenuItem onSelect=\{\(\) => setConfirmDelete\(true\)\}/);
    expect(page).toContain('<AlertDialogTitle>Delete booking?</AlertDialogTitle>');
  });

  it("the agents' work on a booking is found by its own index", () => {
    expect(read('src/components/admin/crm/RecordAgentWork.tsx')).toMatch(/\['booking_id', scope\.bookingId\]/);
  });
});

describe('what happened, read from the row', () => {
  const base = { created_at: '2026-12-10T09:00:00Z', confirmation_sent_at: null, reminder_sent_at: null, cancelled_at: null, cancelled_reason: null, customer_email: 'erik@example.se' };

  it('booked, confirmed, reminded and cancelled, newest first', () => {
    const h = bookingHistory({ ...base, confirmation_sent_at: '2026-12-10T09:01:00Z', reminder_sent_at: '2026-12-14T08:00:00Z', cancelled_at: '2026-12-14T10:00:00Z', cancelled_reason: 'Sick' });
    expect(h.map((e) => e.kind)).toEqual(['cancelled', 'reminder', 'confirmation', 'booked']);
    expect(h[0].label).toBe('Cancelled — Sick');
    expect(h[2].label).toContain('erik@example.se');
  });

  it('a booking with no mail sent is only booked', () => {
    expect(bookingHistory(base).map((e) => e.kind)).toEqual(['booked']);
  });

  it('no-show only for a past confirmed booking', () => {
    const now = new Date('2026-12-15T12:00:00Z');
    expect(canMarkNoShow({ status: 'confirmed', start_time: '2026-12-15T09:00:00Z' }, now)).toBe(true);
    expect(canMarkNoShow({ status: 'confirmed', start_time: '2026-12-16T09:00:00Z' }, now)).toBe(false);
    expect(canMarkNoShow({ status: 'pending', start_time: '2026-12-15T09:00:00Z' }, now)).toBe(false);
  });
});

describe('the index behind the Agents section', () => {
  it('is partial on input->>booking_id', () => {
    expect(read('supabase/migrations/20261215160002_agentens-arbete-pa-en-bokning.sql')).toMatch(/agent_activity_input_booking_id_idx[\s\S]*input->>'booking_id'/);
  });
});
