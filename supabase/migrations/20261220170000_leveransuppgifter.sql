-- Leveransuppgifter: what a delivery of a product carries.
--
-- Optic (2026-12-20): a product says what it is and what the buyer chooses
-- (variants), but not what each delivery of it holds — an internet access has
-- an assigned IP, a gateway, a subnet, DNS servers, a hand-over point. Those
-- are not the product's: they are this customer's. So:
--
--   · products.delivery_fields — the product manager's schema: which fields a
--     delivery of the product has, [{key, label, type, options, known_at,
--     required, customer_visible}]. type: text | number | date | ip | choice;
--     known_at: order (known when sold — a site's address) | delivery (set when
--     delivered — the IP). Checked on write, defaults filled in.
--   · service_delivery_facts — one row per service (subscription): the values,
--     {key: value}. Written by set_service_delivery_facts, which knows the
--     product's schema and refuses a key it does not have or a value of the
--     wrong kind. Read by service_delivery_facts (staff) and my_service_facts
--     (the customer: only the fields marked customer_visible, only their own).
--   · A service is not delivered while a required field is empty: the row's
--     rule (provisioning → active), whoever marks it delivered.
--
-- FlowWink is not network documentation nor provisioning: it holds the
-- customer's picture of the delivery. No line here names a product. Idempotent.
-- ============================================================================

-- ── 1. The schema on the product ────────────────────────────────────────────
ALTER TABLE public.products ADD COLUMN IF NOT EXISTS delivery_fields jsonb NOT NULL DEFAULT '[]'::jsonb;
COMMENT ON COLUMN public.products.delivery_fields IS
  'What each delivery of the product carries: [{key, label, type text|number|date|ip|choice, options, known_at order|delivery, required, customer_visible}]. Values live on the service (service_delivery_facts).';

-- The fields, checked and with their defaults; raises on the first problem.
CREATE OR REPLACE FUNCTION public._normalize_delivery_fields(p_fields jsonb)
RETURNS jsonb
LANGUAGE plpgsql IMMUTABLE
SET search_path TO 'public'
AS $$
DECLARE
  f jsonb;
  v_out jsonb := '[]'::jsonb;
  v_keys text[] := '{}';
  v_key text;
  v_type text;
  v_known text;
BEGIN
  IF p_fields IS NULL OR p_fields = 'null'::jsonb THEN RETURN '[]'::jsonb; END IF;
  IF jsonb_typeof(p_fields) <> 'array' THEN
    RAISE EXCEPTION 'delivery_fields is a list of fields, e.g. [{"key":"ip_address","label":"IP address","type":"ip"}]';
  END IF;
  FOR f IN SELECT * FROM jsonb_array_elements(p_fields) LOOP
    IF jsonb_typeof(f) <> 'object' THEN
      RAISE EXCEPTION 'Each delivery field is an object with key and label';
    END IF;
    IF NULLIF(btrim(f->>'label'), '') IS NULL THEN
      RAISE EXCEPTION 'A delivery field needs a label';
    END IF;
    -- The key is the label's when none is given: "IP address" → ip_address.
    v_key := COALESCE(NULLIF(btrim(f->>'key'), ''),
      btrim(regexp_replace(lower(translate(f->>'label', 'åäöéü', 'aaoeu')), '[^a-z0-9]+', '_', 'g'), '_'));
    IF v_key !~ '^[a-z][a-z0-9_]{0,39}$' THEN
      RAISE EXCEPTION 'Delivery field key "%" must start with a letter and hold only a-z, 0-9 and _ (at most 40)', v_key;
    END IF;
    IF v_key = ANY(v_keys) THEN
      RAISE EXCEPTION 'Delivery field key "%" is used twice', v_key;
    END IF;
    v_keys := v_keys || v_key;
    v_type := COALESCE(NULLIF(lower(btrim(f->>'type')), ''), 'text');
    IF v_type NOT IN ('text', 'number', 'date', 'ip', 'choice') THEN
      RAISE EXCEPTION 'Delivery field "%": type is text, number, date, ip or choice — not %', v_key, v_type;
    END IF;
    IF v_type = 'choice' AND (jsonb_typeof(f->'options') IS DISTINCT FROM 'array' OR jsonb_array_length(f->'options') = 0) THEN
      RAISE EXCEPTION 'Delivery field "%" is a choice and needs options, e.g. ["Fibre","Copper"]', v_key;
    END IF;
    v_known := COALESCE(NULLIF(lower(btrim(f->>'known_at')), ''), 'delivery');
    IF v_known NOT IN ('order', 'delivery') THEN
      RAISE EXCEPTION 'Delivery field "%": known_at is order or delivery — not %', v_key, v_known;
    END IF;
    v_out := v_out || jsonb_build_array(jsonb_build_object(
      'key', v_key,
      'label', btrim(f->>'label'),
      'type', v_type,
      'known_at', v_known,
      'required', COALESCE((f->>'required')::boolean, false),
      'customer_visible', COALESCE((f->>'customer_visible')::boolean, false))
      || CASE WHEN v_type = 'choice' THEN jsonb_build_object('options', f->'options') ELSE '{}'::jsonb END);
  END LOOP;
  RETURN v_out;
