-- What the agents did with one company (2026-12-15). The company page's
-- Activity panel lists the agent calls whose arguments named the company
-- (`agent_activity.input->>'company_id'`), as the contact's, the deal's,
-- the quote's, the invoice's and the agreement's do. The partial index holds
-- only the rows that name a company, so opening one never walks the whole
-- journal.

CREATE INDEX IF NOT EXISTS agent_activity_input_company_id_idx
  ON public.agent_activity ((input->>'company_id'), created_at DESC)
  WHERE (input->>'company_id') IS NOT NULL;
