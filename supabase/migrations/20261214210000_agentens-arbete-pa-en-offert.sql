-- What the agents did with one quote (2026-12-14). The quote page's Activity
-- panel lists the agent calls whose arguments named the quote
-- (`agent_activity.input->>'quote_id'`), as the contact's and the deal's do
-- (20261214140000, 20261214160000). The partial index holds only the rows
-- that name a quote, so opening a quote never walks the whole journal.

CREATE INDEX IF NOT EXISTS agent_activity_input_quote_id_idx
  ON public.agent_activity ((input->>'quote_id'), created_at DESC)
  WHERE (input->>'quote_id') IS NOT NULL;
