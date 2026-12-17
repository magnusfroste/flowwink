import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { getServiceClient } from '../_shared/supabase-clients.ts';
import { requireServiceOrModule } from '../_shared/edge-auth.ts';

/**
 * comms-send — the transactional-comms cluster (edge-surface refactor B2).
 *
 * Replaces eleven standalone functions that all shared one shape — fetch data,
 * render a template, send via the email lib: send-booking-confirmation,
 * send-order-confirmation, send-invoice-email, send-quote-email,
 * send-contact-email, send-return-confirmation, send-webinar-reminders,
 * send-booking-reminders, send-calendar-reminders, csat-dispatch, survey-send.
 *
 * Each former function's serve() body lives VERBATIM as ./[kind].ts — this
 * file only picks the handler and enforces the auth profile each function had:
 *
 *   - Most were deployed --no-verify-jwt (public checkout/booking flows, cron
 *     POSTs). comms-send is therefore deployed --no-verify-jwt too.
 *   - invoice_email, return_confirmation and csat_dispatch were JWT-gated
 *     (verify_jwt=true). They get an equivalent in-body gate here
 *     (service key or admin JWT) so consolidation NEVER widens access.
 *   - survey_send carries its own in-body gate inside its handler, unchanged.
 *
 * kind is read from ?kind=, from body.kind, or derived from the _skill field
 * agent-execute's edge: dispatch injects (so skill seeds flip to
 * edge:comms-send with zero agent-facing change).
 */

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version",
};

import { handler as bookingConfirmation } from './booking_confirmation.ts';
import { handler as orderConfirmation } from './order_confirmation.ts';
import { handler as invoiceEmail } from './invoice_email.ts';
import { handler as invoiceReminders, paymentReminders } from './invoice_reminders.ts';
import { handler as ticketUpdate } from './ticket_update.ts';
import { handler as serviceDelivered } from './service_delivered.ts';
import { handler as quoteEmail } from './quote_email.ts';
import { handler as contractEmail } from './contract_email.ts';
import { handler as contactEmail } from './contact_email.ts';
import { handler as returnConfirmation } from './return_confirmation.ts';
import { handler as webinarReminders } from './webinar_reminders.ts';
import { handler as bookingReminders } from './booking_reminders.ts';
import { handler as calendarReminders } from './calendar_reminders.ts';
import { handler as csatDispatch } from './csat_dispatch.ts';
import { handler as surveySend } from './survey_send.ts';
import { handler as meetingPollInvite } from './meeting_poll_invite.ts';
import { handler as meetingPollConfirmation } from './meeting_poll_confirmation.ts';
import { invitationHandler as interviewInvitation, confirmationHandler as interviewConfirmation, bookedHandler as interviewBooked } from './interview_mail.ts';

const HANDLERS: Record<string, (req: Request) => Promise<Response>> = {
  booking_confirmation: bookingConfirmation,
  order_confirmation: orderConfirmation,
  invoice_email: invoiceEmail,
  invoice_reminders: invoiceReminders,
  payment_reminders: paymentReminders,
  ticket_update: ticketUpdate,
  service_delivered: serviceDelivered,
  quote_email: quoteEmail,
  contract_email: contractEmail,
  contact_email: contactEmail,
  return_confirmation: returnConfirmation,
  webinar_reminders: webinarReminders,
  booking_reminders: bookingReminders,
  calendar_reminders: calendarReminders,
  csat_dispatch: csatDispatch,
  survey_send: surveySend,
  meeting_poll_invite: meetingPollInvite,
  meeting_poll_confirmation: meetingPollConfirmation,
  interview_invitation: interviewInvitation,
  interview_confirmation: interviewConfirmation,
  // Public: the holder of /interview/<token>; the recipient comes from the record.
  interview_booked: interviewBooked,
};

// Kinds whose standalone function was JWT-gated (verify_jwt=true). They keep
// equivalent protection via an in-body gate — since #102 per the kind's OWNING
// module (service key, admin, or a role granted the module in
// role_module_access), so e.g. an accounting-role user can send an invoice
// email without the admin role. The matrix is the only dial.
const GATED_MODULE: Record<string, string> = {
  invoice_email: 'invoicing',
  // The sweep that reminds an agreement's customers: the agreement's people, or the morning automation.
  invoice_reminders: 'contracts',
  // The same sweep for the invoices of no agreement, on the business's plan: the invoicing people, or the morning automation.
  payment_reminders: 'invoicing',
  // The customer's mail about a case is staff's to send (or an automation's, via the service key).
  ticket_update: 'tickets',
  // The customer's word that a service is delivered: the service's people, or the automation on subscription.delivered.
  service_delivered: 'subscriptions',
  return_confirmation: 'returns',
  csat_dispatch: 'surveys',
  // The poll tables and list_meeting_polls share this wall: the booking module.
  meeting_poll_invite: 'bookings',
  meeting_poll_confirmation: 'bookings',
  // The candidate's mail is the recruiter's to send (or an agent's, via the service key).
  interview_invitation: 'recruitment',
  interview_confirmation: 'recruitment',
};

// Skill-name → kind, for calls arriving through agent-execute's edge: dispatch.
const SKILL_TO_KIND: Record<string, string> = {
  send_webinar_reminders: 'webinar_reminders',
  send_booking_reminders: 'booking_reminders',
  send_booking_confirmation: 'booking_confirmation',
  send_ticket_update: 'ticket_update',
  send_service_delivered: 'service_delivered',
  send_contract_invoice: 'invoice_email',
  send_contract_invoice_reminders: 'invoice_reminders',
  send_dunning_reminders: 'payment_reminders',
  send_survey: 'survey_send',
  send_due_surveys: 'survey_send',
  invite_candidate_to_interview: 'interview_invitation',
  send_interview_confirmation: 'interview_confirmation',
};

serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response(null, { headers: corsHeaders });

  let kind = new URL(req.url).searchParams.get('kind') ?? '';
  let bodyText: string | null = null;

  if (!kind && req.method === 'POST') {
    // The body can only be read once — read it here, then hand the handler a
    // reconstructed Request carrying the same bytes.
    bodyText = await req.text();
    try {
      const parsed = JSON.parse(bodyText || '{}');
      kind = parsed?.kind ?? SKILL_TO_KIND[parsed?._skill] ?? '';
    } catch { /* not JSON — kind stays empty */ }
  }

  const handler = HANDLERS[kind];
  if (!handler) {
    return new Response(
      JSON.stringify({ error: `Unknown comms kind '${kind || '(none)'}'. Use one of: ${Object.keys(HANDLERS).join(', ')}.` }),
      { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } },
    );
  }

  if (GATED_MODULE[kind]) {
    const auth = await requireServiceOrModule(req, getServiceClient(), GATED_MODULE[kind]);
    if (!auth.authorized) {
      return new Response(JSON.stringify({
        error: `Forbidden: "${kind}" requires the "${GATED_MODULE[kind]}" module — an admin can grant it to your role under Users → Role Permissions`,
      }), {
        status: 403, headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }
  }

  const delegated = bodyText === null
    ? req
    : new Request(req.url, { method: req.method, headers: req.headers, body: bodyText });

  return handler(delegated);
});
