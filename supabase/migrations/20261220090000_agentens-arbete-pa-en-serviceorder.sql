-- What the agents did with one service order (2026-12-20). The order's page
-- (/admin/field-service/:id) lists, in its Activity panel, the agent calls
-- that named it: `p_order_id` (SLA, packages, recurrence, links) or `id` on
-- manage_service_order, where an `id` means nothing without the skill's name.
-- Each shape has a partial index, so opening an order never walks the
-- whole journal.

CREATE INDEX IF NOT EXISTS agent_activity_input_p_order_id_idx
  ON public.agent_activity ((input->>'p_order_id'), created_at DESC)
  WHERE (input->>'p_order_id') IS NOT NULL;

CREATE INDEX IF NOT EXISTS agent_activity_service_order_id_idx
  ON public.agent_activity ((input->>'id'), created_at DESC)
  WHERE skill_name = 'manage_service_order' AND (input->>'id') IS NOT NULL;
