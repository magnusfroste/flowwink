-- Delivery fields in the customer's language (2026-12-20).
--
-- A delivery field's label and choices are the product's text, like its name
-- and description: written once in the product's language and translated into
-- overlays (units product.delivery_field.<key> and .option.<n>, see
-- translation-units.ts). The portal shows them in the customer's language, so
-- my_service_facts now answers the product, its language and each field's key
-- and choices beside the label it was written with.
--
-- And a key derived from a label keeps its first letter: "Överlämningspunkt"
-- became "verlamningspunkt" because å/ä/ö were mapped before the label was
-- lower-cased. Idempotent.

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
      btrim(regexp_replace(translate(lower(f->>'label'), 'åäöéü', 'aaoeu'), '[^a-z0-9]+', '_', 'g'), '_'));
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

-- Per service of the signed-in customer: the fields marked customer_visible
-- that have a value, with what the portal needs to show them in the customer's
-- language (the product, its language, each field's key and choices).
CREATE OR REPLACE FUNCTION public.my_service_facts()
RETURNS jsonb
LANGUAGE sql STABLE SECURITY DEFINER
SET search_path TO 'public'
AS $$
  SELECT COALESCE(jsonb_agg(jsonb_build_object(
           'subscription_id', s.id,
           'product_id', p.id,
           'product_locale', p.locale,
           'fields', x.fields)), '[]'::jsonb)
    FROM public.subscriptions s
    JOIN public.products p ON p.id = s.product_id
    JOIN public.service_delivery_facts d ON d.subscription_id = s.id
    CROSS JOIN LATERAL (
      SELECT jsonb_agg(jsonb_build_object(
               'key', f->>'key',
               'label', f->>'label',
               'type', f->>'type',
               'value', d.facts->>(f->>'key'))
             || CASE WHEN f ? 'options' THEN jsonb_build_object('options', f->'options') ELSE '{}'::jsonb END
             ORDER BY n) AS fields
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

-- Proof: a key from a label that starts with a capital Å/Ä/Ö keeps its letter.
DO $$
DECLARE
  v jsonb;
BEGIN
  v := public._normalize_delivery_fields('[{"label":"Överlämningspunkt"},{"label":"Ägarens nät"}]');
  IF v->0->>'key' <> 'overlamningspunkt' OR v->1->>'key' <> 'agarens_nat' THEN
    RAISE EXCEPTION 'delivery fields proof: a capital Å/Ä/Ö was dropped from the key: %', v;
  END IF;
END;
$$;