END;
$$;

CREATE OR REPLACE FUNCTION public.products_delivery_fields_are_checked()
RETURNS trigger
LANGUAGE plpgsql
SET search_path TO 'public'
AS $$
BEGIN
  NEW.delivery_fields := public._normalize_delivery_fields(NEW.delivery_fields);
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS products_delivery_fields_are_checked ON public.products;
CREATE TRIGGER products_delivery_fields_are_checked
  BEFORE INSERT OR UPDATE OF delivery_fields ON public.products
  FOR EACH ROW EXECUTE FUNCTION public.products_delivery_fields_are_checked();

-- ── 2. The values on the service ────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS public.service_delivery_facts (
  subscription_id uuid PRIMARY KEY REFERENCES public.subscriptions(id) ON DELETE CASCADE,
  facts jsonb NOT NULL DEFAULT '{}'::jsonb,
  updated_at timestamptz NOT NULL DEFAULT now(),
  updated_by uuid
);
COMMENT ON TABLE public.service_delivery_facts IS
  'The values of a delivered service''s fields ({key: value}), by its product''s delivery_fields. Written through set_service_delivery_facts.';

ALTER TABLE public.service_delivery_facts ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Subscriptions staff manage delivery facts" ON public.service_delivery_facts;
CREATE POLICY "Subscriptions staff manage delivery facts" ON public.service_delivery_facts
  FOR ALL TO authenticated
  USING (public.can_access_module(auth.uid(), 'subscriptions'))
  WITH CHECK (public.can_access_module(auth.uid(), 'subscriptions'));

-- The service's fields, each with its value, and what delivery still waits for.
CREATE OR REPLACE FUNCTION public._service_delivery_view(p_subscription_id uuid)
RETURNS jsonb
LANGUAGE sql STABLE
SET search_path TO 'public'
AS $$
  SELECT jsonb_build_object(
    'subscription_id', s.id,
    'product_id', s.product_id,
    'product_name', COALESCE(p.name, s.product_name),
    'fields', COALESCE((
      SELECT jsonb_agg(f || jsonb_build_object('value', d.facts->(f->>'key')) ORDER BY n)
        FROM jsonb_array_elements(COALESCE(p.delivery_fields, '[]'::jsonb)) WITH ORDINALITY AS e(f, n)), '[]'::jsonb),
    'missing_for_delivery', COALESCE((
      SELECT jsonb_agg(f->>'key' ORDER BY n)
        FROM jsonb_array_elements(COALESCE(p.delivery_fields, '[]'::jsonb)) WITH ORDINALITY AS e(f, n)
       WHERE (f->>'required')::boolean
         AND NULLIF(btrim(COALESCE(d.facts->>(f->>'key'), '')), '') IS NULL), '[]'::jsonb),
    -- A value whose field the product no longer has is kept, and named.
    'no_longer_on_product', COALESCE((
      SELECT jsonb_object_agg(k, v) FROM jsonb_each(COALESCE(d.facts, '{}'::jsonb)) AS x(k, v)
       WHERE NOT EXISTS (SELECT 1 FROM jsonb_array_elements(COALESCE(p.delivery_fields, '[]'::jsonb)) f WHERE f->>'key' = k)), '{}'::jsonb),
    'updated_at', d.updated_at)
  FROM public.subscriptions s
  LEFT JOIN public.products p ON p.id = s.product_id
  LEFT JOIN public.service_delivery_facts d ON d.subscription_id = s.id
  WHERE s.id = p_subscription_id;
$$;
REVOKE ALL ON FUNCTION public._service_delivery_view(uuid) FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public.service_delivery_facts(p_subscription_id uuid)
RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER
SET search_path TO 'public'
AS $$
DECLARE
  v jsonb;
