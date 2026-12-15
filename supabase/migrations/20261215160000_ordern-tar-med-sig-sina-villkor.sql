-- Ordern tar med sig sina villkor.
--
-- Optic's order (2026-12-15) is one agreement for every product: its text says
-- that the general terms and the support guide are part of it. Nothing attached
-- them. The salesperson had to remember, and a forgotten one was not noticed:
-- the send check looks for "Bilaga N" in the text, and the order calls the
-- documents by name. A template now lists the documents that always follow it.
-- An agreement drafted from it, by a person or an agent, is born with them, and
-- is not sent without them.

ALTER TABLE public.contract_templates
  ADD COLUMN IF NOT EXISTS attached_template_ids uuid[] NOT NULL DEFAULT '{}';
COMMENT ON COLUMN public.contract_templates.attached_template_ids IS
  'Templates attached to every agreement drafted from this one, in order (e.g. the general terms).';

CREATE OR REPLACE FUNCTION public._contract_attached_templates(p_ids uuid[])
RETURNS jsonb
LANGUAGE sql STABLE SET search_path TO 'public'
AS $$
  SELECT COALESCE(jsonb_agg(jsonb_build_object('id', t.id, 'name', t.name) ORDER BY u.n), '[]'::jsonb)
    FROM unnest(p_ids) WITH ORDINALITY AS u(id, n) JOIN public.contract_templates t ON t.id = u.id;
$$;
REVOKE ALL ON FUNCTION public._contract_attached_templates(uuid[]) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public._contract_attached_templates(uuid[]) TO service_role;

-- ── 1. Listan håller ───────────────────────────────────────────────────────
-- A listed document must be there the day an agreement is drafted.
CREATE OR REPLACE FUNCTION public.contract_template_attachments_hold()
RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $$
DECLARE
  v_names text;
BEGIN
  IF NEW.id = ANY(NEW.attached_template_ids) THEN
    RAISE EXCEPTION 'A template cannot attach itself.';
  END IF;
  IF NEW.is_active AND cardinality(NEW.attached_template_ids) > 0
     AND (TG_OP = 'INSERT' OR NOT OLD.is_active OR NEW.attached_template_ids IS DISTINCT FROM OLD.attached_template_ids)
     AND EXISTS (SELECT 1 FROM unnest(NEW.attached_template_ids) AS a(id)
                  WHERE NOT EXISTS (SELECT 1 FROM public.contract_templates t WHERE t.id = a.id AND t.is_active)) THEN
    RAISE EXCEPTION 'Template "%" attaches a document that is inactive or no longer exists.', NEW.name;
  END IF;
  IF TG_OP = 'UPDATE' AND OLD.is_active AND NOT NEW.is_active THEN
    SELECT string_agg(name, ', ' ORDER BY name) INTO v_names
      FROM public.contract_templates WHERE is_active AND NEW.id = ANY(attached_template_ids);
    IF v_names IS NOT NULL THEN
      RAISE EXCEPTION '"%" is attached to every agreement drafted from: %. Change what that template attaches first.', NEW.name, v_names;
    END IF;
  END IF;
  RETURN NEW;
END;
$$;
REVOKE ALL ON FUNCTION public.contract_template_attachments_hold() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS contract_template_attachments_hold_trg ON public.contract_templates;
CREATE TRIGGER contract_template_attachments_hold_trg
  BEFORE INSERT OR UPDATE OF attached_template_ids, is_active ON public.contract_templates
  FOR EACH ROW EXECUTE FUNCTION public.contract_template_attachments_hold();

-- Per statement, so emptying the whole table is not refused halfway.
CREATE OR REPLACE FUNCTION public.contract_template_attached_is_kept()
RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $$
DECLARE
  v_gone text;
  v_names text;
BEGIN
  SELECT string_agg(DISTINCT g.name, ', '), string_agg(DISTINCT t.name, ', ') INTO v_gone, v_names
    FROM gone g JOIN public.contract_templates t ON g.id = ANY(t.attached_template_ids);
  IF v_gone IS NOT NULL THEN
    RAISE EXCEPTION '"%" is attached to every agreement drafted from: %. Change what that template attaches first.', v_gone, v_names;
  END IF;
  RETURN NULL;
