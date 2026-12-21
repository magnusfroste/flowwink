-- A person steers this agent (2026-12-21).
--
-- The task thread keeps one agent comment per task per day (comment_on_task,
-- ALREADY_NUDGED_TODAY) — the rule that stopped FlowPilot's 48 unanswered
-- comments on optic. A gateway agent is always unattended to the platform: it
-- sees a key, not who is behind it. So Peter, who updates his tasks THROUGH
-- Hermes, got the heartbeat's limit: one update per task per day.
--
-- The narrow way out: a person marks the KEY as steered by them. Such a key is
-- let past the once-a-day rule, nothing else — an unanswered question still
-- stands, and the key stays unattended for every other gate (a high-stakes
-- write still waits for approval). The mark is a person's: no skill writes it,
-- and the function refuses the service role, so an agent cannot mark itself.

ALTER TABLE public.api_keys
  ADD COLUMN IF NOT EXISTS person_steered boolean NOT NULL DEFAULT false;

COMMENT ON COLUMN public.api_keys.person_steered IS
  'A person steers the agent holding this key: comment_on_task does not hold it to one comment per task per day. Nothing else changes — still unattended for approvals. Set only by a person (set_api_key_person_steered).';

CREATE OR REPLACE FUNCTION public.set_api_key_person_steered(p_key_id uuid, p_on boolean)
RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $$
DECLARE
  v_key public.api_keys;
BEGIN
  -- A person's decision, deliberately: the service role is the gateway and
  -- every agent, and an agent must not mark its own key.
  IF auth.role() = 'service_role' THEN
    RAISE EXCEPTION 'An agent cannot mark who steers it — a person sets this under Developer → MCP Keys';
  END IF;
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Only a signed-in person can mark who steers an agent';
  END IF;
  SELECT * INTO v_key FROM api_keys WHERE id = p_key_id;
  IF NOT FOUND THEN RAISE EXCEPTION 'key_not_found'; END IF;
  IF NOT (
    v_key.created_by = auth.uid()
    OR EXISTS (SELECT 1 FROM a2a_peers p WHERE p.api_key_id = p_key_id AND p.owner_user_id = auth.uid())
    OR can_access_module(auth.uid(), 'federation')
  ) THEN
    RAISE EXCEPTION 'Only the key''s creator, the agent''s owner or someone granted the Agents (federation) module can change this';
  END IF;
  UPDATE api_keys SET person_steered = COALESCE(p_on, false) WHERE id = p_key_id;
  RETURN jsonb_build_object('success', true, 'key_id', p_key_id, 'name', v_key.name, 'person_steered', COALESCE(p_on, false));
END $$;
REVOKE ALL ON FUNCTION public.set_api_key_person_steered(uuid, boolean) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.set_api_key_person_steered(uuid, boolean) TO authenticated;
