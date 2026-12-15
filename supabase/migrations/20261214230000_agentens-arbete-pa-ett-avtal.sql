-- What the agents did with one agreement (2026-12-14). The contract page's
-- Activity panel lists the agent calls whose arguments named the contract
-- (`agent_activity.input->>'contract_id'`), as the contact's, the deal's,
-- the quote's and the invoice's do. The partial index holds only the rows
-- that name a contract, so opening one never walks the whole journal.

CREATE INDEX IF NOT EXISTS agent_activity_input_contract_id_idx
  ON public.agent_activity ((input->>'contract_id'), created_at DESC)
  WHERE (input->>'contract_id') IS NOT NULL;