END;
$$;
REVOKE ALL ON FUNCTION public.contract_template_attached_is_kept() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS contract_template_attached_is_kept_trg ON public.contract_templates;
CREATE TRIGGER contract_template_attached_is_kept_trg
  AFTER DELETE ON public.contract_templates
  REFERENCING OLD TABLE AS gone
  FOR EACH STATEMENT EXECUTE FUNCTION public.contract_template_attached_is_kept();

-- ── 2. Avtalet föds med dem ────────────────────────────────────────────────
-- On the row, so it holds whoever drafts it. The label is the document's name:
-- that is what the agreement calls it, and "Bilaga 1" may be a part of its own.
CREATE OR REPLACE FUNCTION public.contract_brings_its_documents()
RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $$
BEGIN
  INSERT INTO public.contract_documents
    (contract_id, kind, label, body_markdown, sort_order, template_id, uploaded_by, version)
  SELECT NEW.id, 'document', t.name, public._render_appendix_body(t.body_markdown, NEW.id),
         u.n, t.id, auth.uid(), 1
    FROM public.contract_templates m
    CROSS JOIN LATERAL unnest(m.attached_template_ids) WITH ORDINALITY AS u(id, n)
    JOIN public.contract_templates t ON t.id = u.id
   WHERE m.id = NEW.template_id;
  RETURN NULL;
END;
$$;
REVOKE ALL ON FUNCTION public.contract_brings_its_documents() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS contract_brings_its_documents_trg ON public.contracts;
CREATE TRIGGER contract_brings_its_documents_trg
  AFTER INSERT ON public.contracts
  FOR EACH ROW WHEN (NEW.template_id IS NOT NULL AND NEW.status = 'draft')
  EXECUTE FUNCTION public.contract_brings_its_documents();

-- ── 3. Numren ──────────────────────────────────────────────────────────────
-- The appendix numbers an agreement already has: from the labels of what is
-- attached, and from its own headings. A year in a document's name is no number.
CREATE OR REPLACE FUNCTION public._contract_appendix_numbers(p_contract_id uuid)
RETURNS int[]
LANGUAGE sql STABLE SET search_path TO 'public'
AS $$
  SELECT COALESCE(array_agg(DISTINCT n), '{}') FROM (
    SELECT (substring(d.label from '(?i)^\s*(?:bilaga|appendix|annex)?\s*(\d{1,3})(?!\d)'))::int AS n
      FROM public.contract_documents d WHERE d.contract_id = p_contract_id
    UNION ALL
    SELECT (m[1])::int FROM public.contracts c,
           regexp_matches(COALESCE(c.body_markdown, ''), '^#+\s*(?:bilaga|appendix|annex)\s+(\d{1,3})(?!\d)', 'gin') AS m
     WHERE c.id = p_contract_id
  ) AS found WHERE n IS NOT NULL;
