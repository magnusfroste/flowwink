-- What the agents did with one support case (2026-12-15). The case page's
-- Activity panel lists the agent calls whose arguments named the case
-- (`agent_activity.input->>'ticket_id'`), as the contact's, the deal's, the
-- quote's, the invoice's, the agreement's and the company's do. The partial
-- index holds only the rows that name a case, so opening one never walks the
-- whole journal.

CREATE INDEX IF NOT EXISTS agent_activity_input_ticket_id_idx
  ON public.agent_activity ((input->>'ticket_id'), created_at DESC)
  WHERE (input->>'ticket_id') IS NOT NULL;
