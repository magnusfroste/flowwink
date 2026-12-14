-- What the agents did with one deal (2026-12-14). The deal page's Activity
-- panel lists the agent calls whose arguments named the deal
-- (`agent_activity.input->>'deal_id'`), as the contact's does for
-- `lead_id` (20261214140000). The partial index holds only the rows that
-- name a deal, so opening a deal never walks the whole journal.

CREATE INDEX IF NOT EXISTS agent_activity_input_deal_id_idx
  ON public.agent_activity ((input->>'deal_id'), created_at DESC)
  WHERE (input->>'deal_id') IS NOT NULL;