$$;
REVOKE ALL ON FUNCTION public._contract_appendix_numbers(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public._contract_appendix_numbers(uuid) TO service_role;

CREATE OR REPLACE FUNCTION public.manage_contract_appendix(
  p_action text,
  p_contract_id uuid DEFAULT NULL,
  p_appendix_id uuid DEFAULT NULL,
  p_label text DEFAULT NULL,
  p_title text DEFAULT NULL,
  p_body_markdown text DEFAULT NULL,
  p_file_url text DEFAULT NULL,
  p_file_name text DEFAULT NULL,
  p_file_type text DEFAULT NULL,
  p_template text DEFAULT NULL,
  p_sort_order integer DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $$
DECLARE
  v_order integer;
  v_label text;
  v_kind text;
  v_body text;
  v_title text;
  v_tpl public.contract_templates%ROWTYPE;
  v_id uuid;
  v_result jsonb;
BEGIN
  IF NOT (auth.role() = 'service_role' OR is_staff(auth.uid())) THEN
    RAISE EXCEPTION 'Only staff can manage contract appendices';
  END IF;

  IF p_action = 'list' THEN
    IF p_contract_id IS NULL THEN
      RAISE EXCEPTION 'contract_id is required for action=list';
    END IF;
    SELECT jsonb_build_object('count', count(*), 'appendices', coalesce(jsonb_agg(
             jsonb_build_object('id', d.id, 'label', d.label, 'title', d.title,
                                'kind', d.kind, 'sort_order', d.sort_order,
                                'file_name', d.file_name, 'file_url', d.file_url,
                                'has_body', d.body_markdown IS NOT NULL)
             ORDER BY d.sort_order), '[]'::jsonb))
      INTO v_result
      FROM public.contract_documents d WHERE d.contract_id = p_contract_id;
    RETURN v_result;
  END IF;

  IF p_action = 'delete' THEN
    DELETE FROM public.contract_documents WHERE id = p_appendix_id;
    RETURN jsonb_build_object('deleted', p_appendix_id);
  END IF;

  IF p_action = 'update' THEN
    UPDATE public.contract_documents
       SET label = coalesce(p_label, label),
           title = coalesce(p_title, title),
           body_markdown = coalesce(p_body_markdown, body_markdown),
           sort_order = coalesce(p_sort_order, sort_order)
     WHERE id = p_appendix_id
     RETURNING id INTO v_id;
    IF v_id IS NULL THEN RAISE EXCEPTION 'Appendix not found: %', p_appendix_id; END IF;
    RETURN jsonb_build_object('id', v_id, 'updated', true);
  END IF;

  IF p_action <> 'create' THEN
    RAISE EXCEPTION 'Unknown action: % (use list, create, update or delete)', p_action;
  END IF;

  IF p_contract_id IS NULL THEN
    RAISE EXCEPTION 'contract_id is required for action=create';
  END IF;

  -- Appendices are numbered in the order they are added unless told otherwise.
  SELECT coalesce(p_sort_order, coalesce(max(sort_order), 0) + 1)
    INTO v_order FROM public.contract_documents WHERE contract_id = p_contract_id;

  IF p_template IS NOT NULL THEN
    SELECT * INTO v_tpl FROM public.contract_templates
     WHERE id::text = p_template OR lower(name) = lower(p_template)
     LIMIT 1;
    IF v_tpl.id IS NULL THEN
      RAISE EXCEPTION 'Template not found: %. Run list_contract_templates first.', p_template;
    END IF;
    v_kind := 'document';
    -- Rendered with the agreement's own facts, by the agreement's renderer.
    -- It used to be copied raw: a data-processing appendix attached to an
    -- agreement on optic (2026-10-19) read "{{counterparty.name}}" where the
    -- customer's name belongs — the text the customer would have signed.
    v_body := public._render_appendix_body(v_tpl.body_markdown, p_contract_id);
    v_title := coalesce(p_title, v_tpl.name);
    -- A document the agreement's own template brings goes by its name, as the
    -- text refers to it; put back by hand it is the same document.
    IF p_label IS NULL AND EXISTS (
      SELECT 1 FROM public.contracts c JOIN public.contract_templates t ON t.id = c.template_id
       WHERE c.id = p_contract_id AND v_tpl.id = ANY(t.attached_template_ids)) THEN
      v_label := v_title; v_title := NULL;
    END IF;
  ELSIF p_body_markdown IS NOT NULL AND trim(p_body_markdown) <> '' THEN
    v_kind := 'document'; v_body := public._render_appendix_body(p_body_markdown, p_contract_id); v_title := p_title;
  ELSIF p_file_url IS NOT NULL THEN
    v_kind := 'file'; v_title := coalesce(p_title, p_file_name);
  ELSE
    RAISE EXCEPTION 'An appendix needs content: pass template, body_markdown or file_url';
  END IF;

  -- The next free number: past the numbered appendices attached, and past any
  -- the agreement carries in its own text ("## Bilaga 1. …").
  v_label := coalesce(p_label, v_label, 'Bilaga ' || coalesce(p_sort_order,
    1 + coalesce((SELECT max(n) FROM unnest(public._contract_appendix_numbers(p_contract_id)) AS n), 0)));

  INSERT INTO public.contract_documents
    (contract_id, kind, label, title, body_markdown, file_url, file_name, file_type,
     sort_order, template_id, uploaded_by, version)
  VALUES
    (p_contract_id, v_kind, v_label, v_title, v_body,
     p_file_url, p_file_name, p_file_type, v_order, v_tpl.id, auth.uid(), 1)
  RETURNING id INTO v_id;

  RETURN jsonb_build_object('id', v_id, 'label', v_label,
                            'title', v_title, 'kind', v_kind, 'sort_order', v_order);
END;
$$;
REVOKE ALL ON FUNCTION public.manage_contract_appendix(text, uuid, uuid, text, text, text, text, text, text, text, integer) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.manage_contract_appendix(text, uuid, uuid, text, text, text, text, text, text, text, integer) TO authenticated, service_role;

-- ── 4. Den skickas inte utan dem ───────────────────────────────────────────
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
  SELECT id, contract_number, body_markdown, template_id INTO v_c FROM public.contracts WHERE id = p_contract_id;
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

  -- The documents its template always brings: the agreement says they are part
  -- of it, so it is not sent without them.
  SELECT array_agg(t.name ORDER BY u.n) INTO v_found
    FROM public.contract_templates m
    CROSS JOIN LATERAL unnest(m.attached_template_ids) WITH ORDINALITY AS u(id, n)
    JOIN public.contract_templates t ON t.id = u.id
   WHERE m.id = v_c.template_id
     AND NOT EXISTS (SELECT 1 FROM public.contract_documents d
                      WHERE d.contract_id = p_contract_id AND d.template_id = u.id);
  IF v_found IS NOT NULL THEN
    v_blocking := v_blocking || jsonb_build_object('part', 'Not attached', 'kind', 'attached_document_missing', 'items', to_jsonb(v_found),
      'hint', 'Every agreement from this template carries these documents. Attach them (manage_contract_appendix create, template = the name).');
  END IF;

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
  v_attached := public._contract_appendix_numbers(p_contract_id);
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

-- ── 5. En agent kan sätta listan ───────────────────────────────────────────
-- A new parameter is a new signature: drop the old one, or PostgREST finds two.
DROP FUNCTION IF EXISTS public.manage_contract_template(text, text, text, text, text, text, text, text, text, integer, bigint, boolean, boolean, boolean);

CREATE OR REPLACE FUNCTION public.manage_contract_template(
  p_action text,
  p_template text DEFAULT NULL,
  p_name text DEFAULT NULL,
  p_description text DEFAULT NULL,
  p_contract_type text DEFAULT NULL,
  p_language text DEFAULT NULL,
  p_body_markdown text DEFAULT NULL,
  p_currency text DEFAULT NULL,
  p_renewal_type text DEFAULT NULL,
  p_renewal_notice_days integer DEFAULT NULL,
  p_value_cents bigint DEFAULT NULL,
  p_is_default boolean DEFAULT NULL,
  p_is_active boolean DEFAULT NULL,
  p_is_public boolean DEFAULT NULL,
  p_attached_templates text[] DEFAULT NULL
) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
DECLARE
  v_row public.contract_templates%ROWTYPE;
  v_type public.contract_type;
  v_renewal public.renewal_type;
  v_valid_types text;
  v_open text[];
  v_attached uuid[];
  v_ref text;
  v_ref_id uuid;
BEGIN
  -- The MCP gateway runs RPC skills with the service key, so auth.uid() is NULL
  -- inside this function — without the service_role escape an operator only
  -- ever sees "Only admins…".
  IF NOT (auth.role() = 'service_role' OR has_role(auth.uid(), 'admin')) THEN
    RAISE EXCEPTION 'Only admins can manage contract templates';
  END IF;

  SELECT string_agg(enumlabel, ', ' ORDER BY enumsortorder) INTO v_valid_types
  FROM pg_enum e JOIN pg_type t ON t.oid = e.enumtypid WHERE t.typname = 'contract_type';

  -- ── Resolve an existing template: id, or name (exact then unique prefix) ──
  IF p_template IS NOT NULL AND trim(p_template) <> '' THEN
    SELECT * INTO v_row FROM public.contract_templates
    WHERE id = CASE WHEN p_template ~* '^[0-9a-f-]{36}$' THEN p_template::uuid END
    LIMIT 1;

    IF v_row.id IS NULL THEN
      SELECT * INTO v_row FROM public.contract_templates
      WHERE lower(name) = lower(trim(p_template)) LIMIT 1;
    END IF;

    IF v_row.id IS NULL THEN
      -- Unique prefix only. Ambiguity must be an error, never a silent pick —
      -- editing the wrong agreement body is not something a retry reveals.
      IF (SELECT count(*) FROM public.contract_templates
          WHERE lower(name) LIKE lower(trim(p_template)) || '%') = 1 THEN
        SELECT * INTO v_row FROM public.contract_templates
        WHERE lower(name) LIKE lower(trim(p_template)) || '%' LIMIT 1;
      ELSIF (SELECT count(*) FROM public.contract_templates
             WHERE lower(name) LIKE lower(trim(p_template)) || '%') > 1 THEN
        RETURN jsonb_build_object('error',
          'Several templates start with "' || p_template || '": ' ||
          (SELECT string_agg(name, ' | ' ORDER BY name) FROM public.contract_templates
           WHERE lower(name) LIKE lower(trim(p_template)) || '%') ||
          '. Pass the full name or the id.');
      END IF;
    END IF;
  END IF;

  -- ── Documents every agreement from this template brings, in order ────────
  IF p_attached_templates IS NOT NULL AND p_action IN ('create', 'update') THEN
    v_attached := '{}';
    FOREACH v_ref IN ARRAY p_attached_templates LOOP
      SELECT id INTO v_ref_id FROM public.contract_templates
       WHERE is_active AND (id::text = lower(trim(v_ref)) OR lower(name) = lower(trim(v_ref))) LIMIT 1;
      IF v_ref_id IS NULL THEN
        RETURN jsonb_build_object('success', false, 'code', 'INVALID_INPUT',
          'error', 'attached_templates: no active template is called "' || COALESCE(v_ref, '') || '".',
          'hint', 'Pass exact names or ids from list_contract_templates.');
      END IF;
      IF v_ref_id = v_row.id THEN
        RETURN jsonb_build_object('success', false, 'code', 'INVALID_INPUT',
          'error', 'A template cannot attach itself.');
      END IF;
      IF NOT v_ref_id = ANY(v_attached) THEN v_attached := v_attached || v_ref_id; END IF;
    END LOOP;
  END IF;

  -- ── get ──────────────────────────────────────────────────────────────────
  IF p_action = 'get' THEN
    IF v_row.id IS NULL THEN
      RETURN jsonb_build_object('error',
        'Template not found: ' || COALESCE(p_template, '(none passed)') ||
        '. Run list_contract_templates to see the names.');
    END IF;
    RETURN jsonb_build_object(
      'id', v_row.id, 'name', v_row.name, 'description', v_row.description,
      'contract_type', v_row.contract_type, 'language', v_row.language,
      'body_markdown', v_row.body_markdown, 'currency', v_row.default_currency,
      'renewal_type', v_row.default_renewal_type,
      'renewal_notice_days', v_row.default_renewal_notice_days,
      'value_cents', v_row.default_value_cents,
      'is_default', v_row.is_default, 'is_active', v_row.is_active,
      'is_public', v_row.is_public,
      'attached_templates', public._contract_attached_templates(v_row.attached_template_ids));

  -- ── create ───────────────────────────────────────────────────────────────
  ELSIF p_action = 'create' THEN
    IF p_name IS NULL OR trim(p_name) = '' THEN
      RETURN jsonb_build_object('error', 'name is required for create');
    END IF;
    IF p_body_markdown IS NULL OR trim(p_body_markdown) = '' THEN
      RETURN jsonb_build_object('error',
        'body_markdown is required for create — a template with no body would produce blank agreements.');
    END IF;

    -- Idempotent for agents that retry: an existing name returns that row
    -- rather than a duplicate-key error they would read as "cannot create".
    SELECT * INTO v_row FROM public.contract_templates
    WHERE lower(name) = lower(trim(p_name)) LIMIT 1;
    IF v_row.id IS NOT NULL THEN
      RETURN jsonb_build_object('id', v_row.id, 'name', v_row.name,
        'already_existed', true,
        'hint', 'Use action=update to change the body of an existing template.');
    END IF;

    BEGIN
      v_type := COALESCE(NULLIF(trim(p_contract_type), ''), 'service')::public.contract_type;
    EXCEPTION WHEN others THEN
      RETURN jsonb_build_object('error',
        'Unknown contract_type "' || p_contract_type || '". Valid: ' || v_valid_types);
    END;
    BEGIN
      v_renewal := COALESCE(NULLIF(trim(p_renewal_type), ''), 'manual')::public.renewal_type;
    EXCEPTION WHEN others THEN
      RETURN jsonb_build_object('error',
        'Unknown renewal_type "' || p_renewal_type || '". Valid: none, auto, manual');
    END;

    -- Publishing is the customer reading it. A person in the admin is warned
    -- and decides; an agent does not put an undecided figure on the website.
    IF p_is_public THEN
      v_open := public._contract_template_open_brackets(p_body_markdown);
      IF cardinality(v_open) > 0 THEN
        RETURN jsonb_build_object('success', false, 'code', 'INVALID_INPUT',
          'error', 'Not published: the text still has undecided [brackets]: ' ||
                   array_to_string(v_open[1:8], ' ') ||
                   CASE WHEN cardinality(v_open) > 8 THEN ' … (' || cardinality(v_open) || ' in all)' ELSE '' END,
          'hint', 'Decide them in body_markdown first, or leave is_public out to save it unpublished.',
          'open_brackets', to_jsonb(v_open));
      END IF;
    END IF;

    INSERT INTO public.contract_templates
      (name, description, contract_type, language, body_markdown, default_currency,
       default_renewal_type, default_renewal_notice_days, default_value_cents,
       is_default, is_active, is_public, attached_template_ids, created_by)
    VALUES (trim(p_name), NULLIF(trim(p_description), ''), v_type,
            COALESCE(NULLIF(trim(p_language), ''), 'sv'), p_body_markdown,
            COALESCE(NULLIF(trim(p_currency), ''), public.business_currency()),
            v_renewal, COALESCE(p_renewal_notice_days, 90), p_value_cents,
            COALESCE(p_is_default, false), COALESCE(p_is_active, true),
            COALESCE(p_is_public, false), COALESCE(v_attached, '{}'),
            COALESCE(auth.uid(),
                     (SELECT user_id FROM public.user_roles WHERE role = 'admin'
                      ORDER BY created_at LIMIT 1)))
    RETURNING * INTO v_row;

    RETURN jsonb_build_object('id', v_row.id, 'name', v_row.name,
      'contract_type', v_row.contract_type, 'language', v_row.language,
      'body_length', length(v_row.body_markdown),
      'unrendered_tokens', public._contract_template_unrendered_tokens(v_row.body_markdown),
      'is_public', v_row.is_public,
      'attached_templates', public._contract_attached_templates(v_row.attached_template_ids),
      'already_existed', false);

  -- ── update ───────────────────────────────────────────────────────────────
  ELSIF p_action = 'update' THEN
    IF v_row.id IS NULL THEN
      RETURN jsonb_build_object('error',
        'Template not found: ' || COALESCE(p_template, '(none passed)') ||
        '. Pass template = the exact name or id.');
    END IF;
    IF p_body_markdown IS NOT NULL AND trim(p_body_markdown) = '' THEN
      RETURN jsonb_build_object('error',
        'Refusing to blank body_markdown. Omit the field to leave it unchanged.');
    END IF;

    IF p_contract_type IS NOT NULL AND trim(p_contract_type) <> '' THEN
      BEGIN
        v_type := trim(p_contract_type)::public.contract_type;
      EXCEPTION WHEN others THEN
        RETURN jsonb_build_object('error',
          'Unknown contract_type "' || p_contract_type || '". Valid: ' || v_valid_types);
      END;
    ELSE
      v_type := v_row.contract_type;
    END IF;

    IF p_renewal_type IS NOT NULL AND trim(p_renewal_type) <> '' THEN
      BEGIN
        v_renewal := trim(p_renewal_type)::public.renewal_type;
      EXCEPTION WHEN others THEN
        RETURN jsonb_build_object('error',
          'Unknown renewal_type "' || p_renewal_type || '". Valid: none, auto, manual');
      END;
    ELSE
      v_renewal := v_row.default_renewal_type;
    END IF;

    -- Publishing is the customer reading it. A person in the admin is warned
    -- and decides; an agent does not put an undecided figure on the website.
    IF COALESCE(p_is_public, v_row.is_public)
       AND (NOT v_row.is_public OR p_body_markdown IS NOT NULL) THEN
      v_open := public._contract_template_open_brackets(COALESCE(p_body_markdown, v_row.body_markdown));
      IF cardinality(v_open) > 0 THEN
        RETURN jsonb_build_object('success', false, 'code', 'INVALID_INPUT',
          'error', 'Not published: the text still has undecided [brackets]: ' ||
                   array_to_string(v_open[1:8], ' ') ||
                   CASE WHEN cardinality(v_open) > 8 THEN ' … (' || cardinality(v_open) || ' in all)' ELSE '' END,
          'hint', 'Decide them in body_markdown first, or leave is_public out to save it unpublished.',
          'open_brackets', to_jsonb(v_open));
      END IF;
    END IF;

    UPDATE public.contract_templates SET
      name = COALESCE(NULLIF(trim(p_name), ''), name),
      description = COALESCE(NULLIF(trim(p_description), ''), description),
      contract_type = v_type,
      language = COALESCE(NULLIF(trim(p_language), ''), language),
      body_markdown = COALESCE(p_body_markdown, body_markdown),
      default_currency = COALESCE(NULLIF(trim(p_currency), ''), default_currency),
      default_renewal_type = v_renewal,
      default_renewal_notice_days = COALESCE(p_renewal_notice_days, default_renewal_notice_days),
      default_value_cents = COALESCE(p_value_cents, default_value_cents),
      is_default = COALESCE(p_is_default, is_default),
      is_active = COALESCE(p_is_active, is_active),
      is_public = COALESCE(p_is_public, is_public),
      attached_template_ids = COALESCE(v_attached, attached_template_ids),
      updated_at = now()
    WHERE id = v_row.id
    RETURNING * INTO v_row;

    -- Read the row back. A status that describes the intention rather than the
    -- stored row is how a silent no-op passes for a successful write.
    RETURN jsonb_build_object('id', v_row.id, 'name', v_row.name,
      'contract_type', v_row.contract_type, 'language', v_row.language,
      'body_length', length(v_row.body_markdown),
      'is_active', v_row.is_active, 'is_public', v_row.is_public,
      'attached_templates', public._contract_attached_templates(v_row.attached_template_ids), 'updated', true);

  -- ── archive ──────────────────────────────────────────────────────────────
  -- Deactivate, never DELETE: contracts already created from a template keep
  -- their own rendered body, but the template row is the provenance of every
  -- agreement signed from it.
  ELSIF p_action IN ('archive', 'delete') THEN
    IF v_row.id IS NULL THEN
      RETURN jsonb_build_object('error',
        'Template not found: ' || COALESCE(p_template, '(none passed)'));
    END IF;
    UPDATE public.contract_templates SET is_active = false, updated_at = now()
    WHERE id = v_row.id RETURNING * INTO v_row;
    RETURN jsonb_build_object('id', v_row.id, 'name', v_row.name,
      'is_active', v_row.is_active, 'archived', true,
      'note', 'Templates are archived, not deleted — they are the provenance of every contract signed from them. Set is_active = true to restore.');

  ELSE
    RETURN jsonb_build_object('error',
      'Unknown action "' || COALESCE(p_action, '(null)') || '". Use get, create, update or archive.');
  END IF;
END;
$$;

REVOKE ALL ON FUNCTION public.manage_contract_template(text, text, text, text, text, text, text, text, text, integer, bigint, boolean, boolean, boolean, text[]) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.manage_contract_template(text, text, text, text, text, text, text, text, text, integer, bigint, boolean, boolean, boolean, text[]) TO authenticated, service_role;

NOTIFY pgrst, 'reload schema';
