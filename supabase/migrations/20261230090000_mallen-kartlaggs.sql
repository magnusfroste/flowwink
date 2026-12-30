-- The configurator's read: where does each open value of a document live?
--
-- A business brings its own documents (an order form, general terms, a support
-- guide) and they are full of values a person fills in: [Security contact],
-- [Delivery date], [x.x], [4 hours]. Mapping them onto the platform was done by
-- hand, in a chat, one bracket at a time: is this a token the sale already
-- knows, a detail of each delivered service, a fact about the customer, a text
-- that is the same for every customer, or a choice the seller makes per deal?
--
-- contract_template_mapping(p_template_id | p_text) answers the inventory and
-- the vocabulary; the agent (or a person) decides and writes:
--   · open_values: every [bracket] once, with how often it stands, the sections
--     it stands in, whether it sits in a row written once per line, the products
--     of the part it is in, and the existing fields whose label or key it names
--     (candidates) — a matching field means the bracket can become its token.
--   · vocabulary: the fixed tokens with what each means, the customer fields
--     and every product's delivery fields — everything a token can name today.
--   · homes: the five places a value can live and the skill that writes each.
--   · unknown_tokens / unknown_products, as manage_contract_template answers.
-- It reads; it writes nothing. The judgment stays with whoever reads it.
--
-- The fixed tokens are one list now (_contract_fixed_tokens), read both by the
-- check of a template's tokens and by the vocabulary.

-- ── 1. The fixed tokens, once ───────────────────────────────────────────────
CREATE OR REPLACE FUNCTION public._contract_fixed_tokens()
RETURNS jsonb
LANGUAGE sql IMMUTABLE
AS $$
  SELECT '[
    {"token":"counterparty.name","means":"The customer company"},
    {"token":"counterparty.org_number","means":"The customer''s registration number"},
    {"token":"counterparty.address","means":"The customer''s address"},
    {"token":"counterparty.contact","means":"The customer''s contact person"},
    {"token":"counterparty.email","means":"The customer''s e-mail address"},
    {"token":"counterparty.phone","means":"The customer''s telephone"},
    {"token":"supplier.name","means":"Your business (Business Identity)"},
    {"token":"supplier.org_number","means":"Your registration number"},
    {"token":"supplier.address","means":"Your address"},
    {"token":"supplier.phone","means":"Your telephone"},
    {"token":"supplier.email","means":"Your e-mail address"},
    {"token":"supplier.signatory","means":"Who signs for your business"},
    {"token":"supplier.contact","means":"The seller who holds the deal"},
    {"token":"supplier.contact_email","means":"The seller''s e-mail address"},
    {"token":"contract.number","means":"The agreement''s number (AGR-…)"},
    {"token":"title","means":"The agreement''s title"},
    {"token":"today","means":"The day the draft was made"},
    {"token":"start_date","means":"The agreement''s start date"},
    {"token":"end_date","means":"The agreement''s end date"},
    {"token":"term","means":"The binding term, e.g. 36 months"},
    {"token":"value","means":"The agreement''s total value"},
    {"token":"currency","means":"The agreement''s currency"},
    {"token":"billing_interval","means":"How often it is invoiced, e.g. Monthly"},
    {"token":"terms_url","means":"The public terms page"},
    {"token":"site_url","means":"The website"},
    {"token":"quote.lines","means":"The agreed price table with sums"},
    {"token":"line.number","means":"Row token: the line''s number, the same everywhere"},
    {"token":"line.name","means":"Row token: the line''s product or text"},
    {"token":"line.quantity","means":"Row token: quantity"},
    {"token":"line.one_time_fee","means":"Row token: one-time fee excl. VAT"},
    {"token":"line.recurring_fee","means":"Row token: recurring fee excl. VAT per period"},
    {"token":"line.details","means":"Row token: all of the line''s delivery details"},
    {"token":"service.number","means":"Row token, recurring lines only: number"},
    {"token":"service.name","means":"Row token, recurring lines only: name"},
    {"token":"service.quantity","means":"Row token, recurring lines only: quantity"},
    {"token":"service.one_time_fee","means":"Row token, recurring lines only: one-time fee"},
    {"token":"service.recurring_fee","means":"Row token, recurring lines only: recurring fee"},
    {"token":"service.details","means":"Row token, recurring lines only: all delivery details"}
  ]'::jsonb;
$$;
REVOKE ALL ON FUNCTION public._contract_fixed_tokens() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public._contract_fixed_tokens() TO authenticated, service_role;

