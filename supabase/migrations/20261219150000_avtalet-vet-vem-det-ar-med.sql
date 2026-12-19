-- Avtalet vet vem det är med.
--
-- An agreement drafted from a quote or a deal takes the customer from it: the
-- name (the quote's company, else its person; the deal's company, else its
-- contact) and the e-mail, wherever the caller left them out. Before, the skill
-- refused a quote-born draft without counterparty_name, and the order printed
-- the customer's e-mail empty though the quote had it (AGR-0005, Optic,
-- 2026-12-19). What the caller passes still wins. Idempotent.
-- ============================================================================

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
  v_number := public.next_document_number('contract', 'AGR');

  -- One renderer for every body of the agreement: this one and each appendix
  -- (_render_contract_tokens). The values are exactly the ones computed above.
  v_body := public._render_contract_tokens(v_tpl.body_markdown, jsonb_build_object(
    'language', v_tpl.language,
    'counterparty_name', v_cp_name, 'counterparty_email', v_cp_email,
    'start_date', v_start, 'end_date', v_end, 'value_cents', v_value, 'currency', v_currency,
    'title', v_title, 'contract_number', v_number, 'org_number', v_org,
    'counterparty_address', v_cp_addr, 'quote_id', v_quote_id, 'lines', v_lines,
    'company_id', v_company_id, 'deal_id', v_deal_id, 'drafted_by', auth.uid(),
    'billing_interval', p_overrides->>'billing_interval', 'billing_interval_count', p_overrides->>'billing_interval_count'));

  INSERT INTO public.contracts
    (title, counterparty_name, counterparty_email, contract_type, status,
     company_id, quote_id, deal_id, line_items, contract_number, start_date, end_date, value_cents, currency,
     renewal_type, renewal_notice_days,
     body_markdown, body_updated_at, template_id, version)
  VALUES
    (v_title, v_cp_name, v_cp_email, v_tpl.contract_type, 'draft',
     v_company_id, v_quote_id, v_deal_id, v_lines, v_number, v_start, v_end, v_value, v_currency,
     v_tpl.default_renewal_type, v_tpl.default_renewal_notice_days,
     v_body, now(), p_template_id, 1)
  RETURNING id INTO v_new_id;

  RETURN QUERY SELECT c.id, c.title, c.status FROM public.contracts c WHERE c.id = v_new_id;
END;
$function$;
REVOKE ALL ON FUNCTION public.create_contract_from_template(uuid, text, text, jsonb) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.create_contract_from_template(uuid, text, text, jsonb) TO authenticated, service_role;


NOTIFY pgrst, 'reload schema';
