-- What the agents did with one contact (2026-12-14). The contact page's
-- Activity panel lists the agent calls whose arguments named the contact
-- (`agent_activity.input->>'lead_id'`), read as the person through the
-- table's own policy (staff read the rows of the modules their role is
-- granted, 20261111090000). Without an index that is a walk through the whole
-- journal for every contact opened; the partial index holds only the rows that
-- name a contact.

CREATE INDEX IF NOT EXISTS agent_activity_input_lead_id_idx
  ON public.agent_activity ((input->>'lead_id'), created_at DESC)
  WHERE (input->>'lead_id') IS NOT NULL;