-- The check of a template's tokens, from 20261229090000, reading the list above.
CREATE OR REPLACE FUNCTION public._contract_template_unrendered_tokens(p_body text)
RETURNS jsonb
LANGUAGE sql STABLE
AS $$
  SELECT COALESCE(jsonb_agg(DISTINCT t[1]), '[]'::jsonb)
         || CASE WHEN public._strip_template_comments(p_body) LIKE '%{{!--%'
                 THEN '["!-- (a comment that is never closed with --}})"]'::jsonb ELSE '[]'::jsonb END
  FROM regexp_matches(public._strip_template_comments(p_body), '\{\{([^}]+)\}\}', 'g') AS t
  WHERE t[1] !~* '^\s*[#^/]\s*product'
    AND t[1] !~ '^!--'
    AND t[1] NOT IN (SELECT e->>'token' FROM jsonb_array_elements(public._contract_fixed_tokens()) e)
    -- A line's field: {{line.<key>}} / {{service.<key>}} for a key some product's delivery fields carry.
    -- The customer's own field: {{counterparty.<key>}} for a key customer_field_defs carries.
    AND NOT (t[1] ~ '^counterparty\.[a-z][a-z0-9_]*$'
             AND regexp_replace(t[1], '^counterparty\.', '') = ANY(public._customer_field_keys()))
    AND NOT (t[1] ~ '^(line|service)\.[a-z][a-z0-9_]*$'
             AND regexp_replace(t[1], '^(line|service)\.', '') = ANY(public._delivery_field_keys()));
$$;

-- ── 2. Does a bracket name a field? ─────────────────────────────────────────
-- By its label (the same words, or the one starting the other) or by its key.
-- A hint for whoever decides, never a decision.
CREATE OR REPLACE FUNCTION public._bracket_names_field(p_inner text, p_label text, p_key text)
RETURNS boolean
LANGUAGE sql IMMUTABLE
AS $$
  SELECT CASE
    WHEN p_inner IS NULL OR btrim(p_inner) = '' THEN false
    ELSE lower(btrim(p_inner)) = lower(btrim(COALESCE(p_label, '')))
      OR (length(btrim(COALESCE(p_label, ''))) >= 4 AND lower(btrim(p_inner)) LIKE lower(btrim(p_label)) || '%')
      OR (length(btrim(p_inner)) >= 6 AND lower(btrim(COALESCE(p_label, ''))) LIKE lower(btrim(p_inner)) || '%')
      OR btrim(regexp_replace(lower(p_inner), '[^a-z0-9]+', '_', 'g'), '_') = COALESCE(p_key, '')
  END;
$$;

-- ── 3. The mapping ──────────────────────────────────────────────────────────
CREATE OR REPLACE FUNCTION public.contract_template_mapping(p_template_id uuid DEFAULT NULL, p_text text DEFAULT NULL)
RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO 'public'
AS $$
DECLARE
  v_tpl record;
  v_tpl_json jsonb := NULL;
  v_body text;
  v_lang text;
  v_row text;
  v_section text := NULL;
  v_m text[];
  v_names text[];
  v_scope text[] := '{}';
  v_per_line boolean;
  v_products text[];
  v_b text;
  v_hits jsonb := '[]'::jsonb;
  v_values jsonb;
  v_customer jsonb;
  v_delivery jsonb;
  i int;
