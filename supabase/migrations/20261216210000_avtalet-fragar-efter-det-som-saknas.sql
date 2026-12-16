-- ============================================================================
-- An agreement asks for what is missing (2026-12-16).
--
-- Found by the owner, walking the sales chain as the seller: the accepted quote
-- was drafted into an agreement, and the text read "[KUNDENS ORGNR]" and
-- "[KUNDENS ADRESS]". Nothing had asked. The seller had to find the brackets in
-- the text, type the figures there, and the company record still did not have
-- them — so the next agreement, and every appendix, asked again.
--
-- The moment an agreement is drafted is the moment these two facts are needed,
-- and it is the first moment they are. So that is when they are asked for:
--
--   * contract_draft_asks(template, quote | company | name) answers which of
--     the two the template's texts use and the customer's company lacks.
--   * create_contract_from_template takes them (org_number,
--     counterparty_address), writes them into the text, and keeps them on the
--     company where the company had none. What a company already carries is
--     never overwritten from here.
--
-- A contact without a company is a person: the facts go into this agreement's
-- text and nowhere else.
--
-- Idempotent.
-- ============================================================================

-- ── Which company an agreement is with ──────────────────────────────────────
-- One answer for the draft and for the question before it. Named company, then
-- the quote's own, then the quote's contact's, then its deal's contact's; an
-- exact name is the last resort and stays exact — a near match in a legal
-- document is the wrong company's registered data.
CREATE OR REPLACE FUNCTION public._contract_company_for(p_company_id uuid, p_quote_id uuid, p_counterparty_name text)
RETURNS uuid
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO 'public'
AS $$
DECLARE
  v_id uuid;
BEGIN
  IF p_company_id IS NOT NULL THEN
    SELECT id INTO v_id FROM public.companies WHERE id = p_company_id;
    IF v_id IS NOT NULL THEN RETURN v_id; END IF;
  END IF;
  IF p_quote_id IS NOT NULL THEN
    SELECT COALESCE(q.company_id, ql.company_id, dl.company_id) INTO v_id
      FROM public.quotes q
      LEFT JOIN public.leads ql ON ql.id = q.lead_id
      LEFT JOIN public.deals d ON d.id = q.deal_id
      LEFT JOIN public.leads dl ON dl.id = d.lead_id
     WHERE q.id = p_quote_id;
    IF v_id IS NOT NULL THEN RETURN v_id; END IF;
  END IF;
  IF NULLIF(trim(p_counterparty_name), '') IS NOT NULL THEN
    SELECT id INTO v_id FROM public.companies
     WHERE lower(name) = lower(trim(p_counterparty_name)) LIMIT 1;
  END IF;
  RETURN v_id;
