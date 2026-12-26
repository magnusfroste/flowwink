-- Ordern bär leveransuppgifterna (2026-12-25).
--
-- A product says what each delivery of it holds (`products.delivery_fields`), and
-- a field says when it is known: `order` (the hand-over point, the site, the model)
-- or `delivery` (the IP address). Genomgången av kedjan på Optic (2026-12-24): the
-- hand-over point is `known_at: order` on Internet Services, nobody asked for it
-- until the delivery, and the Order printed "[Sträcka eller anläggning,
-- överlämningspunkt …]" for a person to type over. Now what is known at the order
-- travels with the line:
--
--   · A line (deal, quote, agreement) may carry `facts` — {key: value} for its
--     product's fields. The deal's lines reach the quote and the agreement whole.
--   · An agreement keeps the facts of its agreed lines in `contracts.line_facts`
--     ({"<line number>": {key: value}}): the line's own, then what was given on
--     create (`line_facts` in the overrides), each value checked by its type.
--   · The Order prints them: `{{service.<key>}}` / `{{line.<key>}}` is the line's
--     value, the field's label in brackets while a required one is empty, "–" for
--     a line whose product has no such field. `{{service.details}}` prints every
--     order field of the line as "Label: value".
--   · The service born from the line starts with them (service_delivery_facts).
--
-- The value rules are one function, `_delivery_fact_checked`, which
-- set_service_delivery_facts now asks too. No line names a product. Idempotent.
-- ============================================================================

ALTER TABLE public.contracts ADD COLUMN IF NOT EXISTS line_facts jsonb NOT NULL DEFAULT '{}'::jsonb;
COMMENT ON COLUMN public.contracts.line_facts IS
  'What is known at the order of each agreed line: {"<line number>": {field key: value}}, by the line product''s delivery_fields. Its services start with them.';