BEGIN
  IF NOT (auth.role() = 'service_role' OR is_staff(auth.uid())) THEN
    RAISE EXCEPTION 'Only staff can map a contract template';
  END IF;
  IF p_template_id IS NOT NULL THEN
    SELECT id, name, language, body_markdown INTO v_tpl FROM public.contract_templates WHERE id = p_template_id;
    IF NOT FOUND THEN
      RETURN jsonb_build_object('found', false, 'error', 'No contract template with id ' || p_template_id);
    END IF;
    v_body := v_tpl.body_markdown;
    v_tpl_json := jsonb_build_object('id', v_tpl.id, 'name', v_tpl.name, 'language', v_tpl.language);
    v_lang := v_tpl.language;
  ELSIF p_text IS NOT NULL AND btrim(p_text) <> '' THEN
    v_body := p_text;
  ELSE
    RAISE EXCEPTION 'Give p_template_id (a saved template) or p_text (a document''s text, e.g. one a customer sent)';
  END IF;
  v_lang := COALESCE(NULLIF(v_lang, ''),
    (SELECT value->>'default' FROM public.site_settings WHERE key = 'site_languages'), 'en');

  -- Walk the text a line at a time: the section a bracket stands in, the
  -- products of the part it is in, and whether its row is written once per line.
  FOREACH v_row IN ARRAY string_to_array(public._strip_template_comments(COALESCE(v_body, '')), E'\n') LOOP
    v_m := regexp_match(v_row, '^\s*#{1,6}\s+(.+?)\s*$');
    IF v_m IS NOT NULL THEN v_section := v_m[1]; END IF;
    v_m := regexp_match(v_row, '^\s*\{\{\s*([#^])\s*product\s+([^}]*)\}\}\s*$', 'i');
    IF v_m IS NOT NULL THEN
      SELECT array_agg(btrim(n)) INTO v_names
        FROM unnest(regexp_split_to_array(v_m[2], '\s*[,|]\s*')) n WHERE btrim(n) <> '';
      v_scope := v_scope || CASE WHEN v_m[1] = '#' THEN array_to_string(v_names, E'\x1f') ELSE '' END;
      CONTINUE;
    END IF;
    IF v_row ~* '^\s*\{\{\s*/\s*product\s*\}\}\s*$' THEN
      IF cardinality(v_scope) > 0 THEN v_scope := v_scope[1:cardinality(v_scope) - 1]; END IF;
      CONTINUE;
    END IF;
    v_per_line := v_row LIKE '%{{line.%' OR v_row LIKE '%{{service.%';
    v_products := NULL;
    FOR i IN REVERSE cardinality(v_scope)..1 LOOP
      IF v_scope[i] <> '' THEN v_products := string_to_array(v_scope[i], E'\x1f'); EXIT; END IF;
    END LOOP;
    -- The same brackets the send refuses (openBrackets): not a link, a checkbox or a footnote.
    FOR v_b IN SELECT t[1] FROM regexp_matches(v_row, '(\[[^][]{1,160}\])(?!\()', 'g') AS t LOOP
      CONTINUE WHEN v_b ~ '^\[(\s|x|X|\^.*)\]$' OR v_b = '[HUVUDAVTALETS NUMMER]';
      v_hits := v_hits || jsonb_build_object('text', v_b, 'section', v_section,
        'per_line', v_per_line, 'products', to_jsonb(COALESCE(v_products, '{}')));
    END LOOP;
  END LOOP;

  v_customer := public._customer_field_defs(v_lang);
  SELECT COALESCE(jsonb_agg(jsonb_build_object('product', p.name, 'product_id', p.id,
           'fields', (SELECT jsonb_agg(jsonb_build_object('key', e->>'key', 'label', e->>'label', 'type', e->>'type',
                        'known_at', e->>'known_at', 'required', COALESCE((e->>'required')::boolean, false),
                        'token', '{{service.' || (e->>'key') || '}}'))
                        FROM jsonb_array_elements(p.delivery_fields) e)) ORDER BY p.name), '[]'::jsonb)
    INTO v_delivery
    FROM public.products p WHERE jsonb_array_length(COALESCE(p.delivery_fields, '[]'::jsonb)) > 0;

  WITH h AS (
    SELECT x.e->>'text' AS text, x.n, x.e
      FROM jsonb_array_elements(v_hits) WITH ORDINALITY AS x(e, n)
  ), g AS (
    SELECT text, min(n) AS first_at, count(*) AS occurrences,
           to_jsonb(array_remove(array_agg(DISTINCT e->>'section'), NULL)) AS sections,
           bool_or((e->>'per_line')::boolean) AS per_line,
           (SELECT COALESCE(jsonb_agg(DISTINCT pr), '[]'::jsonb)
              FROM h h2, jsonb_array_elements_text(h2.e->'products') pr WHERE h2.text = h.text) AS products
      FROM h GROUP BY text
  )
  SELECT COALESCE(jsonb_agg(jsonb_build_object(
           'text', g.text,
           'occurrences', g.occurrences,
           'sections', g.sections,
           'per_line', g.per_line,
           'products', g.products,
           'candidates', (
             SELECT COALESCE(jsonb_agg(c), '[]'::jsonb) FROM (
               SELECT jsonb_build_object('home', 'customer_field', 'key', f->>'key', 'label', f->>'label',
                        'token', '{{counterparty.' || (f->>'key') || '}}') AS c
                 FROM jsonb_array_elements(v_customer) f
                WHERE public._bracket_names_field(btrim(g.text, '[]'), f->>'label', f->>'key')
               UNION ALL
               SELECT DISTINCT jsonb_build_object('home', 'delivery_field', 'key', df->>'key', 'label', df->>'label',
                        'token', '{{service.' || (df->>'key') || '}}', 'product', d->>'product')
                 FROM jsonb_array_elements(v_delivery) d, jsonb_array_elements(d->'fields') df
                WHERE public._bracket_names_field(btrim(g.text, '[]'), df->>'label', df->>'key')
             ) cs)
         ) ORDER BY g.first_at), '[]'::jsonb)
    INTO v_values FROM g;

  RETURN jsonb_build_object(
    'source', CASE WHEN p_template_id IS NOT NULL THEN 'template' ELSE 'text' END,
    'template', v_tpl_json,
    'language', v_lang,
    'open_values', v_values,
    'unknown_tokens', public._contract_template_unrendered_tokens(COALESCE(v_body, '')),
    'unknown_products', public._contract_template_unknown_products(COALESCE(v_body, '')),
    'summary', jsonb_build_object(
      'open_values', jsonb_array_length(v_values),
      'with_candidate', (SELECT count(*) FROM jsonb_array_elements(v_values) v WHERE jsonb_array_length(v->'candidates') > 0),
      'per_line', (SELECT count(*) FROM jsonb_array_elements(v_values) v WHERE (v->>'per_line')::boolean)),
    'vocabulary', jsonb_build_object(
      'tokens', public._contract_fixed_tokens(),
      'customer_fields', (SELECT COALESCE(jsonb_agg(jsonb_build_object('key', f->>'key', 'label', f->>'label',
                            'type', f->>'type', 'required', COALESCE((f->>'required')::boolean, false),
                            'standard', COALESCE((f->>'standard')::boolean, false),
                            'token', '{{counterparty.' || (f->>'key') || '}}')), '[]'::jsonb)
                            FROM jsonb_array_elements(v_customer) f),
      'delivery_fields', v_delivery),
    'homes', jsonb_build_array(
      jsonb_build_object('home', 'token', 'when', 'The sale or the platform already knows it: a party, a date, a price, the term.',
        'write_with', 'manage_contract_template update (write the token in the text)'),
      jsonb_build_object('home', 'delivery_field', 'when', 'It differs per delivered service: a site, a route, a delivery date, a service level.',
        'write_with', 'manage_product update delivery_fields (known_at order puts it in the agreement), then {{service.<key>}} in a row'),
      jsonb_build_object('home', 'customer_field', 'when', 'It is about the customer and the same in every agreement with them: invoice address, a contact.',
        'write_with', 'manage_site_settings update key customer_fields (own field or required), then {{counterparty.<key>}}'),
      jsonb_build_object('home', 'template_text', 'when', 'It is the same for every customer: a response time, a version, a notice period.',
        'write_with', 'manage_contract_template update (write the value itself, ask the person who owns the terms)'),
      jsonb_build_object('home', 'bracket', 'when', 'The seller decides it per agreement and nothing else knows it.',
        'write_with', 'leave it in brackets; the agreement is not sent until it is filled in'))
  );