BEGIN
  IF NOT (auth.role() = 'service_role' OR public.can_view_module(auth.uid(), 'subscriptions')) THEN
    RAISE EXCEPTION 'Requires the subscriptions module — an admin can grant it under Users → Role Permissions' USING ERRCODE = '42501';
  END IF;
  v := public._service_delivery_view(p_subscription_id);
  IF v IS NULL THEN
    RETURN jsonb_build_object('found', false, 'error', format('No service with id %s', p_subscription_id));
  END IF;
  RETURN v;
END;
$$;
REVOKE ALL ON FUNCTION public.service_delivery_facts(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.service_delivery_facts(uuid) TO authenticated, service_role;

-- Fill in (merge) a service's values. An empty value clears its field.
CREATE OR REPLACE FUNCTION public.set_service_delivery_facts(p_subscription_id uuid, p_facts jsonb)
RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER
SET search_path TO 'public'
AS $$
DECLARE
  v_fields jsonb;
  v_current jsonb;
  f jsonb;
  k text;
  v jsonb;
  v_text text;
BEGIN
  IF NOT (auth.role() = 'service_role' OR public.can_access_module(auth.uid(), 'subscriptions')) THEN
    RAISE EXCEPTION 'Requires the subscriptions module — an admin can grant it under Users → Role Permissions' USING ERRCODE = '42501';
  END IF;
  IF p_facts IS NULL OR jsonb_typeof(p_facts) <> 'object' THEN
    RAISE EXCEPTION 'p_facts is an object of field key → value, e.g. {"ip_address":"192.0.2.10"}';
  END IF;

  SELECT COALESCE(p.delivery_fields, '[]'::jsonb) INTO v_fields
    FROM public.subscriptions s LEFT JOIN public.products p ON p.id = s.product_id
   WHERE s.id = p_subscription_id;
  IF NOT FOUND THEN
    RETURN jsonb_build_object('found', false, 'error', format('No service with id %s', p_subscription_id));
  END IF;

  SELECT facts INTO v_current FROM public.service_delivery_facts WHERE subscription_id = p_subscription_id FOR UPDATE;
  v_current := COALESCE(v_current, '{}'::jsonb);

  FOR k, v IN SELECT * FROM jsonb_each(p_facts) LOOP
    SELECT e INTO f FROM jsonb_array_elements(v_fields) e WHERE e->>'key' = k;
    IF f IS NULL THEN
      RAISE EXCEPTION 'The product of this service has no delivery field "%". Its fields: %', k,
        COALESCE((SELECT string_agg(e->>'key', ', ') FROM jsonb_array_elements(v_fields) e), 'none — define them on the product (delivery_fields)');
    END IF;
    v_text := CASE WHEN jsonb_typeof(v) = 'string' THEN btrim(v #>> '{}') WHEN jsonb_typeof(v) = 'null' THEN NULL ELSE v::text END;
    IF NULLIF(v_text, '') IS NULL THEN
      v_current := v_current - k;
      CONTINUE;
    END IF;
    CASE f->>'type'
      WHEN 'number' THEN
        BEGIN PERFORM v_text::numeric;
        EXCEPTION WHEN others THEN RAISE EXCEPTION '"%" (%) is a number, not "%"', f->>'label', k, v_text; END;
      WHEN 'date' THEN
        BEGIN PERFORM v_text::date;
        EXCEPTION WHEN others THEN RAISE EXCEPTION '"%" (%) is a date (YYYY-MM-DD), not "%"', f->>'label', k, v_text; END;
      WHEN 'ip' THEN
        -- One address or network, or several separated by commas (DNS servers).
        BEGIN PERFORM btrim(x)::inet FROM unnest(string_to_array(v_text, ',')) x;
        EXCEPTION WHEN others THEN RAISE EXCEPTION '"%" (%) is an IP address or network, not "%"', f->>'label', k, v_text; END;
      WHEN 'choice' THEN
        IF NOT EXISTS (SELECT 1 FROM jsonb_array_elements_text(f->'options') o WHERE o = v_text) THEN
          RAISE EXCEPTION '"%" (%) is one of %, not "%"', f->>'label', k, f->'options', v_text;
        END IF;
      ELSE NULL;
    END CASE;
    v_current := v_current || jsonb_build_object(k, v_text);
  END LOOP;

  INSERT INTO public.service_delivery_facts (subscription_id, facts, updated_at, updated_by)
  VALUES (p_subscription_id, v_current, now(), auth.uid())
  ON CONFLICT (subscription_id) DO UPDATE
    SET facts = EXCLUDED.facts, updated_at = now(), updated_by = auth.uid();

  RETURN public._service_delivery_view(p_subscription_id);
END;
$$;
REVOKE ALL ON FUNCTION public.set_service_delivery_facts(uuid, jsonb) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.set_service_delivery_facts(uuid, jsonb) TO authenticated, service_role;

-- ── 3. Not delivered while a required field is empty ────────────────────────
CREATE OR REPLACE FUNCTION public.service_is_delivered_with_its_facts()
RETURNS trigger
LANGUAGE plpgsql
SET search_path TO 'public'
AS $$
DECLARE
  v_missing text;
BEGIN
  IF OLD.status::text = 'provisioning' AND NEW.status::text <> 'provisioning' AND NEW.status::text NOT IN ('canceled', 'incomplete_expired') THEN
    SELECT string_agg(f->>'label', ', ' ORDER BY n) INTO v_missing
      FROM public.products p
      CROSS JOIN LATERAL jsonb_array_elements(p.delivery_fields) WITH ORDINALITY AS e(f, n)
      LEFT JOIN public.service_delivery_facts d ON d.subscription_id = NEW.id
     WHERE p.id = NEW.product_id
       AND (f->>'required')::boolean
       AND NULLIF(btrim(COALESCE(d.facts->>(f->>'key'), '')), '') IS NULL;
    IF v_missing IS NOT NULL THEN
      RAISE EXCEPTION 'The service cannot be delivered before its delivery details are filled in: %. Fill them in on the service (set_service_delivery_facts), then mark it delivered.', v_missing;
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS service_is_delivered_with_its_facts ON public.subscriptions;
CREATE TRIGGER service_is_delivered_with_its_facts
  BEFORE UPDATE OF status ON public.subscriptions
  FOR EACH ROW EXECUTE FUNCTION public.service_is_delivered_with_its_facts();

-- ── 4. The customer sees what is theirs to see ──────────────────────────────
-- Per service of the signed-in customer: the fields the product manager marked
-- customer_visible that have a value. The same ownership rule as their
-- subscriptions (portal_email()).
CREATE OR REPLACE FUNCTION public.my_service_facts()
RETURNS jsonb
LANGUAGE sql STABLE SECURITY DEFINER
SET search_path TO 'public'
AS $$
  SELECT COALESCE(jsonb_agg(jsonb_build_object('subscription_id', s.id, 'fields', x.fields)), '[]'::jsonb)
    FROM public.subscriptions s
    JOIN public.products p ON p.id = s.product_id
    JOIN public.service_delivery_facts d ON d.subscription_id = s.id
    CROSS JOIN LATERAL (
      SELECT jsonb_agg(jsonb_build_object('label', f->>'label', 'type', f->>'type', 'value', d.facts->>(f->>'key')) ORDER BY n) AS fields
        FROM jsonb_array_elements(p.delivery_fields) WITH ORDINALITY AS e(f, n)
       WHERE (f->>'customer_visible')::boolean
         AND NULLIF(btrim(COALESCE(d.facts->>(f->>'key'), '')), '') IS NOT NULL
    ) x
   WHERE public.portal_email() IS NOT NULL
     AND s.customer_email IS NOT NULL
     AND lower(btrim(s.customer_email)) = public.portal_email()
     AND x.fields IS NOT NULL;
$$;
REVOKE ALL ON FUNCTION public.my_service_facts() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.my_service_facts() TO authenticated, service_role;

-- Reads follow the writes (see or manage).
SELECT public.matrix_view_policies();

-- ── 5. Proof ────────────────────────────────────────────────────────────────
DO $$
DECLARE
  v jsonb;
BEGIN
  v := public._normalize_delivery_fields('[{"label":"IP-adress","type":"ip","required":true,"customer_visible":true},{"label":"Access","type":"choice","options":["Fibre"]}]');
  IF jsonb_array_length(v) <> 2 OR v->0->>'key' <> 'ip_adress' OR v->0->>'known_at' <> 'delivery'
     OR (v->1->>'required')::boolean OR v->1->'options' <> '["Fibre"]'::jsonb THEN
    RAISE EXCEPTION 'delivery fields proof: defaults not filled in: %', v;
  END IF;
  BEGIN
    PERFORM public._normalize_delivery_fields('[{"label":"A","type":"colour"}]');
    RAISE EXCEPTION 'delivery fields proof: a wrong type passed';
  EXCEPTION WHEN raise_exception THEN
    IF SQLERRM LIKE 'delivery fields proof%' THEN RAISE; END IF;
  END;
END;
$$;
