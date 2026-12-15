-- Ett avtal skickas när allt är bestämt.
--
-- The send check stopped a [bracket] only when it began with a capital letter.
-- Optic's order (2026-12-15) carries "version [x.x]" and "[36] månader", its
-- product specifications "[12 månader]" and "[99,95 %]": all of them would have
-- gone out for signature. Every bracket stops the send now. What was stopped
-- before still is — the older pattern also catches a bracket with a bracket
-- inside it — and these are still not decisions: a markdown link [text](url), a
-- checkbox, a footnote.

CREATE OR REPLACE FUNCTION public._contract_undecided_values(p_body text)
RETURNS text[]
LANGUAGE sql IMMUTABLE SET search_path TO 'public'
AS $$
  -- The agreement editor may write a bracket escaped: \[36\].
  WITH t AS (SELECT replace(replace(COALESCE(p_body, ''), '\[', '['), '\]', ']') AS body),
  found AS (
    SELECT m[1] AS item FROM t, regexp_matches(t.body, '(\[[A-ZÅÄÖ][^]\n]{0,120}\])(?!\()', 'g') AS m
    UNION
    SELECT m[1] FROM t, regexp_matches(t.body, '(\[[^]\[\n]{1,160}\])(?!\()', 'g') AS m
     WHERE m[1] !~ '^\[(\s*|x|X|\^.*)\]$'
  )
  SELECT COALESCE(array_agg(item ORDER BY item), '{}') FROM found;
$$;
REVOKE ALL ON FUNCTION public._contract_undecided_values(text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public._contract_undecided_values(text) TO service_role;

CREATE OR REPLACE FUNCTION public._contract_signing_readiness(p_contract_id uuid)
RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO 'public'
AS $$
DECLARE
  v_c record;
  v_blocking jsonb := '[]'::jsonb;
  v_warnings jsonb := '[]'::jsonb;
  v_doc record;
  v_found text[];
  v_referenced int[] := '{}';
  v_attached int[] := '{}';
  v_line text;
  v_in_list boolean := false;
  v_n int;
BEGIN
  SELECT id, contract_number, body_markdown INTO v_c FROM public.contracts WHERE id = p_contract_id;
  IF v_c.id IS NULL THEN RAISE EXCEPTION 'Contract not found: %', p_contract_id; END IF;

  -- The agreement and every appendix with a text body: what a signer would read.
  FOR v_doc IN
    SELECT 'Avtalet'::text AS part, v_c.body_markdown AS body
    UNION ALL
    SELECT COALESCE(d.label, d.title, 'Bilaga'), d.body_markdown
      FROM public.contract_documents d
     WHERE d.contract_id = p_contract_id AND d.body_markdown IS NOT NULL
  LOOP
    CONTINUE WHEN v_doc.body IS NULL;
    SELECT array_agg(DISTINCT m[1]) INTO v_found
      FROM regexp_matches(v_doc.body, '(\{\{[^}]+\}\})', 'g') AS m;
    IF v_found IS NOT NULL THEN
      v_blocking := v_blocking || jsonb_build_object('part', v_doc.part, 'kind', 'unrendered_token', 'items', to_jsonb(v_found));
    END IF;
    -- A [bracket] is what a human must decide, however it begins.
    v_found := public._contract_undecided_values(v_doc.body);
    IF cardinality(v_found) > 0 THEN
      v_blocking := v_blocking || jsonb_build_object('part', v_doc.part, 'kind', 'unresolved_bracket', 'items', to_jsonb(v_found));
    END IF;
  END LOOP;

  -- Appendices the agreement names: "Bilaga N" in the text, and the numbered
  -- list under a "Bilagor" heading.
  SELECT COALESCE(array_agg(DISTINCT (m[1])::int), '{}') INTO v_referenced
    FROM regexp_matches(COALESCE(v_c.body_markdown, ''), '[Bb]ilaga (\d+)', 'g') AS m;
  FOR v_line IN SELECT l FROM regexp_split_to_table(COALESCE(v_c.body_markdown, ''), E'\n') AS l LOOP
    IF v_line ~ '^\s*#' THEN
      v_in_list := v_line ~* 'bilagor';
    ELSIF v_in_list AND v_line ~ '^\s*\d+\.' THEN
      v_n := (substring(v_line from '^\s*(\d+)\.'))::int;
      IF NOT v_n = ANY(v_referenced) THEN v_referenced := v_referenced || v_n; END IF;
    END IF;
  END LOOP;
  SELECT COALESCE(array_agg(DISTINCT (m[1])::int), '{}') INTO v_attached
    FROM public.contract_documents d, regexp_matches(COALESCE(d.label, ''), '(\d+)') AS m
   WHERE d.contract_id = p_contract_id;
  SELECT v_warnings || COALESCE(jsonb_agg(jsonb_build_object(
           'kind', 'appendix_not_attached',
           'item', 'Bilaga ' || r,
           'hint', 'The agreement names Bilaga ' || r || ' but nothing is attached under that label — attach it (manage_contract_appendix) or, if it does not apply to this customer, remove it from the text.')
           ORDER BY r), '[]'::jsonb)
    INTO v_warnings
    FROM unnest(v_referenced) AS r
   WHERE NOT r = ANY(v_attached);

  RETURN jsonb_build_object(
    'contract_id', p_contract_id, 'contract_number', v_c.contract_number,
    'ready', jsonb_array_length(v_blocking) = 0,
    'blocking', v_blocking, 'warnings', v_warnings);
END;
$$;
REVOKE ALL ON FUNCTION public._contract_signing_readiness(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public._contract_signing_readiness(uuid) TO service_role;

-- Proof: touches no rows.
DO $$
BEGIN
  IF NOT (public._contract_undecided_values('version [x.x], [36] månader, \[99,95 %\], [ANTAL]')
          @> ARRAY['[36]', '[99,95 %]', '[ANTAL]', '[x.x]']::text[]) THEN
    RAISE EXCEPTION 'undecided values are not found';
  END IF;
  IF cardinality(public._contract_undecided_values('[Villkor](https://a.se) och [villkor](https://a.se), - [ ] nej, - [x] ja, not[^1]')) <> 0 THEN
    RAISE EXCEPTION 'a link, a checkbox or a footnote is read as undecided';
  END IF;
END;
$$;
