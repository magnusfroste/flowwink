-- What the agents did with one service and one product (2026-12-19). The
-- service's page (/admin/subscriptions/:id) and the product's
-- (/admin/products/:id) list, in their Activity panel, the agent calls whose
-- arguments named them (`agent_activity.input->>'subscription_id'` /
-- `'product_id'`), as the contact's, the booking's and the return's do. The
-- partial indexes hold only the rows that name one, so opening a page never
-- walks the whole journal.

CREATE INDEX IF NOT EXISTS agent_activity_input_subscription_id_idx
  ON public.agent_activity ((input->>'subscription_id'), created_at DESC)
  WHERE (input->>'subscription_id') IS NOT NULL;

CREATE INDEX IF NOT EXISTS agent_activity_input_product_id_idx
  ON public.agent_activity ((input->>'product_id'), created_at DESC)
  WHERE (input->>'product_id') IS NOT NULL;
