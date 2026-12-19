-- What the agents did in one project (2026-12-19). The project's page
-- (/admin/projects/:id) lists, in its Activity panel, the agent calls whose
-- arguments named it (`agent_activity.input->>'project_id'`), as the
-- contact's, the booking's and the return's do. The partial index holds only
-- the rows that name one, so opening a page never walks the whole journal.

CREATE INDEX IF NOT EXISTS agent_activity_input_project_id_idx
  ON public.agent_activity ((input->>'project_id'), created_at DESC)
  WHERE (input->>'project_id') IS NOT NULL;
