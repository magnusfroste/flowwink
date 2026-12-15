-- What the agents did with one order (2026-12-15). The order page's Activity
-- panel lists the agent calls whose arguments named the order
-- (`agent_activity.input->>'order_id'`), as the contact's, the deal's, the
-- quote's, the invoice's, the agreement's, the company's and the case's do.
-- The partial index holds only the rows that name an order, so opening one
-- never walks the whole journal.

CREATE INDEX IF NOT EXISTS agent_activity_input_order_id_idx
  ON public.agent_activity ((input->>'order_id'), created_at DESC)
  WHERE (input->>'order_id') IS NOT NULL;
