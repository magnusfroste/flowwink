-- What the agents did with one booking (2026-12-15). The booking page's
-- Activity panel lists the agent calls whose arguments named the booking
-- (`agent_activity.input->>'booking_id'`), as the contact's, the deal's, the
-- quote's, the invoice's, the agreement's, the company's, the case's and the
-- order's do. The partial index holds only the rows that name a booking, so
-- opening one never walks the whole journal.

CREATE INDEX IF NOT EXISTS agent_activity_input_booking_id_idx
  ON public.agent_activity ((input->>'booking_id'), created_at DESC)
  WHERE (input->>'booking_id') IS NOT NULL;
