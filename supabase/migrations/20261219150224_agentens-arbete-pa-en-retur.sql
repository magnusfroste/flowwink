-- What the agents did with one return (2026-12-17). The return's page lists,
-- in its Activity panel, the agent calls whose arguments named the return
-- (`agent_activity.input->>'return_id'`), as the contact's, the case's and
-- the order's do. The partial index holds only the rows that name a return,
-- so opening one never walks the whole journal.

CREATE INDEX IF NOT EXISTS agent_activity_input_return_id_idx
  ON public.agent_activity ((input->>'return_id'), created_at DESC)
  WHERE (input->>'return_id') IS NOT NULL;