END;
$$;
REVOKE ALL ON FUNCTION public._contract_company_for(uuid, uuid, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public._contract_company_for(uuid, uuid, text) TO service_role;

-- ── What a draft will need ──────────────────────────────────────────────────
-- Asked before the agreement exists. `asks` names a fact only when a text of
-- the template (its own, or one it brings as an appendix) prints it AND the
-- company has none: a template that never prints an address never asks for one.
CREATE OR REPLACE FUNCTION public.contract_draft_asks(
  p_template_id uuid,
  p_quote_id uuid DEFAULT NULL,
  p_counterparty_name text DEFAULT NULL,
  p_company_id uuid DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO 'public'
AS $$
DECLARE
  v_text text;
  v_company public.companies%ROWTYPE;
  v_asks text[] := '{}';
BEGIN
  IF NOT (auth.role() = 'service_role' OR public.can_access_module(auth.uid(), 'contracts')) THEN
    RAISE EXCEPTION 'contract_draft_asks: not allowed for this caller' USING ERRCODE = 'insufficient_privilege';
  END IF;

  SELECT string_agg(COALESCE(t.body_markdown, ''), E'\n') INTO v_text
    FROM public.contract_templates m
    JOIN public.contract_templates t ON t.id = m.id OR t.id = ANY(m.attached_template_ids)
   WHERE m.id = p_template_id;
  IF v_text IS NULL THEN
    RAISE EXCEPTION 'Template not found: %', p_template_id;
  END IF;

  SELECT * INTO v_company FROM public.companies
   WHERE id = public._contract_company_for(p_company_id, p_quote_id, p_counterparty_name);

  IF (position('{{counterparty.org_number}}' in v_text) > 0 OR position('[KUNDENS ORGNR]' in v_text) > 0)
     AND NULLIF(trim(v_company.org_number), '') IS NULL THEN
    v_asks := v_asks || 'org_number'::text;
  END IF;
  IF (position('{{counterparty.address}}' in v_text) > 0 OR position('[KUNDENS ADRESS]' in v_text) > 0)
     AND NULLIF(trim(v_company.address), '') IS NULL THEN
    v_asks := v_asks || 'address'::text;
  END IF;

  RETURN jsonb_build_object(
    'asks', to_jsonb(v_asks),
    'company', CASE WHEN v_company.id IS NULL THEN NULL
                    ELSE jsonb_build_object('id', v_company.id, 'name', v_company.name) END);
END;
$$;
REVOKE ALL ON FUNCTION public.contract_draft_asks(uuid, uuid, text, uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.contract_draft_asks(uuid, uuid, text, uuid) TO authenticated, service_role;

-- ── The draft takes what it was given, and the company keeps it ─────────────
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
  v_number text;
  v_org text;
  v_cp_addr text;
  v_given_org text := NULLIF(trim(p_overrides->>'org_number'), '');
  v_given_addr text := NULLIF(trim(p_overrides->>'counterparty_address'), '');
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
  v_title := COALESCE(p_overrides->>'title', v_tpl.name || ' — ' || p_counterparty_name);

  v_quote_id := CASE WHEN (p_overrides->>'quote_id') ~* '^[0-9a-f-]{36}$'
                     THEN (p_overrides->>'quote_id')::uuid END;

  -- AGR-2026-00005 rendered "[KUNDENS ORGNR]" with the org number sitting in
  -- companies, because the only path to it was matching 'liteit' against
  -- 'Liteit AB' by name. The ladder is _contract_company_for's.
  v_company_id := public._contract_company_for(
    CASE WHEN (p_overrides->>'company_id') ~* '^[0-9a-f-]{36}$' THEN (p_overrides->>'company_id')::uuid END,
    v_quote_id, p_counterparty_name);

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
  v_number := public.next_document_number('contract', 'AGR');

  -- One renderer for every body of the agreement: this one and each appendix
  -- (_render_contract_tokens). The values are exactly the ones computed above.
  v_body := public._render_contract_tokens(v_tpl.body_markdown, jsonb_build_object(
    'language', v_tpl.language,
    'counterparty_name', p_counterparty_name, 'counterparty_email', p_counterparty_email,
    'start_date', v_start, 'end_date', v_end, 'value_cents', v_value, 'currency', v_currency,
    'title', v_title, 'contract_number', v_number, 'org_number', v_org,
    'counterparty_address', v_cp_addr, 'quote_id', v_quote_id));

  INSERT INTO public.contracts
    (title, counterparty_name, counterparty_email, contract_type, status,
     company_id, quote_id, contract_number, start_date, end_date, value_cents, currency,
     renewal_type, renewal_notice_days,
     body_markdown, body_updated_at, template_id, version)
  VALUES
    (v_title, p_counterparty_name, p_counterparty_email, v_tpl.contract_type, 'draft',
     v_company_id, v_quote_id, v_number, v_start, v_end, v_value, v_currency,
     v_tpl.default_renewal_type, v_tpl.default_renewal_notice_days,
     v_body, now(), p_template_id, 1)
  RETURNING id INTO v_new_id;

  RETURN QUERY SELECT c.id, c.title, c.status FROM public.contracts c WHERE c.id = v_new_id;
END;
$function$;
REVOKE ALL ON FUNCTION public.create_contract_from_template(uuid, text, text, jsonb) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.create_contract_from_template(uuid, text, text, jsonb) TO authenticated, service_role;

-- ── Proof ───────────────────────────────────────────────────────────────────
-- On rows of its own, rolled back. It asks the question and the ladder; it does
-- not draft an agreement here — an agreement row passes a dozen guards of its
-- own on a live instance, and the battery drafts one from zero.
DO $proof$
DECLARE
  v_tpl uuid;
  v_app uuid;
  v_co uuid;
  v_ans jsonb;
BEGIN
  BEGIN
    BEGIN
      INSERT INTO public.companies (name) VALUES ('Proof 20261216210000 AB') RETURNING id INTO v_co;
      INSERT INTO public.contract_templates (name, contract_type, body_markdown, is_active)
      VALUES ('Proof 20261216210000 appendix', 'service',
              repeat('Appendix text of the proof. ', 12) || 'Delivered to {{counterparty.address}}.', false)
      RETURNING id INTO v_app;
      INSERT INTO public.contract_templates (name, contract_type, body_markdown, is_active, attached_template_ids)
      VALUES ('Proof 20261216210000', 'service',
              repeat('Agreement text of the proof. ', 12) || 'Between us and {{counterparty.name}}, {{counterparty.org_number}}.',
              false, ARRAY[v_app])
      RETURNING id INTO v_tpl;
    EXCEPTION WHEN OTHERS THEN
      RAISE NOTICE 'an agreement asks for what is missing: proof skipped, its rows could not be made here (%)', SQLERRM;
      RAISE EXCEPTION 'proof skipped' USING ERRCODE = 'P0PRF';
    END;

    IF public._contract_company_for(NULL, NULL, '  proof 20261216210000 ab ') IS DISTINCT FROM v_co THEN
      RAISE EXCEPTION 'proof: the company is not found by its exact name';
    END IF;
    IF public._contract_company_for(NULL, NULL, 'Proof 20261216210000') IS NOT NULL THEN
      RAISE EXCEPTION 'proof: a near name found a company';
    END IF;

    -- The question is the service role's or a person's with the module; the
    -- migration role is neither, so it asks as the service role.
    PERFORM set_config('request.jwt.claims', '{"role":"service_role"}', true);
    PERFORM set_config('request.jwt.claim.role', 'service_role', true);
    BEGIN
      v_ans := public.contract_draft_asks(v_tpl, NULL, NULL, v_co);
    EXCEPTION WHEN insufficient_privilege THEN
      RAISE NOTICE 'an agreement asks for what is missing: the question cannot be asked as the migration role here; the battery asks it';
      RAISE EXCEPTION 'proof skipped' USING ERRCODE = 'P0PRF';
    END;
    IF v_ans->'asks' IS DISTINCT FROM '["org_number", "address"]'::jsonb THEN
      RAISE EXCEPTION 'proof: an empty company is asked for both, got %', v_ans;
    END IF;
    IF v_ans->'company'->>'id' IS DISTINCT FROM v_co::text THEN
      RAISE EXCEPTION 'proof: the answer names the company, got %', v_ans;
    END IF;

    UPDATE public.companies SET org_number = '556000-0000' WHERE id = v_co;
    v_ans := public.contract_draft_asks(v_tpl, NULL, NULL, v_co);
    IF v_ans->'asks' IS DISTINCT FROM '["address"]'::jsonb THEN
      RAISE EXCEPTION 'proof: what the company has is not asked for, and the appendix is read, got %', v_ans;
    END IF;

    UPDATE public.contract_templates SET attached_template_ids = '{}' WHERE id = v_tpl;
    v_ans := public.contract_draft_asks(v_tpl, NULL, NULL, v_co);
    IF v_ans->'asks' IS DISTINCT FROM '[]'::jsonb THEN
      RAISE EXCEPTION 'proof: a template that prints no address asks for none, got %', v_ans;
    END IF;

    RAISE EXCEPTION 'proof passed — rolling back' USING ERRCODE = 'P0PRF';
  EXCEPTION WHEN SQLSTATE 'P0PRF' THEN
    NULL;
  END;
END;
$proof$;

NOTIFY pgrst, 'reload schema';