END;
$$;
REVOKE ALL ON FUNCTION public.contract_template_mapping(uuid, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.contract_template_mapping(uuid, text) TO authenticated, service_role;

-- ── 4. Proof ────────────────────────────────────────────────────────────────
-- Asserts on a text of its own (p_text), never on the instance's templates.
DO $$
DECLARE
  v jsonb;
  v_first jsonb;
BEGIN
  v := public._contract_template_unrendered_tokens('{{counterparty.name}} {{term}} {{nope.token}} {{service.number}}');
  IF v <> '["nope.token"]'::jsonb THEN
    RAISE EXCEPTION 'mapping proof: the token check changed: %', v;
  END IF;
  IF NOT public._bracket_names_field('Invoice address', 'Invoice address', 'invoice_address')
     OR NOT public._bracket_names_field('invoice address, reference', 'Invoice address', 'x')
     OR public._bracket_names_field('x.x', 'Invoice address', 'invoice_address') THEN
    RAISE EXCEPTION 'mapping proof: the field hint is wrong';
  END IF;
  PERFORM set_config('request.jwt.claim.role', 'service_role', true);
  PERFORM set_config('request.jwt.claims', '{"role":"service_role"}', true);
  v := public.contract_template_mapping(NULL,
    E'# Order\n{{!-- [in a note] --}}\n## 2. Services\n| {{service.number}} | [Delivery date] |\n## 5. Documents\nVersion [x.x] and [x.x], see [the page](https://example.com) and [ ].\n{{#product Alpha, Beta}}\n[Site]\n{{/product}}');
  IF (v->'summary'->>'open_values')::int <> 3 THEN
    RAISE EXCEPTION 'mapping proof: expected 3 open values, got %', v->'open_values';
  END IF;
  v_first := v->'open_values'->0;
  IF v_first->>'text' <> '[Delivery date]' OR NOT (v_first->>'per_line')::boolean
     OR v_first->'sections' <> '["2. Services"]'::jsonb THEN
    RAISE EXCEPTION 'mapping proof: the first value is wrong: %', v_first;
  END IF;
  IF (v->'open_values'->1->>'occurrences')::int <> 2 THEN
    RAISE EXCEPTION 'mapping proof: [x.x] should stand twice: %', v->'open_values'->1;
  END IF;
  IF v->'open_values'->2->'products' <> '["Alpha", "Beta"]'::jsonb THEN
    RAISE EXCEPTION 'mapping proof: [Site] should be in the part of Alpha and Beta: %', v->'open_values'->2;
  END IF;
  IF jsonb_array_length(v->'homes') <> 5 THEN
    RAISE EXCEPTION 'mapping proof: five homes expected';
  END IF;
END;
$$;

NOTIFY pgrst, 'reload schema';