-- ── 1. One rule for a value ─────────────────────────────────────────────────
-- The value as stored (trimmed text), NULL for an empty one, or the refusal in
-- words. The rules set_service_delivery_facts had inline.
CREATE OR REPLACE FUNCTION public._delivery_fact_checked(p_field jsonb, p_value jsonb)
RETURNS text
LANGUAGE plpgsql IMMUTABLE
SET search_path TO 'public'
AS $$
DECLARE
  v_text text := CASE WHEN p_value IS NULL OR jsonb_typeof(p_value) = 'null' THEN NULL
                      WHEN jsonb_typeof(p_value) = 'string' THEN btrim(p_value #>> '{}')
                      ELSE p_value::text END;
BEGIN
  IF NULLIF(v_text, '') IS NULL THEN RETURN NULL; END IF;
  CASE p_field->>'type'
    WHEN 'number' THEN
      BEGIN PERFORM v_text::numeric;
      EXCEPTION WHEN others THEN RAISE EXCEPTION '"%" (%) is a number, not "%"', p_field->>'label', p_field->>'key', v_text; END;
    WHEN 'date' THEN
      BEGIN PERFORM v_text::date;
      EXCEPTION WHEN others THEN RAISE EXCEPTION '"%" (%) is a date (YYYY-MM-DD), not "%"', p_field->>'label', p_field->>'key', v_text; END;
    WHEN 'ip' THEN
      -- One address or network, or several separated by commas (DNS servers).
      BEGIN PERFORM btrim(x)::inet FROM unnest(string_to_array(v_text, ',')) x;
      EXCEPTION WHEN others THEN RAISE EXCEPTION '"%" (%) is an IP address or network, not "%"', p_field->>'label', p_field->>'key', v_text; END;
    WHEN 'choice' THEN
      IF NOT EXISTS (SELECT 1 FROM jsonb_array_elements_text(p_field->'options') o WHERE o = v_text) THEN
        RAISE EXCEPTION '"%" (%) is one of %, not "%"', p_field->>'label', p_field->>'key', p_field->'options', v_text;
      END IF;
    ELSE NULL;
  END CASE;
  RETURN v_text;
END;
$$;
REVOKE ALL ON FUNCTION public._delivery_fact_checked(jsonb, jsonb) FROM PUBLIC, anon, authenticated;

-- The service's setter asks the same rule (its body of 20261220170000 otherwise).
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
    v_text := public._delivery_fact_checked(f, v);
    IF v_text IS NULL THEN
      v_current := v_current - k;
    ELSE
      v_current := v_current || jsonb_build_object(k, v_text);
    END IF;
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

-- A deal line's facts are its product's order fields, each value checked and kept
-- trimmed; an empty one is dropped. Whoever writes the deal.
CREATE OR REPLACE FUNCTION public.deal_line_facts_are_its_products()
RETURNS trigger
LANGUAGE plpgsql SET search_path TO 'public'
AS $$
DECLARE
  v_out jsonb := '[]'::jsonb;
  v_li jsonb;
  v_i int := 0;
  v_fields jsonb;
  v_facts jsonb;
  f jsonb;
  k text;
  v jsonb;
  v_text text;
BEGIN
  IF jsonb_typeof(NEW.line_items) <> 'array'
     OR NOT EXISTS (SELECT 1 FROM jsonb_array_elements(NEW.line_items) e WHERE e ? 'facts') THEN
    RETURN NEW;
  END IF;
  FOR v_li IN SELECT e FROM jsonb_array_elements(NEW.line_items) e LOOP
    v_i := v_i + 1;
    IF v_li ? 'facts' THEN
      IF jsonb_typeof(v_li->'facts') = 'null' THEN
        v_li := v_li - 'facts';
      ELSIF jsonb_typeof(v_li->'facts') <> 'object' THEN
        RAISE EXCEPTION 'Deal line %: facts is an object of field key → value', v_i;
      ELSE
        SELECT COALESCE(jsonb_agg(e) FILTER (WHERE e->>'known_at' = 'order'), '[]'::jsonb) INTO v_fields
          FROM public.products p, jsonb_array_elements(COALESCE(p.delivery_fields, '[]'::jsonb)) e
         WHERE p.id::text = lower(v_li->>'product_id');
        v_facts := '{}'::jsonb;
        FOR k, v IN SELECT * FROM jsonb_each(v_li->'facts') LOOP
          SELECT e INTO f FROM jsonb_array_elements(COALESCE(v_fields, '[]'::jsonb)) e WHERE e->>'key' = k;
          IF f IS NULL THEN
            RAISE EXCEPTION 'Deal line %: its product has no field "%" known at the order. Its fields: %', v_i, k,
              COALESCE((SELECT string_agg(e->>'key', ', ') FROM jsonb_array_elements(COALESCE(v_fields, '[]'::jsonb)) e), 'none');
          END IF;
          v_text := public._delivery_fact_checked(f, v);
          IF v_text IS NOT NULL THEN v_facts := v_facts || jsonb_build_object(k, v_text); END IF;
        END LOOP;
        v_li := CASE WHEN v_facts = '{}'::jsonb THEN v_li - 'facts' ELSE jsonb_set(v_li, '{facts}', v_facts) END;
      END IF;
    END IF;
    v_out := v_out || jsonb_build_array(v_li);
  END LOOP;
  NEW.line_items := v_out;
  RETURN NEW;
END;
$$;
REVOKE ALL ON FUNCTION public.deal_line_facts_are_its_products() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS a_deal_line_facts_are_its_products ON public.deals;
CREATE TRIGGER a_deal_line_facts_are_its_products
  BEFORE INSERT OR UPDATE OF line_items ON public.deals
  FOR EACH ROW EXECUTE FUNCTION public.deal_line_facts_are_its_products();

-- ── 2. What each agreed line knows at the order ─────────────────────────────
-- The facts the lines themselves carry: a quote line its own (the quote's lines
-- are the deal's, copied whole), else the deal's line of the same product, the
-- k-th of that product to the k-th — so a quote of table rows (quote_items) and a
-- quote whose lines were edited keep them. With no quote, the agreement's own
-- lines (a copy of the deal's).
CREATE OR REPLACE FUNCTION public._line_facts_carried(p_quote_id uuid, p_lines jsonb)
RETURNS jsonb
LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public'
AS $$
  WITH quote_json AS (
    SELECT e.n, e.li->'facts' AS facts
      FROM public.quotes q
      CROSS JOIN LATERAL jsonb_array_elements(CASE WHEN jsonb_typeof(q.line_items) = 'array' THEN q.line_items ELSE '[]'::jsonb END)
           WITH ORDINALITY AS e(li, n)
     WHERE q.id = p_quote_id
       AND NOT EXISTS (SELECT 1 FROM public.quote_items qi WHERE qi.quote_id = p_quote_id)
  ), deal_lines AS (
    SELECT lower(e.li->>'product_id') AS product_id, e.li->'facts' AS facts,
           row_number() OVER (PARTITION BY lower(e.li->>'product_id') ORDER BY e.n) AS k
      FROM public.quotes q
      JOIN public.deals d ON d.id = q.deal_id
      CROSS JOIN LATERAL jsonb_array_elements(CASE WHEN jsonb_typeof(d.line_items) = 'array' THEN d.line_items ELSE '[]'::jsonb END)
           WITH ORDINALITY AS e(li, n)
     WHERE q.id = p_quote_id AND e.li->>'product_id' IS NOT NULL
  ), agreed AS (
    SELECT l.n, l.product_id::text AS product_id,
           row_number() OVER (PARTITION BY l.product_id ORDER BY l.n) AS k
      FROM public._quote_agreed_lines(p_quote_id) l
     WHERE p_quote_id IS NOT NULL
  ), from_quote AS (
    SELECT a.n,
           COALESCE(CASE WHEN jsonb_typeof(qj.facts) = 'object' THEN qj.facts END,
                    CASE WHEN jsonb_typeof(dl.facts) = 'object' THEN dl.facts END) AS facts
      FROM agreed a
      LEFT JOIN quote_json qj ON qj.n = a.n
      LEFT JOIN deal_lines dl ON dl.product_id = a.product_id AND dl.k = a.k
  ), own AS (
    SELECT e.n, e.li->'facts' AS facts
      FROM jsonb_array_elements(CASE WHEN jsonb_typeof(p_lines) = 'array' THEN p_lines ELSE '[]'::jsonb END)
           WITH ORDINALITY AS e(li, n)
     WHERE p_quote_id IS NULL
  )
  SELECT COALESCE(jsonb_object_agg(x.n::text, x.facts) FILTER (WHERE jsonb_typeof(x.facts) = 'object'), '{}'::jsonb)
    FROM (SELECT n, facts FROM from_quote UNION ALL SELECT n, facts FROM own) x;
$$;
REVOKE ALL ON FUNCTION public._line_facts_carried(uuid, jsonb) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public._line_facts_carried(uuid, jsonb) TO service_role;

-- {"<n>": {key: value}} for every agreed line whose product has order fields: what
-- the line carries, then what was given, each value checked. A key the line's
-- product has no order field for is refused in words; an empty value is left out.
CREATE OR REPLACE FUNCTION public._agreed_line_facts(p_quote_id uuid, p_lines jsonb, p_given jsonb)
RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO 'public'
AS $$
DECLARE
  v_carried jsonb := public._line_facts_carried(p_quote_id, p_lines);
  v_given jsonb := CASE WHEN jsonb_typeof(p_given) = 'object' THEN p_given ELSE '{}'::jsonb END;
  v_out jsonb := '{}'::jsonb;
  v_line record;
  v_facts jsonb;
  v_merged jsonb;
  f jsonb;
  k text;
  v jsonb;
  v_text text;
  v_key text;
BEGIN
  -- A given line number that is no agreed line is a mistake, said as one.
  FOR v_key IN SELECT jsonb_object_keys(v_given) LOOP
    IF v_key !~ '^[0-9]+$' OR NOT EXISTS (
         SELECT 1 FROM public._quote_agreed_lines(p_quote_id) l WHERE p_quote_id IS NOT NULL AND l.n = v_key::bigint
         UNION ALL
         SELECT 1 FROM public._lines_agreed(p_lines) l WHERE p_quote_id IS NULL AND l.n = v_key::bigint) THEN
      RAISE EXCEPTION 'line_facts is keyed by the agreed line''s number (1, 2 …); there is no line "%"', v_key;
    END IF;
  END LOOP;

  FOR v_line IN
    SELECT l.n, l.product_id, p.name AS product_name,
           COALESCE((SELECT jsonb_agg(e) FROM jsonb_array_elements(COALESCE(p.delivery_fields, '[]'::jsonb)) e
                      WHERE e->>'known_at' = 'order'), '[]'::jsonb) AS fields
      FROM (SELECT * FROM public._quote_agreed_lines(p_quote_id) WHERE p_quote_id IS NOT NULL
            UNION ALL
            SELECT * FROM public._lines_agreed(p_lines) WHERE p_quote_id IS NULL) l
      LEFT JOIN public.products p ON p.id = l.product_id
     ORDER BY l.n
  LOOP
    v_merged := COALESCE(v_carried->(v_line.n::text), '{}'::jsonb) || COALESCE(v_given->(v_line.n::text), '{}'::jsonb);
    IF v_merged = '{}'::jsonb THEN CONTINUE; END IF;
    v_facts := '{}'::jsonb;
    FOR k, v IN SELECT * FROM jsonb_each(v_merged) LOOP
      SELECT e INTO f FROM jsonb_array_elements(v_line.fields) e WHERE e->>'key' = k;
      IF f IS NULL THEN
        RAISE EXCEPTION 'Line % (%) has no field "%" known at the order. Its fields: %', v_line.n,
          COALESCE(v_line.product_name, 'no product'), k,
          COALESCE((SELECT string_agg(e->>'key', ', ') FROM jsonb_array_elements(v_line.fields) e), 'none');
      END IF;
      v_text := public._delivery_fact_checked(f, v);
      IF v_text IS NOT NULL THEN v_facts := v_facts || jsonb_build_object(k, v_text); END IF;
    END LOOP;
    IF v_facts <> '{}'::jsonb THEN v_out := v_out || jsonb_build_object(v_line.n::text, v_facts); END IF;
  END LOOP;
  RETURN v_out;
END;
$$;
REVOKE ALL ON FUNCTION public._agreed_line_facts(uuid, jsonb, jsonb) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public._agreed_line_facts(uuid, jsonb, jsonb) TO service_role;

-- What an agreement's lines know and still lack at the order — the read an agent
-- and the admin ask before the send.
CREATE OR REPLACE FUNCTION public.contract_order_facts(p_contract_id uuid)
RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO 'public'
AS $$
DECLARE
  v_lines jsonb;
BEGIN
  IF NOT (auth.role() = 'service_role' OR public.can_view_module(auth.uid(), 'contracts')) THEN
    RAISE EXCEPTION 'contract_order_facts: not allowed for this caller' USING ERRCODE = 'insufficient_privilege';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.contracts WHERE id = p_contract_id) THEN
    RETURN jsonb_build_object('found', false, 'error', format('No agreement with id %s', p_contract_id));
  END IF;
  SELECT COALESCE(jsonb_agg(jsonb_build_object(
           'line', l.n, 'name', l.name, 'product', p.name,
           'fields', (SELECT jsonb_agg(e || jsonb_build_object('value', c.line_facts->(l.n::text)->>(e->>'key')))
                        FROM jsonb_array_elements(p.delivery_fields) e WHERE e->>'known_at' = 'order'),
           'missing', COALESCE((SELECT jsonb_agg(e->>'key')
                        FROM jsonb_array_elements(p.delivery_fields) e
                       WHERE e->>'known_at' = 'order' AND (e->>'required')::boolean
                         AND NULLIF(c.line_facts->(l.n::text)->>(e->>'key'), '') IS NULL), '[]'::jsonb))
         ORDER BY l.n), '[]'::jsonb)
    INTO v_lines
    FROM public.contracts c
    CROSS JOIN LATERAL public._contract_agreed_lines(c.id) l
    JOIN public.products p ON p.id = l.product_id
   WHERE c.id = p_contract_id
     AND EXISTS (SELECT 1 FROM jsonb_array_elements(COALESCE(p.delivery_fields, '[]'::jsonb)) e WHERE e->>'known_at' = 'order');
  RETURN jsonb_build_object('contract_id', p_contract_id, 'lines', v_lines,
    'complete', NOT EXISTS (SELECT 1 FROM jsonb_array_elements(v_lines) x WHERE jsonb_array_length(x->'missing') > 0));
END;
$$;
REVOKE ALL ON FUNCTION public.contract_order_facts(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.contract_order_facts(uuid) TO authenticated, service_role;

-- ── 3. A template may name a line's fields ──────────────────────────────────
-- The keys any product's delivery fields carry.
CREATE OR REPLACE FUNCTION public._delivery_field_keys()
RETURNS text[]
LANGUAGE sql STABLE
AS $$
  SELECT COALESCE(array_agg(DISTINCT e->>'key'), '{}')
    FROM public.products p, jsonb_array_elements(COALESCE(p.delivery_fields, '[]'::jsonb)) e;
$$;

CREATE OR REPLACE FUNCTION public._contract_template_unrendered_tokens(p_body text)
RETURNS jsonb
LANGUAGE sql STABLE
AS $$
  SELECT COALESCE(jsonb_agg(DISTINCT t[1]), '[]'::jsonb)
  FROM regexp_matches(p_body, '\{\{([^}]+)\}\}', 'g') AS t
  WHERE t[1] !~* '^\s*[#^/]\s*product'
    AND t[1] NOT IN ('counterparty.name','counterparty.email','today',
                     'start_date','end_date','value','currency','title',
                     'counterparty.org_number','counterparty.address','counterparty.contact',
                     'counterparty.phone',
                     'supplier.name','supplier.org_number','supplier.address',
                     'supplier.phone','supplier.email','supplier.signatory',
                     'supplier.contact','supplier.contact_email',
                     'terms_url','site_url','quote.lines',
                     'contract.number','term','billing_interval',
                     'line.number','line.name','line.quantity','line.one_time_fee','line.recurring_fee','line.details',
                     'service.number','service.name','service.quantity','service.one_time_fee','service.recurring_fee','service.details')
    -- A line's field: {{line.<key>}} / {{service.<key>}} for a key some product's delivery fields carry.
    AND NOT (t[1] ~ '^(line|service)\.[a-z][a-z0-9_]*$'
             AND regexp_replace(t[1], '^(line|service)\.', '') = ANY(public._delivery_field_keys()));
$$;

-- ── 4. The rows print them ──────────────────────────────────────────────────
-- The body of 20261217200000, and after the known tokens each row's fields:
-- {{line.<key>}} / {{service.<key>}} and {{line.details}} / {{service.details}}.
CREATE OR REPLACE FUNCTION public._expand_contract_lines(p_body text, p_lines jsonb, p_sv boolean)
RETURNS text
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO 'public'
AS $$
DECLARE
  v_row text;
  v_out text[] := '{}';
  v_l record;
  v_new text;
  v_prefix text;
  v_services boolean;
  v_any_recurring boolean;
  v_amount text := CASE WHEN p_sv THEN '[BELOPP]' ELSE '[AMOUNT]' END;
  v_m text[];
  v_names text[];
  v_has boolean;
  v_on boolean[] := '{}';      -- one per open section: is it in the agreement
  v_scope text[] := '{}';      -- one per open section: the products its rows are ('' = every line)
  v_filter text[];             -- the innermost {{#product}}'s products, NULL outside any
  v_sel jsonb;                 -- the lines in reach, each with its number
  v_key text;
  v_field jsonb;
  v_value text;
  i int;
BEGIN
  IF p_body IS NULL THEN RETURN NULL; END IF;
  FOREACH v_row IN ARRAY string_to_array(p_body, E'\n') LOOP
    v_m := regexp_match(v_row, '^\s*\{\{\s*([#^])\s*product\s+([^}]*)\}\}\s*$', 'i');
    IF v_m IS NOT NULL THEN
      SELECT array_agg(lower(btrim(n))) INTO v_names
        FROM unnest(regexp_split_to_array(v_m[2], '\s*[,|]\s*')) n WHERE btrim(n) <> '';
      v_has := EXISTS (SELECT 1 FROM jsonb_array_elements(COALESCE(p_lines, '[]'::jsonb)) e
                        WHERE lower(btrim(COALESCE(e->>'p', ''))) = ANY(COALESCE(v_names, '{}')));
      v_on := v_on || (CASE WHEN v_m[1] = '#' THEN v_has ELSE NOT v_has END);
      v_scope := v_scope || CASE WHEN v_m[1] = '#' THEN array_to_string(v_names, E'\x1f') ELSE '' END;
      CONTINUE;
    END IF;
    IF v_row ~* '^\s*\{\{\s*/\s*product\s*\}\}\s*$' THEN
      IF cardinality(v_on) > 0 THEN
        v_on := v_on[1:cardinality(v_on) - 1];
        v_scope := v_scope[1:cardinality(v_scope) - 1];
      END IF;
      CONTINUE;
    END IF;
    IF false = ANY(v_on) THEN CONTINUE; END IF;

    IF v_row NOT LIKE '%{{line.%' AND v_row NOT LIKE '%{{service.%' THEN
      v_out := v_out || v_row;
      CONTINUE;
    END IF;

    -- The rows of the innermost section that names products, else every line.
    v_filter := NULL;
    FOR i IN REVERSE cardinality(v_scope)..1 LOOP
      IF v_scope[i] <> '' THEN v_filter := string_to_array(v_scope[i], E'\x1f'); EXIT; END IF;
    END LOOP;
    SELECT jsonb_agg(e.li || jsonb_build_object('n', e.n) ORDER BY e.n) INTO v_sel
      FROM jsonb_array_elements(COALESCE(p_lines, '[]'::jsonb)) WITH ORDINALITY AS e(li, n)
     WHERE v_filter IS NULL OR lower(btrim(COALESCE(e.li->>'p', ''))) = ANY(v_filter);
    v_any_recurring := EXISTS (SELECT 1 FROM jsonb_array_elements(COALESCE(v_sel, '[]'::jsonb)) e WHERE e->>'c' IN ('month', 'year'));
    v_services := v_row LIKE '%{{service.%' AND v_any_recurring;

    FOR v_l IN
      SELECT (e->>'n')::bigint AS n, e->>'name' AS name, (e->>'q')::numeric AS q, (e->>'cents')::bigint AS cents, e->>'c' AS c,
             COALESCE(e->'f', '{}'::jsonb) AS f, COALESCE(e->'fields', '[]'::jsonb) AS fields
        FROM jsonb_array_elements(COALESCE(v_sel, '[]'::jsonb)) AS e
       WHERE NOT v_services OR e->>'c' IN ('month', 'year')
      UNION ALL
      -- Nothing agreed: the row stands once, and says what is missing.
      SELECT 1, NULL, NULL, NULL, NULL, '{}'::jsonb, '[]'::jsonb WHERE COALESCE(jsonb_array_length(v_sel), 0) = 0
      ORDER BY 1
    LOOP
      v_new := v_row;
      FOREACH v_prefix IN ARRAY ARRAY['line', 'service'] LOOP
        v_new := replace(v_new, '{{' || v_prefix || '.number}}', v_l.n::text);
        v_new := replace(v_new, '{{' || v_prefix || '.quantity}}',
          COALESCE(public._fmt_qty_sv(v_l.q), CASE WHEN p_sv THEN '[ANTAL]' ELSE '[QUANTITY]' END));
        v_new := replace(v_new, '{{' || v_prefix || '.one_time_fee}}',
          CASE WHEN v_l.c IS NULL THEN v_amount
               WHEN v_l.c IN ('month', 'year') THEN '–'
               ELSE COALESCE(public._fmt_amount_sv(v_l.cents), v_amount) END);
        v_new := replace(v_new, '{{' || v_prefix || '.recurring_fee}}',
          CASE WHEN v_l.c IS NULL THEN v_amount
               WHEN v_l.c = 'month' THEN COALESCE(public._fmt_amount_sv(v_l.cents) || CASE WHEN p_sv THEN ' per månad' ELSE ' per month' END, v_amount)
               WHEN v_l.c = 'year' THEN COALESCE(public._fmt_amount_sv(v_l.cents) || CASE WHEN p_sv THEN ' per år' ELSE ' per year' END, v_amount)
               ELSE '–' END);
        -- Every order field of the line, "Label: value"; a required one still empty
        -- is its label in brackets, an optional empty one is left out.
        IF position('{{' || v_prefix || '.details}}' in v_new) > 0 THEN
          v_new := replace(v_new, '{{' || v_prefix || '.details}}', COALESCE((
            SELECT string_agg(replace(e->>'label', '|', '\|') || ': ' ||
                     COALESCE(replace(NULLIF(v_l.f->>(e->>'key'), ''), '|', '\|'), '[' || (e->>'label') || ']'), '; ' ORDER BY x.n)
              FROM jsonb_array_elements(v_l.fields) WITH ORDINALITY AS x(e, n)
             WHERE NULLIF(v_l.f->>(e->>'key'), '') IS NOT NULL OR (e->>'required')::boolean), '–'));
        END IF;
        -- One field: the line's value; the label in brackets while a required one
        -- is empty; "–" where the line's product has no such field, or an optional
        -- one is empty. A key no line's product has stays visible, in brackets.
        FOR v_key IN SELECT DISTINCT t[1] FROM regexp_matches(v_new, '\{\{' || v_prefix || '\.([a-z][a-z0-9_]*)\}\}', 'g') AS t LOOP
          IF v_key = 'name' THEN CONTINUE; END IF;
          SELECT e INTO v_field FROM jsonb_array_elements(v_l.fields) e WHERE e->>'key' = v_key;
          v_value := NULLIF(v_l.f->>v_key, '');
          v_new := replace(v_new, '{{' || v_prefix || '.' || v_key || '}}',
            CASE WHEN v_value IS NOT NULL THEN replace(v_value, '|', '\|')
                 WHEN v_field IS NOT NULL AND (v_field->>'required')::boolean THEN '[' || (v_field->>'label') || ']'
                 WHEN v_field IS NOT NULL THEN '–'
                 WHEN EXISTS (SELECT 1 FROM jsonb_array_elements(COALESCE(p_lines, '[]'::jsonb)) l,
                                            jsonb_array_elements(COALESCE(l->'fields', '[]'::jsonb)) e
                               WHERE e->>'key' = v_key) THEN '–'
                 ELSE '[' || v_key || ']' END);
        END LOOP;
        -- The name last: it is free text, and nothing in it is a token. A "|" would end the cell.
        v_new := replace(v_new, '{{' || v_prefix || '.name}}',
          COALESCE(replace(NULLIF(v_l.name, ''), '|', '\|'), CASE WHEN p_sv THEN '[TJÄNST]' ELSE '[SERVICE]' END));
      END LOOP;
      v_out := v_out || v_new;
    END LOOP;
  END LOOP;
  RETURN array_to_string(v_out, E'\n');
END;
$$;
REVOKE ALL ON FUNCTION public._expand_contract_lines(text, jsonb, boolean) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public._expand_contract_lines(text, jsonb, boolean) TO service_role;

-- ── 5. The renderer hands each row its facts ───────────────────────────────
-- The body of 20261217200000; the lines carry `f` and `fields`.
CREATE OR REPLACE FUNCTION public._render_contract_tokens(p_body text, p_ctx jsonb)
RETURNS text
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO 'public'
AS $$
DECLARE
  v_body text;
  -- The agreement's own facts arrive in p_ctx; the supplier's and the site's
  -- are read here, from the one store every other surface reads.
  p_counterparty_name text := p_ctx->>'counterparty_name';
  p_counterparty_email text := p_ctx->>'counterparty_email';
  v_start date := COALESCE(NULLIF(p_ctx->>'start_date', '')::date, public.platform_today());
  v_end date := NULLIF(p_ctx->>'end_date', '')::date;
  v_value bigint := NULLIF(p_ctx->>'value_cents', '')::bigint;
  v_currency text := NULLIF(p_ctx->>'currency', '');
  v_title text := p_ctx->>'title';
  v_number text := NULLIF(p_ctx->>'contract_number', '');
  v_org text := NULLIF(trim(p_ctx->>'org_number'), '');
  v_cp_addr text := NULLIF(trim(p_ctx->>'counterparty_address'), '');
  v_quote_id uuid := CASE WHEN (p_ctx->>'quote_id') ~* '^[0-9a-f-]{36}$'
                          THEN (p_ctx->>'quote_id')::uuid END;
  v_site_url text;
  v_terms_slug text;
  v_profile jsonb;
  v_sup_name text;
  v_sup_org text;
  v_sup_addr text;
  v_sup_phone text;
  v_sup_email text;
  v_sup_signer text;
  v_lines jsonb;
  v_facts jsonb;
  v_seller_name text;
  v_seller_email text;
  v_sv boolean := lower(split_part(COALESCE(NULLIF(trim(p_ctx->>'language'), ''), 'sv'), '-', 1)) = 'sv';
BEGIN
  IF p_body IS NULL THEN RETURN NULL; END IF;

  -- The canonical public URL — the setting FlowPilot and the MCP skills
  -- already use for absolute links.
  SELECT NULLIF(trim(value->>'siteUrl'), ''),
         COALESCE(NULLIF(trim(value->>'termsSlug'), ''), 'terms')
  INTO v_site_url, v_terms_slug
  FROM public.site_settings WHERE key = 'general';
  v_terms_slug := COALESCE(v_terms_slug, 'terms');

  -- ── the supplier's own master data ──────────────────────────────────────
  -- Same store the About page, the invoice footer and FlowPilot's identity all
  -- read. Registered name is preferred over display name: an agreement names
  -- the legal entity.
  SELECT value INTO v_profile FROM public.site_settings WHERE key = 'company_profile';
  v_sup_name  := COALESCE(NULLIF(trim(v_profile->>'legal_name'), ''),
                          NULLIF(trim(v_profile->>'company_name'), ''));
  v_sup_org   := NULLIF(trim(v_profile->>'org_number'), '');
  v_sup_phone := NULLIF(trim(v_profile->>'contact_phone'), '');
  v_sup_email := NULLIF(trim(v_profile->>'contact_email'), '');
  v_sup_signer := NULLIF(trim(v_profile->>'ceo'), '');
  -- Street, postal code and city are three fields and one line on paper.
  v_sup_addr := NULLIF(trim(concat_ws(', ',
    NULLIF(trim(v_profile->>'address'), ''),
    NULLIF(trim(concat_ws(' ', NULLIF(trim(v_profile->>'postal_code'), ''),
                               NULLIF(trim(v_profile->>'city'), ''))), ''),
    NULLIF(trim(v_profile->>'country'), '')
  )), '');

  v_body := p_body;
  v_body := replace(v_body, '{{counterparty.name}}', COALESCE(p_counterparty_name, ''));
  v_body := replace(v_body, '{{counterparty.email}}', COALESCE(p_counterparty_email, ''));
  v_body := replace(v_body, '{{today}}', to_char(public.platform_today(), 'YYYY-MM-DD'));
  v_body := replace(v_body, '{{start_date}}', to_char(v_start, 'YYYY-MM-DD'));
  v_body := replace(v_body, '{{end_date}}', COALESCE(to_char(v_end, 'YYYY-MM-DD'), 'TBD'));
  -- NULL poisons replace(): one NULL argument nulls the ENTIRE body. The UI
  -- dialog always sends value_cents so this never fired from there — but an
  -- agent calling the RPC bare, against a template with no default value,
  -- got a contract with a NULL body and a success envelope. Unknown renders
  -- as the visible bracket, per the convention everywhere else in this body.
  v_body := replace(v_body, '{{value}}',
    COALESCE(public.format_business_amount(v_value::bigint), '[BELOPP]'));
  v_body := replace(v_body, '{{currency}}', COALESCE(v_currency, '[VALUTA]'));
  v_body := replace(v_body, '{{title}}', COALESCE(v_title, ''));

  -- The agreement can finally name itself.
  v_body := replace(v_body, '{{contract.number}}', COALESCE(v_number, '[AVTALSNR]'));
  v_body := replace(v_body, '[AVTALSNR]', COALESCE(v_number, '[AVTALSNR]'));

  IF v_org IS NOT NULL THEN
    v_body := replace(v_body, '{{counterparty.org_number}}', v_org);
    v_body := replace(v_body, '[KUNDENS ORGNR]', v_org);
  END IF;
  v_body := replace(v_body, '{{counterparty.org_number}}', '[KUNDENS ORGNR]');

  IF v_cp_addr IS NOT NULL THEN
    v_body := replace(v_body, '{{counterparty.address}}', v_cp_addr);
    v_body := replace(v_body, '[KUNDENS ADRESS]', v_cp_addr);
  END IF;
  v_body := replace(v_body, '{{counterparty.address}}', '[KUNDENS ADRESS]');

  IF position('{{counterparty.contact}}' in v_body) > 0 THEN
    v_body := replace(v_body, '{{counterparty.contact}}',
      COALESCE(public._contract_contact_person(p_counterparty_email, v_quote_id, p_counterparty_name, v_org IS NOT NULL),
               CASE WHEN v_sv THEN '[KUNDENS KONTAKTPERSON]' ELSE '[CUSTOMER CONTACT PERSON]' END));
  END IF;

  IF position('{{counterparty.phone}}' in v_body) > 0 THEN
    v_body := replace(v_body, '{{counterparty.phone}}',
      COALESCE(public._contract_contact_phone(p_counterparty_email, v_quote_id, NULLIF(p_ctx->>'company_id', '')::uuid),
               CASE WHEN v_sv THEN '[KUNDENS TELEFON]' ELSE '[CUSTOMER TELEPHONE]' END));
  END IF;

  -- The seller who holds the deal is the business's contact person.
  IF position('{{supplier.contact' in v_body) > 0 THEN
    SELECT s.name, s.email INTO v_seller_name, v_seller_email
      FROM public._contract_seller(v_quote_id, NULLIF(p_ctx->>'deal_id', '')::uuid, NULLIF(p_ctx->>'drafted_by', '')::uuid) s;
    v_body := replace(v_body, '{{supplier.contact}}',
      COALESCE(v_seller_name, CASE WHEN v_sv THEN '[VÅR KONTAKTPERSON]' ELSE '[OUR CONTACT PERSON]' END));
    v_body := replace(v_body, '{{supplier.contact_email}}',
      COALESCE(v_seller_email, CASE WHEN v_sv THEN '[VÅR KONTAKTPERSONS E-POST]' ELSE '[OUR CONTACT PERSON''S EMAIL]' END));
  END IF;

  -- Supplier side. Each guarded on its own: a profile filled in halfway should
  -- contribute the half it has, not nothing.
  IF v_sup_name IS NOT NULL THEN
    v_body := replace(v_body, '{{supplier.name}}', v_sup_name);
    v_body := replace(v_body, '[LEVERANTÖRENS FIRMA]', v_sup_name);
  END IF;
  IF v_sup_org IS NOT NULL THEN
    v_body := replace(v_body, '{{supplier.org_number}}', v_sup_org);
    v_body := replace(v_body, '[ORGNR]', v_sup_org);
  END IF;
  IF v_sup_addr IS NOT NULL THEN
    v_body := replace(v_body, '{{supplier.address}}', v_sup_addr);
    v_body := replace(v_body, '[ADRESS]', v_sup_addr);
  END IF;
  IF v_sup_phone IS NOT NULL THEN
    v_body := replace(v_body, '{{supplier.phone}}', v_sup_phone);
    v_body := replace(v_body, '[TELEFON]', v_sup_phone);
  END IF;
  IF v_sup_email IS NOT NULL THEN
    v_body := replace(v_body, '{{supplier.email}}', v_sup_email);
    v_body := replace(v_body, '[E-POST]', v_sup_email);
  END IF;
  IF v_sup_signer IS NOT NULL THEN
    v_body := replace(v_body, '{{supplier.signatory}}', v_sup_signer);
    v_body := replace(v_body, '[NAMN]', v_sup_signer);
  END IF;

  -- Anything still unresolved keeps its placeholder rather than going blank —
  -- the whole point. A signer must be able to see what is missing.
  v_body := replace(v_body, '{{supplier.name}}', '[LEVERANTÖRENS FIRMA]');
  v_body := replace(v_body, '{{supplier.org_number}}', '[ORGNR]');
  v_body := replace(v_body, '{{supplier.address}}', '[ADRESS]');
  v_body := replace(v_body, '{{supplier.phone}}', '[TELEFON]');
  v_body := replace(v_body, '{{supplier.email}}', '[E-POST]');
  v_body := replace(v_body, '{{supplier.signatory}}', '[NAMN]');

  -- The quote's agreed lines, in the agreement's language. Unknown renders as
  -- the visible bracket, like every other gap in this body.
  IF position('{{quote.lines}}' in v_body) > 0 THEN
    v_body := replace(v_body, '{{quote.lines}}',
      COALESCE(public._contract_quote_lines(v_quote_id, p_ctx->>'language'),
               -- No quote: the agreement's own lines, taken from its deal.
               CASE WHEN v_quote_id IS NULL
                    THEN public._contract_own_lines_text(p_ctx->'lines', v_currency, p_ctx->>'language') END,
               CASE WHEN v_sv THEN '[PRISER ENLIGT ACCEPTERAD OFFERT]' ELSE '[PRICES FROM THE ACCEPTED QUOTE]' END));
  END IF;

  IF v_site_url IS NOT NULL THEN
    v_body := replace(v_body, '{{terms_url}}', public.terms_page_url(v_site_url, v_terms_slug, p_ctx->>'language'));
    v_body := replace(v_body, '{{site_url}}', rtrim(v_site_url, '/'));
  END IF;
  -- Unset site URL: readable prose, never leftover markup.
  v_body := replace(v_body, '{{terms_url}}', CASE WHEN v_sv THEN 'Leverantörens webbplats' ELSE 'the supplier''s website' END);
  v_body := replace(v_body, '{{site_url}}', CASE WHEN v_sv THEN 'Leverantörens webbplats' ELSE 'the supplier''s website' END);

  -- For how long, and how often it is invoiced.
  v_body := replace(v_body, '{{term}}',
    COALESCE(public._contract_term_text(v_start, v_end, v_sv), CASE WHEN v_sv THEN '[LÖPTID]' ELSE '[TERM]' END));

  IF v_body LIKE '%{{billing_interval}}%' OR v_body LIKE '%{{line.%' OR v_body LIKE '%{{service.%'
     OR v_body ~* '\{\{\s*[#^]\s*product' THEN
    -- What was agreed: the quote's lines, else the agreement's own.
    -- Each line with what it knows at the order (the agreement's line_facts, else what
    -- its lines carry) and its product's order fields, which the rows print.
    v_facts := CASE WHEN jsonb_typeof(p_ctx->'line_facts') = 'object' THEN p_ctx->'line_facts'
                    ELSE public._agreed_line_facts(v_quote_id, p_ctx->'lines', '{}'::jsonb) END;
    SELECT jsonb_agg(jsonb_build_object('name', l.name, 'q', l.quantity, 'cents', l.amount_cents, 'c', l.cadence,
                              'p', p.name,
                              'f', COALESCE(v_facts->(l.n::text), '{}'::jsonb),
                              'fields', COALESCE((SELECT jsonb_agg(e) FROM jsonb_array_elements(COALESCE(p.delivery_fields, '[]'::jsonb)) e
                                                   WHERE e->>'known_at' = 'order'), '[]'::jsonb)) ORDER BY l.n)
      INTO v_lines
      FROM (SELECT * FROM public._quote_agreed_lines(v_quote_id) WHERE v_quote_id IS NOT NULL
            UNION ALL
            SELECT * FROM public._lines_agreed(p_ctx->'lines') WHERE v_quote_id IS NULL) l
      LEFT JOIN public.products p ON p.id = l.product_id;
    v_body := replace(v_body, '{{billing_interval}}',
      COALESCE(public._contract_interval_text(
                 -- Said for this agreement, else what its lines say. Monthly and yearly
                 -- fees together are invoiced by the month (_quote_recurring_fee).
                 COALESCE(NULLIF(p_ctx->>'billing_interval', ''),
                          (SELECT CASE WHEN bool_or(e->>'c' = 'month') THEN 'month'
                                       WHEN bool_or(e->>'c' = 'year') THEN 'year'
                                       ELSE 'once' END
                             FROM jsonb_array_elements(v_lines) e HAVING count(*) > 0)),
                 NULLIF(p_ctx->>'billing_interval_count', '')::integer, v_sv),
               CASE WHEN v_sv THEN '[FAKTURERINGSINTERVALL]' ELSE '[INVOICING INTERVAL]' END));
    v_body := public._expand_contract_lines(v_body, v_lines, v_sv);
  END IF;

  RETURN v_body;
END;
$$;
REVOKE ALL ON FUNCTION public._render_contract_tokens(text, jsonb) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public._render_contract_tokens(text, jsonb) TO service_role;

-- An appendix prints the same facts (body of 20261217180000).
CREATE OR REPLACE FUNCTION public._render_appendix_body(p_body text, p_contract_id uuid)
RETURNS text
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO 'public'
AS $$
DECLARE
  v_ctx jsonb;
  v_number text;
BEGIN
  IF p_body IS NULL THEN RETURN NULL; END IF;
  SELECT jsonb_build_object(
           'counterparty_name', c.counterparty_name, 'counterparty_email', c.counterparty_email,
           'start_date', c.start_date, 'end_date', c.end_date, 'value_cents', c.value_cents,
           'currency', c.currency, 'title', c.title, 'contract_number', c.contract_number,
           'quote_id', c.quote_id, 'lines', c.line_items, 'line_facts', c.line_facts, 'org_number', co.org_number,
           'counterparty_address', NULLIF(trim(co.address), ''),
           'company_id', c.company_id, 'deal_id', c.deal_id, 'drafted_by', c.created_by,
           'billing_interval', CASE WHEN c.billing_amount_cents IS NOT NULL THEN c.billing_interval END,
           'billing_interval_count', CASE WHEN c.billing_amount_cents IS NOT NULL THEN c.billing_interval_count END,
           -- An appendix speaks its agreement's language. Written 2026-10-26, lost
           -- when this function was rewritten 2026-12-17: an English order carried
           -- Swedish words in its appendices.
           'language', (SELECT ct.language FROM public.contract_templates ct WHERE ct.id = c.template_id)),
         c.contract_number
    INTO v_ctx, v_number
    FROM public.contracts c
    LEFT JOIN public.companies co ON co.id = c.company_id
   WHERE c.id = p_contract_id;
  IF v_ctx IS NULL THEN
    RAISE EXCEPTION 'Contract not found: %', p_contract_id;
  END IF;
  -- An appendix names its parent; the parent's number is known by now.
  RETURN replace(public._render_contract_tokens(p_body, v_ctx),
                 '[HUVUDAVTALETS NUMMER]', COALESCE(v_number, '[HUVUDAVTALETS NUMMER]'));
END;
$$;
REVOKE ALL ON FUNCTION public._render_appendix_body(text, uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public._render_appendix_body(text, uuid) TO service_role;

-- ── 6. The draft keeps them ────────────────────────────────────────────────
-- The body of 20261219150000, with line_facts.
CREATE OR REPLACE FUNCTION public.create_contract_from_template(p_template_id uuid, p_counterparty_name text, p_counterparty_email text DEFAULT NULL::text, p_overrides jsonb DEFAULT '{}'::jsonb)
 RETURNS TABLE(contract_id uuid, title text, status contract_status)
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_tpl public.contract_templates%ROWTYPE;
  v_body text;
  v_new_id uuid;
  v_start date;
  v_end date;
  v_value bigint;
  v_currency text;
  v_title text;
  v_company_id uuid;
  v_quote_id uuid;
  v_deal_id uuid;
  v_deal_found boolean;
  v_deal_lines jsonb;
  v_deal_currency text;
  v_deal_value bigint;
  v_deal_term integer;
  v_deal_company uuid;
  v_lines jsonb;
  v_number text;
  v_org text;
  v_cp_addr text;
  v_line_facts jsonb;
  v_given_org text := NULLIF(trim(p_overrides->>'org_number'), '');
  v_given_addr text := NULLIF(trim(p_overrides->>'counterparty_address'), '');
  v_cp_name text := NULLIF(trim(p_counterparty_name), '');
  v_cp_email text := NULLIF(trim(p_counterparty_email), '');
BEGIN
  IF NOT (auth.role() = 'service_role' OR public.can_access_module(auth.uid(), 'contracts')) THEN
    RAISE EXCEPTION 'create_contract_from_template: not allowed for this caller' USING ERRCODE = 'insufficient_privilege';
  END IF;
  SELECT * INTO v_tpl FROM public.contract_templates WHERE id = p_template_id;
  IF v_tpl.id IS NULL THEN
    RAISE EXCEPTION 'Template not found: %', p_template_id;
  END IF;

  v_start := COALESCE((p_overrides->>'start_date')::date, public.platform_today());
  v_end := NULLIF(p_overrides->>'end_date', '')::date;
  v_value := COALESCE((p_overrides->>'value_cents')::bigint, v_tpl.default_value_cents);
  v_currency := COALESCE(p_overrides->>'currency', v_tpl.default_currency);

  v_quote_id := CASE WHEN (p_overrides->>'quote_id') ~* '^[0-9a-f-]{36}$'
                     THEN (p_overrides->>'quote_id')::uuid END;

  -- The deal: given, or the quote's. With no quote the agreement is drafted
  -- straight from the deal — its lines, currency, value and term, unless the
  -- caller said otherwise.
  v_deal_id := CASE WHEN (p_overrides->>'deal_id') ~* '^[0-9a-f-]{36}$'
                    THEN (p_overrides->>'deal_id')::uuid END;
  IF v_deal_id IS NULL AND v_quote_id IS NOT NULL THEN
    v_deal_id := (SELECT q.deal_id FROM public.quotes q WHERE q.id = v_quote_id);
  END IF;
  IF v_deal_id IS NOT NULL THEN
    SELECT true, d.line_items, NULLIF(upper(btrim(d.currency)), ''), d.value_cents, d.term_months, l.company_id
      INTO v_deal_found, v_deal_lines, v_deal_currency, v_deal_value, v_deal_term, v_deal_company
      FROM public.deals d LEFT JOIN public.leads l ON l.id = d.lead_id
     WHERE d.id = v_deal_id;
    IF v_deal_found IS NOT TRUE THEN
      RAISE EXCEPTION 'Deal not found: %', v_deal_id;
    END IF;
    IF v_quote_id IS NULL THEN
      v_lines := CASE WHEN jsonb_typeof(v_deal_lines) = 'array' AND jsonb_array_length(v_deal_lines) > 0 THEN v_deal_lines END;
      v_currency := COALESCE(p_overrides->>'currency', v_deal_currency, v_currency);
      v_value := COALESCE((p_overrides->>'value_cents')::bigint, NULLIF(v_deal_value, 0), v_value);
      v_end := COALESCE(v_end, CASE WHEN v_deal_term > 0 THEN (v_start + make_interval(months => v_deal_term))::date END);
    END IF;
  END IF;
  -- Who signs is who the sale was with. AGR-0005 on Optic (2026-12-19) was
  -- drafted from a quote that carried the customer's company and e-mail, and
  -- the skill refused it for want of a name, then printed no e-mail. What the
  -- caller says wins; the quote, then the deal's contact, fill what it left out.
  IF v_quote_id IS NOT NULL THEN
    SELECT COALESCE(v_cp_name, NULLIF(trim(q.customer_company), ''), NULLIF(trim(q.customer_name), '')),
           COALESCE(v_cp_email, NULLIF(trim(q.customer_email), ''))
      INTO v_cp_name, v_cp_email
      FROM public.quotes q WHERE q.id = v_quote_id;
  END IF;
  IF v_deal_id IS NOT NULL AND (v_cp_name IS NULL OR v_cp_email IS NULL) THEN
    SELECT COALESCE(v_cp_name, NULLIF(trim(co.name), ''), NULLIF(trim(l.name), '')),
           COALESCE(v_cp_email, NULLIF(trim(l.email), ''))
      INTO v_cp_name, v_cp_email
      FROM public.deals d
      LEFT JOIN public.leads l ON l.id = d.lead_id
      LEFT JOIN public.companies co ON co.id = l.company_id
     WHERE d.id = v_deal_id;
  END IF;
  IF v_cp_name IS NULL THEN
    RAISE EXCEPTION 'counterparty_name is required: name the customer, or draft from a quote or deal that has one'
      USING ERRCODE = 'not_null_violation';
  END IF;
  v_title := COALESCE(p_overrides->>'title', v_tpl.name || ' — ' || v_cp_name);

  -- The quote says for how long: an agreement that is not told runs that term.
  IF v_end IS NULL AND v_quote_id IS NOT NULL THEN
    SELECT (v_start + make_interval(months => q.default_term_months))::date INTO v_end
      FROM public.quotes q WHERE q.id = v_quote_id AND q.default_term_months > 0;
  END IF;

  -- AGR-2026-00005 rendered "[KUNDENS ORGNR]" with the org number sitting in
  -- companies, because the only path to it was matching 'liteit' against
  -- 'Liteit AB' by name. The ladder is _contract_company_for's.
  v_company_id := public._contract_company_for(
    COALESCE(CASE WHEN (p_overrides->>'company_id') ~* '^[0-9a-f-]{36}$' THEN (p_overrides->>'company_id')::uuid END,
             v_deal_company),
    v_quote_id, v_cp_name);

  -- What the seller was asked for stays with the customer: the appendices read
  -- the company, and so does the next agreement. Only an empty field is filled.
  IF v_company_id IS NOT NULL AND (v_given_org IS NOT NULL OR v_given_addr IS NOT NULL) THEN
    UPDATE public.companies
       SET org_number = COALESCE(NULLIF(trim(org_number), ''), v_given_org),
           address = COALESCE(NULLIF(trim(address), ''), v_given_addr),
           updated_at = now()
     WHERE id = v_company_id
       AND ((v_given_org IS NOT NULL AND NULLIF(trim(org_number), '') IS NULL)
         OR (v_given_addr IS NOT NULL AND NULLIF(trim(address), '') IS NULL));
  END IF;

  v_org := COALESCE(v_given_org, (SELECT NULLIF(trim(org_number), '') FROM public.companies WHERE id = v_company_id));
  v_cp_addr := COALESCE(v_given_addr, (SELECT NULLIF(trim(address), '') FROM public.companies WHERE id = v_company_id));

  -- Allocated here rather than left to the trigger: the number has to appear
  -- inside the body, and the body is built before the row exists. The trigger
  -- only fills a NULL, so this wins and nothing is double-counted.
  -- What each line knows at the order: what it carries, then what was given.
  -- Checked before a number is taken.
  v_line_facts := public._agreed_line_facts(v_quote_id, v_lines, p_overrides->'line_facts');

  v_number := public.next_document_number('contract', 'AGR');

  -- One renderer for every body of the agreement: this one and each appendix
  -- (_render_contract_tokens). The values are exactly the ones computed above.
  v_body := public._render_contract_tokens(v_tpl.body_markdown, jsonb_build_object(
    'language', v_tpl.language,
    'counterparty_name', v_cp_name, 'counterparty_email', v_cp_email,
    'start_date', v_start, 'end_date', v_end, 'value_cents', v_value, 'currency', v_currency,
    'title', v_title, 'contract_number', v_number, 'org_number', v_org,
    'counterparty_address', v_cp_addr, 'quote_id', v_quote_id, 'lines', v_lines, 'line_facts', v_line_facts,
    'company_id', v_company_id, 'deal_id', v_deal_id, 'drafted_by', auth.uid(),
    'billing_interval', p_overrides->>'billing_interval', 'billing_interval_count', p_overrides->>'billing_interval_count'));

  INSERT INTO public.contracts
    (title, counterparty_name, counterparty_email, contract_type, status,
     company_id, quote_id, deal_id, line_items, line_facts, contract_number, start_date, end_date, value_cents, currency,
     renewal_type, renewal_notice_days,
     body_markdown, body_updated_at, template_id, version)
  VALUES
    (v_title, v_cp_name, v_cp_email, v_tpl.contract_type, 'draft',
     v_company_id, v_quote_id, v_deal_id, v_lines, v_line_facts, v_number, v_start, v_end, v_value, v_currency,
     v_tpl.default_renewal_type, v_tpl.default_renewal_notice_days,
     v_body, now(), p_template_id, 1)
  RETURNING id INTO v_new_id;

  RETURN QUERY SELECT c.id, c.title, c.status FROM public.contracts c WHERE c.id = v_new_id;
END;
$function$;
REVOKE ALL ON FUNCTION public.create_contract_from_template(uuid, text, text, jsonb) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.create_contract_from_template(uuid, text, text, jsonb) TO authenticated, service_role;

-- ── 7. A quote's lines back to the deal keep their facts ───────────────────
-- The body of 20261225090000.
CREATE OR REPLACE FUNCTION public._quote_lines_for_deal(p_quote_id uuid)
RETURNS jsonb
LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public'
AS $$
  WITH items AS (
    SELECT row_number() OVER (ORDER BY qi.position, qi.created_at, qi.id) AS n,
           jsonb_strip_nulls(jsonb_build_object(
             'description', NULLIF(left(btrim(split_part(btrim(COALESCE(qi.description, ''), E' \t\r\n'), E'\n', 1), E' \t\r'), 200), ''),
             'qty', trim_scale(qi.quantity),
             'unit_price_cents', qi.unit_price_cents,
             'discount_pct', NULLIF(trim_scale(qi.discount_pct), 0),
             'product_id', qi.product_id,
             'variant_id', qv.id,
             'recurrence', CASE WHEN p.type::text = 'recurring'
                                THEN CASE WHEN p.billing_interval = 'year' THEN 'year' ELSE 'month' END
                                ELSE 'one_time' END,
             'unit_price_locked', true)) AS li
      FROM public.quote_items qi
      LEFT JOIN public.products p ON p.id = qi.product_id
      LEFT JOIN public.product_variants qv ON qv.id = qi.variant_id AND qv.product_id = qi.product_id
     WHERE qi.quote_id = p_quote_id AND (NOT qi.is_optional OR qi.selected_by_customer)
  ), kept AS (
    SELECT e.n,
           jsonb_strip_nulls(jsonb_build_object(
             'description', NULLIF(left(btrim(split_part(btrim(COALESCE(e.li->>'description', ''), E' \t\r\n'), E'\n', 1), E' \t\r'), 200), ''),
             'qty', COALESCE(NULLIF(e.li->>'qty', ''), NULLIF(e.li->>'quantity', ''), '1')::numeric,
             'unit_price_cents', COALESCE(NULLIF(e.li->>'unit_price_cents', ''), '0')::numeric,
             'discount_pct', NULLIF(LEAST(100, GREATEST(0, COALESCE(NULLIF(e.li->>'discount_pct', ''), '0')::numeric)), 0),
             'product_id', p.id,
             'variant_id', v.id,
             'facts', CASE WHEN jsonb_typeof(e.li->'facts') = 'object' THEN e.li->'facts' END,
             'recurrence', CASE WHEN e.li->>'recurrence' IN ('month', 'year') THEN e.li->>'recurrence' ELSE 'one_time' END,
             'unit_price_locked', true)) AS li
      FROM public.quotes q
      CROSS JOIN LATERAL jsonb_array_elements(
        CASE WHEN jsonb_typeof(q.line_items) = 'array' THEN q.line_items ELSE '[]'::jsonb END) WITH ORDINALITY AS e(li, n)
      LEFT JOIN public.products p ON p.id::text = e.li->>'product_id'
      LEFT JOIN public.product_variants v ON v.id::text = lower(e.li->>'variant_id') AND v.product_id = p.id
     WHERE q.id = p_quote_id AND NOT EXISTS (SELECT 1 FROM items)
  )
  SELECT COALESCE(jsonb_agg(u.li ORDER BY u.n), '[]'::jsonb)
    FROM (SELECT n, li FROM items UNION ALL SELECT n, li FROM kept) u;
$$;
REVOKE ALL ON FUNCTION public._quote_lines_for_deal(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public._quote_lines_for_deal(uuid) TO service_role;

-- ── 8. The service starts with what its line knew ───────────────────────────
-- A service is the agreement's k-th recurring line (contract_line); its agreed
-- line number is that line's place among all of them. Only the product's own
-- fields are taken, and nothing already filled in is written over.
CREATE OR REPLACE FUNCTION public.service_takes_its_line_facts()
RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $$
DECLARE
  v_n bigint;
  v_facts jsonb;
BEGIN
  IF NEW.contract_id IS NULL OR NEW.product_id IS NULL THEN RETURN NEW; END IF;
  SELECT x.n INTO v_n
    FROM (SELECT l.n, row_number() OVER (ORDER BY l.n) AS k
            FROM public._contract_agreed_lines(NEW.contract_id) l
           WHERE l.cadence IN ('month', 'year')) x
   WHERE x.k = COALESCE(NEW.contract_line, 1);
  IF v_n IS NULL THEN RETURN NEW; END IF;
  SELECT jsonb_object_agg(k, v) INTO v_facts
    FROM public.contracts c
    CROSS JOIN LATERAL jsonb_each(COALESCE(c.line_facts->(v_n::text), '{}'::jsonb)) AS f(k, v)
   WHERE c.id = NEW.contract_id
     AND EXISTS (SELECT 1 FROM public.products p, jsonb_array_elements(COALESCE(p.delivery_fields, '[]'::jsonb)) e
                  WHERE p.id = NEW.product_id AND e->>'key' = f.k);
  IF v_facts IS NULL OR v_facts = '{}'::jsonb THEN RETURN NEW; END IF;
  INSERT INTO public.service_delivery_facts (subscription_id, facts, updated_at)
  VALUES (NEW.id, v_facts, now())
  ON CONFLICT (subscription_id) DO UPDATE
    SET facts = v_facts || public.service_delivery_facts.facts, updated_at = now();
  RETURN NEW;
END;
$$;
REVOKE ALL ON FUNCTION public.service_takes_its_line_facts() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS service_takes_its_line_facts ON public.subscriptions;
CREATE TRIGGER service_takes_its_line_facts
  AFTER INSERT ON public.subscriptions
  FOR EACH ROW EXECUTE FUNCTION public.service_takes_its_line_facts();

-- ── 9. Proof, with nothing kept ─────────────────────────────────────────────
-- The rendering of a row with a field, without a single table row: the rules
-- that print are pure. Runs on any instance; writes nothing.
DO $$
DECLARE
  v_lines jsonb := jsonb_build_array(
    jsonb_build_object('name', 'Access', 'q', 1, 'cents', 100, 'c', 'month', 'p', 'X',
      'f', jsonb_build_object('handover_point', 'ODF 3'),
      'fields', jsonb_build_array(
        jsonb_build_object('key', 'handover_point', 'label', 'Hand-over point', 'required', true),
        jsonb_build_object('key', 'site', 'label', 'Site', 'required', true),
        jsonb_build_object('key', 'note', 'label', 'Note', 'required', false))),
    jsonb_build_object('name', 'Installation', 'q', 1, 'cents', 50, 'c', 'one_time', 'p', NULL,
      'f', '{}'::jsonb, 'fields', '[]'::jsonb));
  v_out text;
BEGIN
  v_out := public._expand_contract_lines('| {{line.number}} | {{line.handover_point}} | {{line.site}} | {{line.note}} | {{line.details}} |', v_lines, true);
  IF v_out <> E'| 1 | ODF 3 | [Site] | – | Hand-over point: ODF 3; Site: [Site] |\n| 2 | – | – | – | – |' THEN
    RAISE EXCEPTION 'proof: a row''s fields render as %', v_out;
  END IF;
  IF public._delivery_fact_checked('{"key":"ip","label":"IP","type":"ip"}'::jsonb, '" 192.0.2.1 "'::jsonb) <> '192.0.2.1' THEN
    RAISE EXCEPTION 'proof: an IP value is checked and trimmed';
  END IF;
  BEGIN
    PERFORM public._delivery_fact_checked('{"key":"ip","label":"IP","type":"ip"}'::jsonb, '"no"'::jsonb);
    RAISE EXCEPTION 'proof: a wrong IP passed';
  EXCEPTION WHEN raise_exception THEN
    IF SQLERRM LIKE 'proof:%' THEN RAISE; END IF;
  END;
END;
$$;

NOTIFY pgrst, 'reload schema';
